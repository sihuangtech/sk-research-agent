import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addSource,
  ChatDrafts,
  composeMessage,
  draftKey,
} from '../../frontend/src/state/chatDrafts.js';
import { fixture } from './helpers.js';

test('A delayed send never clears a different chat or a subsequently edited draft', () => {
  const cache = new ChatDrafts();
  const first = draftKey('project-a', ''),
    other = draftKey('project-b', '');
  const otherSession = draftKey('project-a', 'previous-chat');
  const source = { path: 'methods.pdf', page: 2, quote: 'First line\nSecond line' };
  const sent = addSource({ text: 'Explain this.', sources: [] }, source);
  cache.put(first, sent);
  cache.put(other, { text: 'Secret B', sources: [] });
  cache.put(otherSession, { text: 'More questions', sources: [] });
  assert.equal(addSource(sent, source), sent);
  assert.equal(
    composeMessage(sent),
    'Explain this.\n\nmethods.pdf — p. 2\n> First line\n> Second line',
  );
  cache.put(first, { ...sent, text: 'Wait, compare the controls too.' });
  assert.equal(cache.clearSent(first, sent), false);
  assert.match(cache.get(first).text, /controls/);
  assert.equal(cache.clearSent(first, cache.get(first)), true);
  assert.deepEqual(cache.get(first), { text: '', sources: [] });
  assert.equal(cache.get(other).text, 'Secret B');
  assert.equal(cache.get(otherSession).text, 'More questions');
});

test('Artifact history matches exact paths and pairs commands only inside the same project', async () => {
  const f = await fixture();
  try {
    const base = {
      projectId: f.project.id,
      sessionId: 'session-a',
      tool: 'research_job',
      callId: 'run',
    };
    await f.server.store.appendExecution({
      ...base,
      id: 'start',
      phase: 'started',
      createdAt: 1,
      arguments: { command: 'plot results.csv' },
    });
    await f.server.store.appendExecution({
      ...base,
      id: 'finish',
      phase: 'completed',
      createdAt: 2,
      exitCode: 0,
      files: [{ path: 'figs/a.png', role: 'artifact', verification: 'file-snapshot' }],
    });
    await f.server.store.appendExecution({
      ...base,
      id: 'foreign',
      projectId: 'project-b',
      phase: 'started',
      createdAt: 3,
      arguments: { command: 'not for this project' },
    });
    await f.server.store.appendExecution({
      ...base,
      id: 'foreign-end',
      projectId: 'project-b',
      phase: 'completed',
      createdAt: 4,
      files: [{ path: 'figs/a.png', role: 'artifact', verification: 'file-snapshot' }],
    });
    const uri = '/projects/' + f.project.id + '/artifact-runs?path=';
    assert.deepEqual(await f.call(uri + 'a.png'), []);
    const runs = await f.call(uri + 'figs%2Fa.png');
    assert.deepEqual(runs, [
      {
        id: 'finish',
        tool: 'research_job',
        phase: 'completed',
        createdAt: 2,
        sessionId: 'session-a',
        exitCode: 0,
        command: 'plot results.csv',
      },
    ]);
  } finally {
    await f.close();
  }
});
