import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createReadingMemory,
  EditorBuffers,
  fileKey,
  validPage,
} from '../../frontend/src/state/reader.js';

test('reader resumes coordinates per project/file without replaying a stale source jump', () => {
  const values = new Map<string, string>();
  const storage = () => ({
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, v);
    },
  });
  const memory = createReadingMemory(storage);
  assert.equal(memory.consume('p', 'paper.pdf', 12, 1), true);
  memory.rememberFile('p', 'paper.pdf');
  memory.rememberPage('p', 'paper.pdf', 12);
  memory.rememberPage('p', 'paper.pdf', 15);
  assert.equal(memory.consume('p', 'paper.pdf', 12, 1), false);
  assert.equal(memory.consume('p', 'paper.pdf', 12, 2), true);
  assert.equal(memory.consume('p', 'paper.pdf', 5, 3), true);
  assert.equal(memory.page('p2', 'paper.pdf'), 1);
  assert.equal(memory.lastFile('p2'), '');
  assert.equal(memory.page('p', 'supplement.pdf'), 1);
  const restored = createReadingMemory(storage);
  assert.equal(restored.page('p', 'paper.pdf'), 15);
  assert.equal(restored.lastFile('p'), 'paper.pdf');
  assert.equal(validPage(99, 4), 4);
  for (const invalid of [-1, 0, NaN, 1.1, Infinity]) assert.equal(validPage(invalid, 4), 1);
});

test('reader works without persistent storage', () => {
  const memory = createReadingMemory(() => {
    throw new Error('denied');
  });
  memory.rememberFile('p', 'work.md');
  memory.rememberPage('p', 'work.pdf', 4);
  assert.equal(memory.lastFile('p'), 'work.md');
  assert.equal(memory.page('p', 'work.pdf'), 4);
});

test('a dirty file keeps the original from before an external edit, even after changing projects', async () => {
  const state = new EditorBuffers();
  const a = fileKey('A', 'report.md');
  const b = fileKey('B', 'report.md');
  const leave = state.subscribe(a, () => {});
  state.load(a, 'disk');
  state.edit(a, 'my edits');
  leave();
  assert.equal(state.get(b), undefined);
  const back = state.subscribe(a, () => {});
  state.load(a, 'external edits');
  await assert.rejects(
    state.save(a, async (text, original) => {
      assert.equal(text, 'my edits');
      assert.equal(original, 'disk');
      throw new Error('conflict');
    }),
    /conflict/,
  );
  assert.deepEqual(state.get(a), { original: 'disk', content: 'my edits', saving: false });
  const beforeRead = state.get(a)!;
  state.edit(a, 'kept typing');
  state.discard(a, beforeRead, 'external edits');
  assert.equal(state.get(a)?.content, 'kept typing');
  state.discard(a, state.get(a)!, 'external edits');
  back();
  assert.equal(state.get(a), undefined);
});

test('switching away or typing during save preserves newer work and prevents overlapping writes', async () => {
  const state = new EditorBuffers();
  const key = fileKey('p', 'x.md');
  const close = state.subscribe(key, () => {});
  state.load(key, 'v1');
  state.edit(key, 'v2');
  let finish!: () => void;
  const done = state.save(
    key,
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await state.save(key, () => assert.fail('duplicate write'));
  state.edit(key, 'v3');
  close();
  finish();
  await done;
  assert.deepEqual(state.get(key), { original: 'v2', content: 'v3', saving: false });
  await state.save(key, async (text, base) => {
    assert.equal(text, 'v3');
    assert.equal(base, 'v2');
  });
  assert.equal(state.get(key), undefined);
});
