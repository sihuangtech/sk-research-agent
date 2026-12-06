import { lstat, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep, win32 } from 'node:path';
import type { Project } from '../../shared/contracts.js';
import type { Approvals } from '../agent/guard.js';
import { DomainError } from '../errors.js';
import type { Store } from '../store.js';

export type RevealAdapter = (absolutePath: string) => Promise<void>;
const preferenceId = 'desktop-computer-use';

/** 给审批卡和原生文件管理器的是同一个文件，不是模型传来的任意命令或 URL。 */
async function existingItem(projectRoot: string, requested: string) {
  const invalid = () => new DomainError('protectedPathInvalid');
  // 拒绝绝对路径、UNC、URI、Windows 流、穿越以及能伪装审批文本的控制字符。
  if (
    !requested ||
    requested.length > 1000 ||
    win32.isAbsolute(requested) ||
    /[:\p{Cc}\p{Cf}]/u.test(requested)
  )
    throw invalid();
  const parts = requested.split(/[/\\]/);
  if (parts.some((part) => !part || part === '..')) throw invalid();
  try {
    const root = await realpath(projectRoot);
    // 项目登记时已保存规范路径；若根目录本身后来被换成链接，不能把链接目标当成“新项目根”。
    if (relative(projectRoot, root) !== '') throw invalid();
    const candidate = resolve(root, ...parts);
    const rel = relative(root, candidate);
    if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) throw invalid();
    // 不接受符号链接、跨目录跳转或设备/FIFO。审批结束后会重新做同样的检查。
    const canonical = await realpath(candidate);
    if (relative(candidate, canonical) !== '') throw invalid();
    const stat = await lstat(canonical, { bigint: true });
    if (!stat.isFile() && !stat.isDirectory()) throw invalid();
    return { canonical, rel, identity: [stat.dev, stat.ino, stat.birthtimeNs].join('/') };
  } catch {
    throw invalid();
  }
}

export class DesktopReveal {
  private revision = 0;
  private pending = new AbortController();
  constructor(
    private store: Store,
    private adapter?: RevealAdapter,
  ) {}
  async state() {
    const available = Boolean(this.adapter);
    const setting = (await this.store.list('desktopPreferences')).find(
      (p) => p.id === preferenceId,
    );
    return { available, enabled: available && setting?.enabled === true };
  }
  async set(enabled: boolean) {
    if (!this.adapter) throw new DomainError('desktopRevealUnavailable', 403);
    // 开关不是永久授权；撤销后即使再开启，旧审批也不能偷偷复用。
    this.revision++;
    this.pending.abort();
    this.pending = new AbortController();
    await this.store.put('desktopPreferences', { id: preferenceId, enabled });
    return this.state();
  }
  async request(
    project: Project,
    sessionId: string,
    path: string,
    approvals: Approvals,
    signal?: AbortSignal,
  ) {
    const revision = this.revision;
    const permission = this.pending.signal;
    const stopped = signal ? AbortSignal.any([signal, permission]) : permission;
    const allowed = async () => {
      if (
        !this.adapter ||
        !(await this.state()).enabled ||
        stopped.aborted ||
        this.revision !== revision
      )
        throw new DomainError('desktopRevealUnavailable', 403);
    };
    await allowed();
    const before = await existingItem(project.path, path);
    const decision = await approvals.request(
      {
        projectId: project.id,
        sessionId,
        tool: 'reveal_project_item',
        action: before.rel,
        reason: 'desktopReveal',
      },
      stopped,
    );
    if (!decision) throw new DomainError('guardDenied', 403);
    await allowed();
    const after = await existingItem(project.path, path);
    if (before.canonical !== after.canonical || after.identity !== before.identity)
      throw new DomainError('protectedPathInvalid');
    // 最后一次文件校验与投递之间不再等数据库或 UI；校验时取消的操作仍然立即拒绝。
    if (stopped.aborted || this.revision !== revision)
      throw new DomainError('desktopRevealUnavailable', 403);
    try {
      await this.adapter!(after.canonical);
    } catch {
      // 只报告请求是否已交付，不假装已看见 Finder/Explorer，更不会改为执行该文件。
      throw new DomainError('desktopRevealUnavailable');
    }
    return { requested: true, path: after.rel };
  }
}
