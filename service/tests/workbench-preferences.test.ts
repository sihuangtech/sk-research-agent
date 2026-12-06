import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  choices,
  createWorkbenchPreferences,
  shouldSubmitTask,
} from '../../frontend/src/state/workbenchPreferences.js';

function fixture() {
  const values = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  return { values, storage, prefs: createWorkbenchPreferences(storage) };
}

test('workbench defaults match the original workspace; each valid change survives restart', () => {
  const { storage, prefs, values } = fixture();
  const current = () =>
    Object.fromEntries(
      (Object.keys(choices) as (keyof typeof choices)[]).map((k) => [k, prefs.read(k)]),
    );
  assert.deepEqual(current(), {
    desktopAlerts: 'on',
    sendKeys: 'modified',
    chatSize: '13',
    toolOutput: 'folded',
    editorSize: '12',
    wrapLines: 'on',
    pdfScale: 'fit',
  });
  let notifications = 0;
  const unsubscribe = prefs.subscribe(() => notifications++);
  const keys = Object.keys(choices) as (keyof typeof choices)[];
  for (const key of keys) {
    const value = choices[key][1];
    prefs.write(key, value);
    prefs.write(key, value);
  }
  assert.equal(notifications, keys.length);
  unsubscribe();
  const restarted = createWorkbenchPreferences(storage);
  for (const key of keys) assert.equal(restarted.read(key), choices[key][1]);
  assert.equal(values.size, keys.length);
});

test('untrusted values fall back; external changes and denied disk writes work without resetting other choices', () => {
  const { values, prefs } = fixture();
  values.set('second-moon.workbench.editorSize', '60000');
  assert.equal(prefs.read('editorSize'), '12');
  prefs.write('editorSize', '9999');
  assert.equal(prefs.read('editorSize'), '12');
  prefs.write('chatSize', '19');
  prefs.write('pdfScale', '2');
  values.set('second-moon.workbench.pdfScale', '1.5');
  prefs.externalChange('second-moon.workbench.pdfScale');
  assert.equal(prefs.read('pdfScale'), '1.5');
  assert.equal(prefs.read('chatSize'), '19');
  values.clear();
  prefs.externalChange(null);
  assert.equal(prefs.read('chatSize'), '13');
  const privateWindow = createWorkbenchPreferences(() => {
    throw Error('storage denied');
  });
  assert.equal(privateWindow.read('sendKeys'), 'modified');
  privateWindow.write('sendKeys', 'enter');
  assert.equal(privateWindow.read('sendKeys'), 'enter');
});

test('selected send shortcut never submits IME confirmation, repeat, Shift+Enter or Alt+Enter', () => {
  const enter = {
    key: 'Enter',
    keyCode: 13,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    repeat: false,
  };
  assert.equal(shouldSubmitTask('modified', enter), false);
  assert.equal(shouldSubmitTask('enter', enter), true);
  for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
    assert.equal(shouldSubmitTask('modified', { ...enter, ...modifier }), true);
    assert.equal(shouldSubmitTask('enter', { ...enter, ...modifier }), false);
  }
  for (const shortcut of choices.sendKeys) {
    const base = { ...enter, ctrlKey: shortcut === 'modified' };
    for (const action of [
      { shiftKey: true },
      { altKey: true },
      { repeat: true },
      { key: 'x' },
      { isComposing: true },
      { keyCode: 229 },
    ]) {
      assert.equal(shouldSubmitTask(shortcut, { ...base, ...action }), false);
    }
  }
});
