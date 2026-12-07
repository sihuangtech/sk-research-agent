import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { fixture, provider, waitFor } from './helpers.js';
import { scriptedModel } from './scripted-model.js';
import { workflowFileAllowed } from '../agent/workflow-guard.js';
import { lockProfile, loopback } from '../../scripts/research-cli/client.mjs';
import { saveManuscript, manuscript } from '../../scripts/research-cli/evidence.mjs';
import { completedStages } from '../../scripts/research-cli/pipeline.mjs';
const exec = promisify(execFile);
const cli = resolve('scripts/second-moon.mjs');

test('CLI pipeline persists actual stage responses, resumes, checks sources and exports only real draft text', async () => {
  const f = await fixture();
  const model = await scriptedModel((_n, request) => {
    const task = request.messages.filter((m: { role: string }) => m.role === 'user').at(-1).content;
    const stage = /Second Moon workflow: (\w+)/.exec(JSON.stringify(task))?.[1];
    return { text: `# Fixture output: ${stage}\nThis is a test, not a scientific result.` };
  });
  try {
    const url = await f.server.app.listen({ host: '127.0.0.1', port: 0 });
    const env = { ...process.env, SECOND_MOON_URL: url, AGENTIC_TOKEN: f.token };
    await writeFile(join(f.directory, 'AGENTS.md'), 'ANCESTOR_CONTEXT_CANARY_NOT_FOR_PROVIDER');
    const run = (...args: string[]) =>
      exec(process.execPath, [cli, ...args], { env, timeout: 20000 });
    const p = await f.call('/providers', 'POST', provider(model.baseUrl));
    const { stdout: started } = await run('start', '--project', f.workspace, '--provider', p.id);
    const id = started.trim();
    await run('stage', 'direction');
    assert.equal(model.requests.length, 0);
    await run('pipeline', '--session', id, '--task', 'Fixture only.', '--through', 'plan', '--run');
    assert.equal(model.requests.length, 3);
    assert.ok(!JSON.stringify(model.requests).includes('ANCESTOR_CONTEXT_CANARY_NOT_FOR_PROVIDER'));
    await run(
      'pipeline',
      '--session',
      id,
      '--task',
      'Fixture only.',
      '--through',
      'plan',
      '--resume',
      '--run',
    );
    assert.equal(model.requests.length, 3);
    assert.ok(model.toolNames(0).includes('literature_search'));
    assert.ok(!model.toolNames(0).some((t: string) => ['bash', 'powershell', 'write'].includes(t)));
    await assert.rejects(run('export', '--session', id), /未发现可导出的论文正文/);
    await assert.rejects(
      run('stage', 'experiment', '--session', id, '--task', 'No experiment.', '--run'),
      /交互式终端/,
    );
    await assert.rejects(
      run('stage', 'final', '--session', id, '--task', 'Fixture.', '--run'),
      /终稿阶段已暂停/,
    );
    await writeFile(join(f.workspace, 'notes.md'), 'actual local evidence');
    await run(
      'evidence',
      '--session',
      id,
      '--source',
      'notes.md',
      '--title',
      'Fixture',
      '--note',
      'Recorded from file.',
      '--quote',
      'local evidence',
    );
    assert.match((await run('audit', '--session', id)).stdout, /excerpt-matched — unchanged/);
    await run(
      'pipeline',
      '--from',
      'draft',
      '--through',
      'final',
      '--session',
      id,
      '--task',
      'Fixture.',
      '--run',
    );
    assert.equal(model.requests.length, 5);
    await run('export', '--session', id, '--output', 'paper.md');
    const text = await readFile(join(f.workspace, 'paper.md'), 'utf8');
    assert.match(text, /Fixture output: final/);
    assert.match(text, /notes\.md/);
    await assert.rejects(run('export', '--session', id, '--output', 'paper.md'), /EEXIST/);
    await writeFile(join(f.workspace, 'notes.md'), 'changed');
    assert.match((await run('audit', '--session', id)).stdout, /excerpt-matched — changed/);
    assert.match((await run('status', '--session', id)).stdout, /workflow: final/);
    assert.match((await run('stop', '--session', id)).stdout, /本会话已停止/);
    assert.ok(!(await run('providers')).stdout.includes('test-secret'));
  } finally {
    await model.close();
    await f.close();
  }
});

test('interactive experiment requires itemized approval even for a harmless shell command; subscriptions block unattended', async () => {
  const f = await fixture();
  const model = await scriptedModel((n) =>
    n === 0
      ? {
          tool: process.platform === 'win32' ? 'powershell' : 'bash',
          args: { command: 'echo harmless' },
        }
      : { text: 'Not executed.' },
  );
  try {
    const p = await f.call('/providers', 'POST', provider(model.baseUrl));
    const session = await f.call('/sessions', 'POST', {
      providerId: p.id,
      projectId: f.project.id,
    });
    const stage = { task: 'Local mock only.', stage: 'experiment', interactive: true };
    await f.call(`/sessions/${session.id}/workflow`, 'POST', stage);
    const snap = await waitFor(
      () => f.call(`/sessions/${session.id}`),
      (s) => s.approvals.length === 1,
    );
    assert.equal(snap.approvals[0].reason, 'workflowCommand');
    assert.equal(snap.approvals[0].action, 'echo harmless');
    await f.call(`/approvals/${snap.approvals[0].id}`, 'POST', { approved: false });
    await waitFor(
      () => f.call(`/sessions/${session.id}`),
      (s) => s.conversation.status === 'idle',
    );
    const requests = model.requests.length;
    const restricted = await f.call('/providers', 'POST', {
      name: 'Fixture plan',
      presetId: 'chatgpt',
    });
    const other = await f.call('/sessions', 'POST', {
      providerId: restricted.id,
      projectId: f.project.id,
    });
    await assert.rejects(
      f.call(`/sessions/${other.id}/workflow`, 'POST', {
        ...stage,
        interactive: false,
        stage: 'plan',
      }),
      /interactivePlanOnly/,
    );
    assert.equal(model.requests.length, requests);
  } finally {
    await model.close();
    await f.close();
  }
});

test('CLI does not attach to remote hosts, overwrite manuscripts, adopt an existing profile, or follow workspace symlinks', async () => {
  assert.equal(loopback('http://127.0.0.1:4019'), 'http://127.0.0.1:4019');
  for (const bad of [
    'https://example.com',
    'http://example.org:80',
    'http://u:p@127.0.0.1:41',
    'http://127.0.0.1:41/remote',
  ])
    assert.throws(() => loopback(bad));
  const root = await realpath(await mkdtemp(join(tmpdir(), 'second-moon-cli-root-')));
  const outside = await mkdtemp(join(tmpdir(), 'second-moon-cli-outside-'));
  try {
    const unlock = await lockProfile(root);
    await assert.rejects(lockProfile(root), /占用/);
    await unlock();
    // A lock left by a CLI that crashed is taken over; one held by a live process is not.
    const { stdout: gone } = await exec(process.execPath, ['-e', 'console.log(process.pid)']);
    await writeFile(join(root, '.active'), gone.trim());
    await (await lockProfile(root))();
    await writeFile(join(root, '.active'), String(process.ppid));
    await assert.rejects(lockProfile(root), /占用/);
    await rm(join(root, '.active'));
    await writeFile(join(outside, 'data'), 'preserve');
    await assert.rejects(lockProfile(outside), /非空目录/);
    await symlink(outside, join(root, 'link'), 'dir');
    const project = { path: root, protectedPaths: ['raw.md'] };
    for (const path of ['../escape.md', 'link/out.md', 'raw.md'])
      await assert.rejects(saveManuscript(project, path, 'test'));
    assert.equal(await workflowFileAllowed(root, 'read', { path: '../escape.md' }, []), false);
    assert.equal(await workflowFileAllowed(root, 'write', { path: 'link/new' }, []), false);
    assert.equal(await workflowFileAllowed(root, 'write', { path: 'safe/new.md' }, []), true);
    for (const path of [
      'file:///not-a-workspace-input',
      '@notes.md',
      '~/notes.md',
      'missing-input.md',
    ])
      assert.equal(await workflowFileAllowed(root, 'read', { path }, []), false);
    assert.equal(await workflowFileAllowed(root, 'write', { path: 'RAW.md' }, ['raw.md']), false);
    assert.equal(await workflowFileAllowed(join(root, 'link'), 'ls', {}, []), false);
    assert.equal(await workflowFileAllowed(root, 'edit', { path: 'raw.md' }, ['raw.md']), false);
    assert.throws(() =>
      manuscript({
        conversation: { status: 'idle' },
        messages: [
          { role: 'user', text: '[Second Moon workflow: draft] test' },
          { role: 'assistant', text: 'tool call only', hasToolCalls: true },
        ],
      }),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('redoing an upstream stage invalidates older downstream drafts for pipeline resume', () => {
  const messages = ['direction', 'literature', 'plan', 'draft', 'final', 'plan'].flatMap(
    (stage) => [
      { role: 'user', text: `[Second Moon workflow: ${stage}] test` },
      { role: 'assistant', text: 'Fixture output.' },
    ],
  );
  assert.deepEqual(
    [...completedStages({ messages, conversation: { status: 'idle' } })],
    ['direction', 'literature', 'plan'],
  );
});
