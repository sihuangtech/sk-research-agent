import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, realpath, symlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileVerdict } from '../agent/protected-files.js';
import { fixture, provider, waitFor } from './helpers.js';
import { scriptedModel, type Step } from './scripted-model.js';

const caseFolding = process.platform === 'darwin' || process.platform === 'win32';

test('protected paths hold however the path is spelled', async () => {
  const f = await fixture();
  try {
    const root = await realpath(f.workspace);
    await mkdir(join(root, 'data', 'raw'), { recursive: true });
    await mkdir(join(root, 'notes'));
    await symlink(join(root, 'data', 'raw'), join(root, 'notes', 'shortcut'));
    const cases: [string, string | null][] = [
      ['data/raw/a.csv', 'blocked'],
      [join(root, 'data', 'raw', 'a.csv'), 'blocked'],
      ['notes/../data/raw/a.csv', 'blocked'],
      ['./data//raw/a.csv', 'blocked'],
      ['notes/shortcut/a.csv', 'blocked'],
      ['data/raw', 'blocked'],
      ['data/rawish.csv', null],
      ['notes/a.md', null],
      [join(homedir(), '.second-moon-never-written'), 'outside'],
    ];
    if (caseFolding) cases.push(['Data/RAW/a.csv', 'blocked']);
    for (const [path, expected] of cases)
      assert.equal(await fileVerdict(root, path, ['data/raw']), expected, path);
  } finally {
    await f.close();
  }
});

type Fixture = Awaited<ReturnType<typeof fixture>>;
/** Starts a turn whose scripted steps are written after `setup` has prepared the project. */
async function turn(setup: (f: Fixture) => Promise<void>, script: (f: Fixture) => Promise<Step[]>) {
  const f = await fixture();
  await setup(f);
  const steps = await script(f);
  const model = await scriptedModel((n) => steps[Math.min(n, steps.length - 1)]);
  const p = await f.call('/providers', 'POST', provider(model.baseUrl));
  const s = await f.call('/sessions', 'POST', { projectId: f.project.id, providerId: p.id });
  await f.call(`/sessions/${s.id}/messages`, 'POST', { text: 'Go.' });
  const close = async () => {
    await f.close();
    await model.close();
  };
  return { f, s, close };
}
const protect = async (f: Awaited<ReturnType<typeof fixture>>) => {
  await mkdir(join(f.workspace, 'data'));
  await writeFile(join(f.workspace, 'data', 'raw.csv'), 'original');
  await f.call(`/projects/${f.project.id}/protected`, 'PUT', { paths: ['data'] });
};

test('an absolute or roundabout path cannot write a protected file', async () => {
  const { f, s, close } = await turn(
    async (f) => {
      await protect(f);
      await mkdir(join(f.workspace, 'notes'));
    },
    async (f) => [
      {
        tool: 'write',
        args: { path: join(await realpath(f.workspace), 'data', 'raw.csv'), content: 'tampered' },
      },
      { tool: 'edit', args: { path: 'notes/../data/raw.csv', oldText: 'original', newText: 'x' } },
      { text: 'Done.' },
    ],
  );
  try {
    const done = await waitFor(
      () => f.call(`/sessions/${s.id}`),
      (r) => r.conversation.status !== 'running',
    );
    assert.equal(await readFile(join(f.workspace, 'data', 'raw.csv'), 'utf8'), 'original');
    const results = done.messages.filter((m: any) => m.role === 'toolResult');
    assert.equal(results.length, 2);
    assert.ok(results.every((m: any) => m.isError));
    assert.equal(done.approvals.length, 0);
  } finally {
    await close();
  }
});

test('writing outside the project waits for the researcher', async () => {
  const outside = join(homedir(), `.second-moon-test-${process.pid}`);
  const { f, s, close } = await turn(
    async () => {},
    async () => [{ tool: 'write', args: { path: outside, content: 'x' } }, { text: 'Understood.' }],
  );
  try {
    const waiting = await waitFor(
      () => f.call(`/sessions/${s.id}`),
      (r) => r.approvals.length === 1,
    );
    assert.equal(waiting.approvals[0].reason, 'outside');
    assert.equal(waiting.approvals[0].action, outside);
    await f.call(`/approvals/${waiting.approvals[0].id}`, 'POST', { approved: false });
    await waitFor(
      () => f.call(`/sessions/${s.id}`),
      (r) => r.conversation.status !== 'running',
    );
    assert.equal(existsSync(outside), false);
  } finally {
    await close();
  }
});
