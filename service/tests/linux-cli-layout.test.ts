import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { test } from 'node:test';
import config from '../../src-tauri/tauri.conf.json' with { type: 'json' };

test('every installed Linux format ships the tracked short command and keeps the CLI resource layout', async () => {
  const launcher = new URL('../../scripts/linux/secondmoon', import.meta.url);
  const script = await readFile(launcher, 'utf8');
  if (process.platform !== 'win32') assert.ok((await stat(launcher)).mode & 0o111);
  for (const system of ['deb', 'rpm', 'pacman'] as const) {
    assert.ok(config.bundle.targets.includes(system));
    assert.deepEqual(config.bundle.linux[system].files, {
      '/usr/bin/secondmoon': '../scripts/linux/secondmoon',
    });
  }
  assert.ok(config.bundle.targets.includes('appimage'));
  assert.deepEqual(config.bundle.resources, { 'runtime/': 'runtime/' });
  assert.ok(config.bundle.externalBin.includes('binaries/research-node'));
  const entry = `/usr/lib/${config.productName}/runtime/scripts/second-moon.mjs`;
  // 真实无需显示器的入口：不借用 PATH 上的同名二进制，不经 GUI，参数形式和退出状态原样传递。
  const commands = script.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  assert.deepEqual(commands, [`exec /usr/bin/research-node '${entry}' "$@"`]);
});
