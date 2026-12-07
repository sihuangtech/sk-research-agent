import { tmpdir } from 'node:os';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import type { ApprovalReason } from '../../shared/partner.js';

// Ordered by precedence. These are heuristics for commands that are hard to undo or leave the
// machine. They cannot recognise every spelling of a command; the command sandbox and the
// write-time check of the file tools are what actually keep protected data intact.
const rules: [ApprovalReason, RegExp][] = [
  ['privilege', /\b(sudo|doas|pkexec)\b|\|\s*(ba|z|k|da)?sh\b|\bsu\s+-?\w/i],
  [
    'opaque',
    /\beval\b|(^|[\s;&|(])(source|\.)\s+<\(|\b(ba|z|k)?sh\s+-c\s+["']?(\$\(|`)/i,
  ],
  [
    'destructive',
    /\b(rm|rmdir|unlink|shred|mkfs\S*|dd)\s|\btruncate\s+-s|\bfind\b[^|;&]*\s-(delete|exec\s+rm)\b|\bgit\s+(reset\s+--hard|clean\s+-\w*f|checkout\s+--\s|restore\s|branch\s+-D|push\b[^|;&]*(--force|-f\b))|\bchmod\s+-R|\bchown\b|\bRemove-Item\b|\b(del|rd)\s+\//i,
  ],
  [
    'network',
    /\b(scp|rsync|sftp|ftp)\s|\bcurl\b[^|;&]*(\s-T\s|--upload-file|\s-F\s|--data|\s-d\s|-X\s*(POST|PUT|PATCH))|\bwget\b[^|;&]*--post|\bgit\s+push\b|\bgh\s+(release|gist|repo\s+create)|\b(Invoke-WebRequest|Invoke-RestMethod)\b[^|;&]*-Method\s+(Post|Put)/i,
  ],
  [
    'environment',
    /\b(pip3?|uv\s+pip|conda|mamba|micromamba|npm|pnpm|yarn|brew|apt(-get)?|dnf|yum|gem|cargo|R\s+-e\s+["']?install\.packages)\s+(install|add|remove|uninstall|update|upgrade|i)\b|install\.packages\(|Pkg\.(add|rm|update)\(|\bInstall-(Package|Module)\b/i,
  ],
];
// Code passed inline to an interpreter (`python -c`, `node -e`, `Rscript -e` …) that deletes
// files. Such code never shows a shell command the rules above would recognise.
const inlineCode = /\b(python[\d.]*|perl|ruby|node|Rscript|R|julia)\s+(-\w+\s+)*-(c|e)\b/;
const inlineDelete =
  /shutil\.rmtree|os\.(remove|unlink|rmdir|removedirs)\b|\.unlink\(|\.rmdir\(|\b(rmSync|unlinkSync|rmdirSync)\b|fs\.(promises\.)?(rm|unlink)\(|\bunlink\s*\(|file\.remove\(|unlink\(\s*["']|rm\(\s*["']/;
// Inline code that writes files; it only matters when the code names a protected path.
const inlineWrite =
  /open\([^)]*,\s*["'](w|a|x|r\+)|\bwrite(File)?(Sync)?\(|\.write_(text|bytes)\(|\.to_(csv|parquet|json|excel|pickle)\(|\bwrite\.(csv|table)\(|\bsaveRDS\(|\bsavefig\(|\bnp\.save/;
const mutating = /(^|[^<])>|\b(mv|cp|tee|touch|rm|chmod|truncate|install)\b|\bsed\s+-i|\b(Set|Add|Out)-Content\b/;
// Absolute and home-relative paths in a command: POSIX, `~/`, and Windows drive paths.
const pathToken = /(?:^|[\s=:'"(])((?:~|\/|[A-Za-z]:[\\/])[^\s'";|&<>()`]*)/g;

/**
 * The same command with shell quoting and escapes removed, so `r\m`, `"rm"` and `'r''m'` read as
 * `rm`. Matching both forms catches the common ways of hiding a command from a pattern.
 */
export function unquoted(command: string) {
  return command.replace(/\$'([^']*)'/g, '$1').replace(/\\(.)/g, '$1').replace(/['"]/g, '');
}
const foldsCase = process.platform === 'darwin' || process.platform === 'win32';
const fold = (text: string) => (foldsCase ? text.toLowerCase() : text);
const inside = (root: string, path: string) => {
  const rel = relative(root, path);
  return !(rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel));
};
/** Absolute paths outside the project and the temporary folder that the command names. */
export function outsidePaths(command: string, root: string) {
  const home = process.env.HOME || process.env.USERPROFILE || '~';
  const found: string[] = [];
  for (const match of unquoted(command).matchAll(pathToken)) {
    const raw = match[1];
    const path = raw === '~' || raw.startsWith('~/') ? resolve(home, raw.slice(2)) : raw;
    if (path === '/dev/null' || path.startsWith('/dev/') || !isAbsolute(path)) continue;
    if (inside(root, path) || inside(tmpdir(), path) || path.startsWith('/tmp/')) continue;
    found.push(raw);
  }
  return found;
}
export interface CommandContext {
  /** The project folder, to recognise absolute spellings of protected paths. */
  root?: string;
  /** True when the command runs in the sandbox, which already stops writes outside the project. */
  confined?: boolean;
}
/** Why a shell command needs the researcher, or `null` when it may run. */
export function classifyCommand(
  command: string,
  protectedPaths: string[],
  context: CommandContext = {},
): ApprovalReason | null {
  const variants = [command, unquoted(command)];
  const test = (pattern: RegExp) => variants.some((text) => pattern.test(text));
  const text = fold(variants.join('\n'));
  const names = protectedPaths.flatMap((p) => {
    const plain = p.replace(/^\.\//, '');
    return context.root ? [plain, resolve(context.root, plain)] : [plain];
  });
  const touchesProtected = names.some((name) => text.includes(fold(name)));
  if (test(rules[0][1])) return 'privilege';
  const inlineChange = test(inlineCode) && (test(inlineDelete) || test(inlineWrite));
  if (touchesProtected && (test(mutating) || inlineChange))
    return 'protected';
  if (test(rules[1][1])) return 'opaque';
  if (test(rules[2][1]) || (test(inlineCode) && test(inlineDelete))) return 'destructive';
  const reason = rules.slice(3).find(([, pattern]) => test(pattern))?.[0];
  if (reason) return reason;
  if (!context.confined && context.root && test(mutating) && outsidePaths(command, context.root).length)
    return 'outside';
  return null;
}
