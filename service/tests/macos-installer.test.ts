import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
  chmod,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
const run = promisify(execFile);

test('Mac Installer hooks only create the official short command, preserving unrelated paths and directory permissions', {
  skip: process.platform !== 'darwin',
}, async () => {
  const base = await mkdtemp(join(tmpdir(), 'second-moon-pkg-test-'));
  try {
    const scripts = join(base, 'scripts');
    const volume = join(base, 'volume');
    const bin = join(volume, 'usr/local/bin');
    const cmd = join(bin, 'secondmoon');
    const app = join(volume, 'Applications/Second Moon.app/Contents');
    const launcher = resolve('scripts/macos/secondmoon');
    await mkdir(scripts);
    await mkdir(volume);
    for (const f of ['preinstall', 'postinstall', 'install-cli', 'launcher']) {
      const path = join(scripts, f);
      await copyFile(f === 'launcher' ? launcher : resolve('scripts/macos/installer', f), path);
      await chmod(path, 0o755);
    }
    const hook = (name: string) =>
      run('/bin/sh', [join(scripts, name), '/test.pkg', '/Applications', volume]);
    await hook('preinstall');
    await assert.rejects(stat(bin), { code: 'ENOENT' });
    await mkdir(join(app, 'MacOS'), { recursive: true });
    await mkdir(join(app, 'Resources/runtime/scripts'), { recursive: true });
    const plist = join(app, 'Info.plist');
    await run('/usr/bin/plutil', ['-create', 'xml1', plist]);
    await run('/usr/bin/plutil', [
      '-insert',
      'CFBundleIdentifier',
      '-string',
      'test.unrelated',
      plist,
    ]);
    await assert.rejects(hook('preinstall'), /未替换/);
    await run('/usr/bin/plutil', [
      '-replace',
      'CFBundleIdentifier',
      '-string',
      'cn.skstudio.researchagent.desktop',
      plist,
    ]);
    await writeFile(join(app, 'MacOS/research-node'), 'fixture', { mode: 0o755 });
    await writeFile(join(app, 'Resources/runtime/scripts/second-moon.mjs'), '');
    await hook('postinstall');
    await assert.rejects(lstat(join(bin, 'second-moon')), { code: 'ENOENT' });
    assert.deepEqual(await readFile(cmd), await readFile(launcher));
    assert.equal((await stat(cmd)).mode & 0o777, 0o755);
    await chmod(bin, 0o750);
    const inode = (await stat(cmd)).ino;
    await hook('preinstall');
    await hook('postinstall');
    assert.equal((await stat(cmd)).ino, inode);
    assert.equal((await stat(bin)).mode & 0o777, 0o750);
    await unlink(cmd);
    await writeFile(cmd, 'must not be overwritten', { mode: 0o755 });
    for (const h of ['preinstall', 'postinstall'])
      await assert.rejects(hook(h), /An unrelated launcher exists/);
    assert.equal(await readFile(cmd, 'utf8'), 'must not be overwritten');
    await unlink(cmd);
    await symlink('does-not-exist', cmd);
    await assert.rejects(hook('preinstall'), /An unrelated launcher exists/);
    assert.ok((await lstat(cmd)).isSymbolicLink());
    await unlink(cmd);
    await rm(bin, { recursive: true });
    await symlink(base, bin);
    await assert.rejects(hook('postinstall'), /符号链接/);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});
