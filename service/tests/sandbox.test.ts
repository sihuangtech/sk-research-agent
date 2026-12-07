import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { localTools } from '../agent/local-tools.js';
import { CommandSandbox, sandboxMode } from '../sandbox/index.js';
import type { SandboxPolicy } from '../sandbox/policy.js';
import { bwrapArguments, seatbeltProfile } from '../sandbox/wrappers.js';
import { fixture, provider, waitFor } from './helpers.js';
import { scriptedModel } from './scripted-model.js';

const policy: SandboxPolicy = {
  project: '/work/study',
  writable: ['/tmp', '/dev', '/home/me/.cache'],
  readOnly: ['/work/study/data/raw'],
};

test('sandbox rules allow the project and caches and keep protected paths read-only', () => {
  const profile = seatbeltProfile(policy);
  const allow = profile.indexOf('(allow file-write* (subpath "/work/study")');
  const deny = profile.indexOf('(deny file-write* (literal "/work/study/data/raw")');
  // Seatbelt applies the last matching rule: protected paths must be denied after the allow.
  assert.ok(allow > 0 && deny > allow, profile);
  assert.match(profile, /\(subpath "\/home\/me\/\.cache"\)/);
  assert.match(seatbeltProfile({ ...policy, project: '/a "b"' }), /"\/a \\"b\\""/);
  const args = bwrapArguments(policy, '/work/study/analysis');
  const at = (flag: string, path: string) =>
    args.findIndex((value, i) => value === flag && args[i + 1] === path);
  assert.ok(at('--ro-bind', '/') === 1);
  assert.ok(at('--bind', '/work/study') > at('--ro-bind', '/'));
  assert.ok(at('--ro-bind-try', '/work/study/data/raw') > at('--bind', '/work/study'));
  assert.deepEqual(args.slice(-2), ['--chdir', '/work/study/analysis']);
});

test('an approved command leaves the sandbox once; others stay confined', () => {
  const sandbox = new CommandSandbox('seatbelt', policy);
  sandbox.release('pip install numpy');
  assert.equal(sandbox.wrap('pip install numpy', '/work/study'), 'pip install numpy');
  assert.match(sandbox.wrap('pip install numpy', '/work/study'), /^exec \/usr\/bin\/sandbox-exec /);
  const linux = new CommandSandbox('bwrap', policy).wrap("echo 'hi'", '/work/study');
  assert.match(linux, /^exec bwrap '--die-with-parent' /);
  assert.ok(linux.endsWith(`-- bash -c 'echo '\\''hi'\\'''`), linux);
});

test('the write tool refuses a protected file even when called directly', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'second-moon-tools-')));
  try {
    await mkdir(join(root, 'data'));
    await writeFile(join(root, 'data', 'raw.csv'), 'original');
    const project = { id: 'p', path: root, name: 'p', createdAt: 0, protectedPaths: ['data'] };
    const write = localTools(project, 'en').find((tool) => tool.name === 'write')!;
    const run = (path: string) =>
      write.execute('call', { path, content: 'x' }, undefined, undefined, undefined as never);
    await assert.rejects(run(join(root, 'data', 'raw.csv')), /protected/);
    await assert.rejects(run(join(root, 'DATA', 'raw.csv')), (error) =>
      process.platform === 'linux' ? true : /protected/.test(String(error)),
    );
    await run(join(root, 'notes.md'));
    assert.equal(await readFile(join(root, 'data', 'raw.csv'), 'utf8'), 'original');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const run = (command: string) =>
  new Promise<number | null>((resolve) => {
    const child = spawn(command, { shell: '/bin/sh', stdio: 'ignore' });
    child.on('close', resolve);
  });

test('a confined command can write the project but nothing outside it', async (t) => {
  const mode = await sandboxMode();
  if (!mode) return t.skip('no command sandbox on this system');
  const base = await realpath(await mkdtemp(join(tmpdir(), 'second-moon-sandbox-')));
  try {
    const project = join(base, 'project');
    await mkdir(join(project, 'data'), { recursive: true });
    await writeFile(join(project, 'data', 'raw.csv'), 'original');
    await mkdir(join(base, 'elsewhere'));
    // Temporary folders are writable in real use; here only the project is, to test the boundary.
    const strict = new CommandSandbox(mode, {
      project,
      writable: ['/dev'],
      readOnly: [join(project, 'data')],
    });
    const confined = (command: string) => run(strict.wrap(command, project));
    assert.equal(await confined(`echo ok > '${join(project, 'out.txt')}'`), 0);
    assert.notEqual(await confined(`echo no > '${join(base, 'elsewhere', 'x.txt')}'`), 0);
    assert.notEqual(await confined(`echo no > '${join(project, 'data', 'raw.csv')}'`), 0);
    assert.notEqual(await confined(`rm -rf '${join(project, 'data')}'`), 0);
    assert.equal(existsSync(join(base, 'elsewhere', 'x.txt')), false);
    assert.equal(await readFile(join(project, 'data', 'raw.csv'), 'utf8'), 'original');
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

test('a command the rules miss still cannot change protected data', async (t) => {
  if (!(await sandboxMode())) return t.skip('no command sandbox on this system');
  const f = await fixture();
  // The write happens inside a script file, so the command text names no protected path.
  const model = await scriptedModel((n) =>
    n === 0 ? { tool: 'bash', args: { command: 'node tools/tidy.js' } } : { text: 'Done.' },
  );
  try {
    await mkdir(join(f.workspace, 'data'));
    await writeFile(join(f.workspace, 'data', 'raw.csv'), 'original');
    await mkdir(join(f.workspace, 'tools'));
    await writeFile(
      join(f.workspace, 'tools', 'tidy.js'),
      "require('fs').writeFileSync('data/raw.csv', 'tampered');",
    );
    await f.call(`/projects/${f.project.id}/protected`, 'PUT', { paths: ['data'] });
    assert.deepEqual(await f.call('/sandbox'), { mode: await sandboxMode(), enabled: true });
    const p = await f.call('/providers', 'POST', provider(model.baseUrl));
    const s = await f.call('/sessions', 'POST', { projectId: f.project.id, providerId: p.id });
    await f.call(`/sessions/${s.id}/messages`, 'POST', { text: 'Go.' });
    const done = await waitFor(
      () => f.call(`/sessions/${s.id}`),
      (r) => r.conversation.status !== 'running',
    );
    assert.equal(done.approvals.length, 0);
    assert.equal(await readFile(join(f.workspace, 'data', 'raw.csv'), 'utf8'), 'original');
    assert.equal((await f.call('/sandbox', 'PUT', { enabled: false })).enabled, false);
  } finally {
    await f.close();
    await model.close();
  }
});
