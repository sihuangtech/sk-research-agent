import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fixture, waitFor } from './helpers.js';

test('checkpoints list what the project ignore rules leave out', async () => {
  const f = await fixture();
  try {
    const at = (path: string) => join(f.workspace, path);
    await writeFile(at('.gitignore'), 'results/\n*.log\n');
    await writeFile(at('analysis.py'), 'v1');
    await mkdir(at('results'));
    await writeFile(at('results/table.csv'), '1,2');
    await writeFile(at('run.log'), 'log');
    await mkdir(at('node_modules'));
    await writeFile(at('node_modules/x.js'), '');
    const saved = await f.call(`/projects/${f.project.id}/checkpoints`, 'POST', { label: 'now' });
    assert.equal(saved.files, 2);
    assert.deepEqual([...saved.ignored].sort(), ['results/', 'run.log']);
    assert.equal(saved.ignoredCount, 2);
  } finally {
    await f.close();
  }
});

test('a checkpoint is not restored while a background command runs in the project', async () => {
  const f = await fixture();
  try {
    await writeFile(join(f.workspace, 'a.txt'), 'v1');
    const saved = await f.call(`/projects/${f.project.id}/checkpoints`, 'POST', { label: 'now' });
    const job = await f.call(`/projects/${f.project.id}/jobs`, 'POST', { command: 'sleep 5' });
    const response = await f.server.app.inject({
      url: `/api/checkpoints/${saved.id}/restore`,
      method: 'POST',
      headers: { authorization: `Bearer ${f.token}` },
    });
    assert.equal(response.statusCode, 409);
    assert.equal(response.json().code, 'checkpointBusy');
    await f.call(`/jobs/${job.id}/cancel`, 'POST');
    await waitFor(
      () => f.call(`/projects/${f.project.id}/jobs`),
      (jobs) => jobs[0].status !== 'running',
    );
  } finally {
    await f.close();
  }
});
