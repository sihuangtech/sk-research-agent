/**
 * What a link in an answer or a research record should do. Answers can quote literature and web
 * pages, so a link is never followed inside the app window: web pages open in the system browser,
 * project files open in the reader (PDFs at the linked page), and anything else does nothing.
 */
export type LinkTarget =
  | { kind: 'web'; url: string }
  | { kind: 'file'; path: string; page?: number }
  | { kind: 'none' };

const none: LinkTarget = { kind: 'none' };
const file = (path: string, page?: number): LinkTarget =>
  page ? { kind: 'file', path, page } : { kind: 'file', path };
const pageOf = (fragment: string) => {
  const match = /(?:^|[&#])page=(\d{1,6})\b/.exec(fragment);
  return match ? Number(match[1]) : undefined;
};
const decode = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
/** A project-relative POSIX path, or null when `path` leaves the project. */
function projectRelative(path: string, projectPath?: string) {
  const posix = path.replace(/\\/g, '/');
  let relative = posix;
  if (/^(\/|[A-Za-z]:\/)/.test(posix)) {
    const root = projectPath?.replace(/\\/g, '/').replace(/\/+$/, '');
    if (!root || !(posix === root || posix.startsWith(`${root}/`))) return null;
    relative = posix.slice(root.length + 1);
  }
  const parts: string[] = [];
  for (const part of relative.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.length ? parts.join('/') : null;
}

export function linkTarget(href: string | undefined, projectPath?: string): LinkTarget {
  const text = (href || '').trim();
  if (!text || text.startsWith('#')) return none;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(text)?.[1]?.toLowerCase();
  if (scheme && !/^[a-z]$/i.test(scheme)) {
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      return none;
    }
    if ((scheme === 'http' || scheme === 'https') && !url.username && !url.password)
      return { kind: 'web', url: url.href };
    if (scheme !== 'file') return none;
    const path = projectRelative(decode(url.pathname), projectPath);
    return path ? file(path, pageOf(url.hash)) : none;
  }
  // A plain path, optionally with `#page=N`; a drive letter (`C:`) is a path, not a scheme.
  const [rawPath, fragment = ''] = text.split(/#(.*)/s);
  const path = projectRelative(decode(rawPath.split('?')[0]), projectPath);
  return path ? file(path, pageOf(`#${fragment}`)) : none;
}
