import assert from 'node:assert/strict';
import { mkdir, rename, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Approvals } from '../agent/guard.js';
import { DesktopReveal } from '../desktop/reveal.js';
import { systemFileManager } from '../desktop/file-manager.js';
import { fixture, provider, waitFor } from './helpers.js';
import { scriptedModel } from './scripted-model.js';

test('no desktop adapter: device access cannot be enabled by the network or a web preview', async () => {
  assert.equal(systemFileManager(false), undefined);
  const f = await fixture();
  try {
    assert.deepEqual(await f.call('/desktop/file-manager'), { available: false, enabled: false });
    const url = '/api/desktop/file-manager';
    assert.equal(
      (await f.server.app.inject({ url, method: 'PUT', payload: { enabled: true } })).statusCode,
      401,
    );
    const response = await f.server.app.inject({
      url,
      method: 'PUT',
      headers: { authorization: 'Bearer ' + f.token },
      payload: { enabled: true },
    });
    assert.equal(response.statusCode, 403);
  } finally {
    await f.close();
  }
});

test('the session tool requests explicit approval of its exact path and never runs unattended', async () => {
  const revealed: string[] = [];
  const f = await fixture({
    revealItem: async (path) => {
      revealed.push(path);
    },
  });
  const model = await scriptedModel((n, request) =>
    n || !request.tools.some((t: any) => t.function.name === 'reveal_project_item')
      ? { text: 'Finished' }
      : { tool: 'reveal_project_item', args: { path: 'result.csv' } },
  );
  try {
    assert.deepEqual(await f.call('/desktop/file-manager'), { available: true, enabled: false });
    await f.call('/desktop/file-manager', 'PUT', { enabled: true });
    await f.restart();
    assert.deepEqual(await f.call('/desktop/file-manager'), { available: true, enabled: true });
    await writeFile(join(f.workspace, 'result.csv'), 'number\n1\n');
    const p = await f.call('/providers', 'POST', provider(model.baseUrl));
    const s = await f.call('/sessions', 'POST', { projectId: f.project.id, providerId: p.id });
    const snapshot = () => f.call('/sessions/' + s.id);
    const done = () => waitFor(snapshot, (x) => x.conversation.status !== 'running');
    for (const ok of [false, true]) {
      await f.call('/sessions/' + s.id + '/messages', 'POST', { text: 'Locate my result' });
      const [{ id, reason, action }] = (await waitFor(snapshot, (x) => x.approvals.length === 1))
        .approvals;
      assert.equal(reason, 'desktopReveal');
      assert.equal(action, 'result.csv');
      assert.equal(revealed.length, 0);
      await f.call('/approvals/' + id, 'POST', { approved: ok });
      await done();
      assert.equal(revealed.length, ok ? 1 : 0);
    }
    assert.deepEqual(revealed, [join(f.project.path, 'result.csv')]);
    await f.server.agent.prompt(s.id, 'Scheduled run', 'prompt', 'en', { unattended: true });
    await done();
    assert.equal(model.toolNames(model.requests.length - 1).includes('reveal_project_item'), false);
    await f.call('/desktop/file-manager', 'PUT', { enabled: false });
    await f.call('/sessions/' + s.id + '/messages', 'POST', { text: 'No desktop integration' });
    await done();
    assert.equal(model.toolNames(model.requests.length - 1).includes('reveal_project_item'), false);
  } finally {
    await f.close();
    await model.close();
  }
});

test('reject links, unsafe paths, changes during approval and withdrawn permissions; folders can be revealed', async () => {
  const f = await fixture();
  const approvals = new Approvals(() => {});
  const revealed: string[] = [];
  const reveal = new DesktopReveal(f.server.store, async (path) => {
    revealed.push(path);
  });
  const ask = (name: string) => reveal.request(f.project, 'session', name, approvals);
  const wait = async () =>
    (
      await waitFor(
        async () => approvals.list('session'),
        (v) => v.length > 0,
      )
    )[0].id;
  try {
    await reveal.set(true);
    await mkdir(join(f.workspace, 'notes'));
    await writeFile(join(f.workspace, 'paper.md'), 'v1');
    await symlink(f.directory, join(f.workspace, 'outside'), 'dir');
    for (const name of [
      '../',
      '.',
      '/etc',
      'C:/foo',
      'file:///etc',
      'https://example.org',
      'outside',
      'missing',
      'x\u202ey',
    ]) {
      await assert.rejects(ask(name), { code: 'protectedPathInvalid' });
      assert.equal(approvals.list('session').length, 0);
    }
    const swapped = ask('paper.md');
    const id = await wait();
    await rename(join(f.workspace, 'paper.md'), join(f.workspace, 'old.md'));
    await writeFile(join(f.workspace, 'paper.md'), 'replacement');
    approvals.decide(id, true);
    await assert.rejects(swapped, { code: 'protectedPathInvalid' });
    const withdrawn = ask('notes');
    const denied = assert.rejects(withdrawn, { code: 'guardDenied' });
    const oldApproval = await wait();
    await reveal.set(false);
    await denied;
    assert.equal(approvals.decide(oldApproval, true), false);
    assert.deepEqual(revealed, []);
    await reveal.set(true);
    const folder = ask('notes');
    approvals.decide(await wait(), true);
    await folder;
    assert.deepEqual(revealed, [join(f.project.path, 'notes')]);
    await rename(f.workspace, join(f.directory, 'former-workspace'));
    await symlink(f.directory, f.workspace, 'dir');
    await assert.rejects(ask('former-workspace/paper.md'), { code: 'protectedPathInvalid' });
    assert.equal(approvals.list('session').length, 0);
  } finally {
    await f.close();
  }
});
