import { realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { insidePath, toPosix } from '../research/workspace.js';

// macOS and Windows volumes are usually case-insensitive: `Data/raw` names the same folder as
// `data/raw`. Folding errs on the side of protection on the rare case-sensitive volume.
const foldsCase = process.platform === 'darwin' || process.platform === 'win32';
const fold = (path: string) => {
  const text = path.normalize('NFC');
  return foldsCase ? text.toLowerCase() : text;
};
const missing = (error: unknown) =>
  ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code || '');

/**
 * The real location of `target`. Links in the part that exists are followed; the part that does
 * not exist yet (a file about to be created) is kept as written.
 */
export async function settledPath(target: string) {
  const rest: string[] = [];
  let cursor = target;
  for (;;) {
    try {
      return join(await realpath(cursor), ...rest);
    } catch (error) {
      if (!missing(error)) throw error;
      const parent = dirname(cursor);
      if (parent === cursor) return target;
      rest.unshift(basename(cursor));
      cursor = parent;
    }
  }
}
const contains = (root: string, path: string) => {
  const rel = relative(root, path);
  return !(rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) ? rel : null;
};

/** Where a relative or absolute path lands: its project-relative path, or `null` outside it. */
export async function projectLocation(root: string, path: string) {
  const project = await realpath(root);
  const full = await settledPath(resolve(project, path));
  const rel = contains(project, full);
  return { full, rel: rel === null ? null : toPosix(rel) };
}
/** True when `rel` (project-relative, as stored) is a protected path or lies inside one. */
export function underProtected(rel: string, protectedPaths: string[]) {
  return protectedPaths.some((p) => insidePath(fold(rel), fold(p)));
}
let temporary: Promise<string> | undefined;
/** The system temporary folder, where scratch files may be written without approval. */
export function temporaryRoot() {
  temporary ??= realpath(tmpdir()).catch(() => tmpdir());
  return temporary;
}

export type FileVerdict = 'blocked' | 'outside' | null;
/**
 * Whether a file tool may write `path`: protected paths are refused outright, and anything outside
 * the project and the temporary folder needs the researcher. The path is resolved the way the file
 * tools resolve it, so absolute paths, `..` segments, links and letter case cannot slip past.
 */
export async function fileVerdict(
  root: string,
  path: string,
  protectedPaths: string[],
): Promise<FileVerdict> {
  const { full, rel } = await projectLocation(root, expandHome(path));
  if (rel !== null) return underProtected(rel, protectedPaths) ? 'blocked' : null;
  return contains(await temporaryRoot(), full) === null ? 'outside' : null;
}
/** Pi expands `~` and a leading `@` before it touches the disk; check the same path it will. */
export function expandHome(path: string) {
  const plain = path.startsWith('@') ? path.slice(1) : path;
  if (plain === '~') return process.env.HOME || plain;
  if (plain.startsWith('~/')) return join(process.env.HOME || '~', plain.slice(2));
  return plain;
}
/** Throws when `absolutePath` is protected. Used where the file tools actually write. */
export async function assertWritable(
  root: string,
  absolutePath: string,
  protectedPaths: string[],
  refusal: () => string,
) {
  const { rel } = await projectLocation(root, absolutePath);
  if (rel !== null && underProtected(rel, protectedPaths)) throw new Error(refusal());
}
