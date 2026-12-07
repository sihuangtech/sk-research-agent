import { realpath } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { settledPath } from '../agent/protected-files.js';

/**
 * Where a sandboxed command may write. Everything else stays readable but read-only, so a command
 * cannot change files outside the project by accident, and protected paths stay intact even when a
 * command is written in a way the approval rules do not recognise.
 */
export interface SandboxPolicy {
  /** The project folder, as a real path. */
  project: string;
  /** Folders outside the project that commands may write: temporary files and tool caches. */
  writable: string[];
  /** Protected paths inside the project. Each is listed as written and as its real path. */
  readOnly: string[];
}
// Caches research tools write during ordinary runs (font caches, compiled packages, kernels).
// Installing software is not covered: that needs the researcher's approval and runs unconfined.
const homeCaches = [
  '.cache',
  'Library/Caches',
  '.matplotlib',
  '.config/matplotlib',
  '.ipython',
  '.jupyter',
  '.local/share/jupyter',
  '.julia/compiled',
  '.julia/logs',
  '.julia/scratchspaces',
  '.keras',
  '.nv',
  '.npm',
];
const real = (path: string) => realpath(path).catch(() => path);

export async function sandboxPolicy(projectPath: string, protectedPaths: string[]) {
  const project = await realpath(projectPath);
  const temporary = await real(tmpdir());
  const home = homedir();
  const writable = new Set<string>([temporary, '/dev']);
  if (process.platform === 'darwin') {
    // The per-user folder holds both TMPDIR (…/T) and the user cache directory (…/C).
    writable.add(dirname(temporary));
    writable.add('/private/tmp');
  } else writable.add('/tmp');
  for (const cache of homeCaches) writable.add(await real(join(home, cache)));
  const readOnly = new Set<string>();
  for (const path of protectedPaths) {
    const logical = resolve(project, path);
    readOnly.add(logical);
    readOnly.add(await settledPath(logical));
  }
  return { project, writable: [...writable], readOnly: [...readOnly] } satisfies SandboxPolicy;
}
/** Quotes `text` as one word for POSIX shells. */
export const shellWord = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`;
