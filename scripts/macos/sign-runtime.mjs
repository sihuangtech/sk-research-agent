import { execFileSync } from 'node:child_process';
import { closeSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';

// Apple notarization rejects any Mach-O file in the bundle that lacks a Developer ID signature
// with a secure timestamp. Tauri signs only the app's own executables, so the native modules
// that npm packages ship inside runtime/node_modules (*.node, *.dylib, helper executables)
// are signed here, before the bundle is assembled.
const thin = new Set([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe]);

function isMachO(path) {
  const head = Buffer.alloc(8);
  const fd = openSync(path, 'r');
  try {
    if (readSync(fd, head, 0, 8, 0) < 8) return false;
  } finally {
    closeSync(fd);
  }
  const magic = head.readUInt32BE(0);
  if (thin.has(magic)) return true;
  // A universal binary shares 0xcafebabe with Java class files; its architecture count is small,
  // while a class file has its version (45 or more) there.
  return magic === 0xcafebabe && head.readUInt32BE(4) < 20;
}

function machOFiles(dir, found = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) machOFiles(path, found);
    else if (entry.isFile() && isMachO(path)) found.push(path);
  }
  return found;
}

export function signRuntime(runtime, identity) {
  const files = machOFiles(runtime);
  for (const file of files)
    execFileSync(
      'codesign',
      ['--force', '--timestamp', '--options', 'runtime', '--sign', identity, file],
      { stdio: 'inherit' },
    );
  console.log(`Signed ${files.length} native files in the bundled runtime.`);
  return files;
}
