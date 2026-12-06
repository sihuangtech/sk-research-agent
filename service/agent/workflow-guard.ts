import { lstat, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { insidePath } from '../research/workspace.js';

const fsTools = new Set(['read', 'write', 'edit', 'find', 'ls', 'grep', 'read_pdf']);
// 对 CLI 轮次的“显式文件路径”做额外校验，不依赖模型遵守提示词。
// 禁止符号链接和 Pi 的 @/~ 路径简写，避免工具二次展开后脱离已核验的研究项目目录。
// 它不构成 OS 沙箱，实验的每条 shell 命令另走人工审批。
export async function workflowFileAllowed(
  root: string,
  tool: string,
  args: unknown,
  protectedPaths: string[],
) {
  if (!fsTools.has(tool)) return true;
  const raw = (args as { path?: unknown } | null)?.path;
  if ((await realpath(root)) !== resolve(root)) return false;
  if (raw === undefined) return ['ls', 'find', 'grep'].includes(tool);
  if (
    typeof raw !== 'string' ||
    /^[@~\/\\]/u.test(raw) ||
    /:/u.test(raw) ||
    raw.split(/[\\/]/).includes('..') ||
    /[\u0000-\u001F\u007f\u0085\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f\u2060\u3000\ufeff]/u.test(
      raw,
    )
  )
    return false;
  const project = await realpath(root);
  const rel = relative(project, resolve(project, raw));
  if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) return false;
  if (
    ['write', 'edit'].includes(tool) &&
    protectedPaths.some((p) =>
      insidePath(rel.normalize('NFC').toLowerCase(), p.normalize('NFC').toLowerCase()),
    )
  )
    return false;
  let cursor = project;
  for (const part of rel.split(sep).filter(Boolean)) {
    cursor = join(cursor, part);
    try {
      if ((await lstat(cursor)).isSymbolicLink()) return false;
    } catch (e) {
      // Pi 的读取工具会尝试文件名别名。文件实际不存在时不让其改读另一个路径。
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return tool === 'write';
      throw e;
    }
  }
  return true;
}
