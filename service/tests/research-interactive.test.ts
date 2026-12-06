import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { interactiveResearch } from '../../scripts/research-cli/interactive.mjs';

const providerId = 'abcdef01-1111-2222-3333-abcdef000001';
const projectId = 'abcdef01-1111-2222-3333-abcdef000002';
const sessionId = 'abcdef01-1111-2222-3333-abcdef000003';
const nextSession = 'abcdef01-1111-2222-3333-abcdef000004';

function inputs(lines: string[]) {
  return async () => {
    const line = lines.shift();
    if (line === undefined)
      throw Object.assign(new Error('test terminal EOF'), { code: 'CLI_EOF' });
    return line;
  };
}

test('The interactive welcome, stages, and unconfigured text need no profile or model', async () => {
  const output: string[] = [];
  await interactiveResearch({
    open: async () => assert.fail('offline interactive commands opened a profile'),
    read: inputs(['/help', '/stages', '/stage plan', '评估这些数据', '/exit']),
    write: (line: string) => output.push(line),
    run: async () => assert.fail('unconfigured text was sent'),
  });
  assert.match(output.join('\n'), /交互研究终端/);
  assert.match(output.join('\n'), /plan — 实验方案与评估设计/);
  assert.match(output.join('\n'), /请先用 \/project/);
});

test('Interactive turns stay in the selected project and resume the same guarded session', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'second moon 项目 '));
  try {
    const project = { id: projectId, path: await realpath(dir) };
    const provider = { id: providerId, name: '测试模型', model: '本地', billing: 'local' };
    const stored = { id: sessionId, projectId, providerId, status: 'idle', title: '阶段研究' };
    const queries: unknown[][] = [];
    const turns: unknown[][] = [];
    let openings = 0;
    let closings = 0;
    const call = async (path: string, method?: string, body?: unknown) => {
      queries.push([path, method, body]);
      if (path === '/projects') return project;
      if (path === '/overview')
        return { projects: [project], providers: [provider], sessions: [stored] };
      if (path === '/sessions')
        return {
          id: queries.filter(([p]) => p === '/sessions').length === 1 ? sessionId : nextSession,
        };
      if (path === `/sessions/${sessionId}`)
        return {
          messages: [{ role: 'user', text: '[Second Moon workflow: literature] 找前人研究' }],
        };
      return assert.fail(path);
    };
    await interactiveResearch({
      open: async () => {
        openings++;
        return {
          call,
          close: async () => {
            closings++;
          },
        };
      },
      read: inputs([
        `/project "${dir}"`,
        `/use ${providerId}`,
        '/stage plan',
        '先谈研究问题',
        '接着讲如何检验',
        `/resume ${sessionId}`,
        '还有哪些论文',
        '/new',
        '开启新的研究',
        '/exit',
      ]),
      write: () => {},
      run: async (actualCall, id, stage, task, tty, signal) => {
        assert.equal(typeof actualCall, 'function');
        assert.equal(signal.aborted, false);
        turns.push([id, stage, task, tty]);
      },
    });
    assert.deepEqual(
      queries.filter(([p]) => p === '/projects'),
      [['/projects', 'POST', { path: project.path }]],
    );
    assert.deepEqual(
      queries.filter(([p]) => p === '/sessions'),
      Array.from({ length: 2 }, () => ['/sessions', 'POST', { projectId, providerId }]),
    );
    assert.deepEqual(turns, [
      [sessionId, 'plan', '先谈研究问题', true],
      [sessionId, 'plan', '接着讲如何检验', true],
      [sessionId, 'literature', '还有哪些论文', true],
      [nextSession, 'literature', '开启新的研究', true],
    ]);
    assert.equal(openings, 1);
    assert.equal(closings, 1);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('EOF exits interactive mode and releases the profile', async () => {
  let closed = false;
  await interactiveResearch({
    open: async () => ({
      call: async () => ({ providers: [] }),
      close: async () => {
        closed = true;
      },
    }),
    read: inputs(['/providers']),
    write: () => {},
  });
  assert.equal(closed, true);
});
