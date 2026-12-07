import { randomUUID } from 'node:crypto';
import type { BeforeToolCallContext, BeforeToolCallResult } from '@earendil-works/pi-agent-core';
import type { Locale } from '../../shared/locale.js';
import type { Approval, ApprovalReason } from '../../shared/partner.js';
import type { Changed } from '../changes.js';
import { message } from '../errors.js';
import { insidePath } from '../research/workspace.js';
import { workflowFileAllowed } from './workflow-guard.js';
import { fileVerdict } from './protected-files.js';
import { type CommandContext, classifyCommand } from './command-rules.js';

const shellTools = new Set(['bash', 'powershell', 'research_job']);
const fileTools = new Set(['write', 'edit']);
/** Why an action needs the researcher, or `blocked` for edits inside protected paths. */
export function classify(
  tool: string,
  args: unknown,
  protectedPaths: string[] = [],
  context: CommandContext = {},
) {
  const input = (args || {}) as { path?: unknown; command?: unknown };
  if (fileTools.has(tool) && typeof input.path === 'string')
    return protectedPaths.some((p) => insidePath(input.path as string, p)) ? 'blocked' : null;
  if (!shellTools.has(tool) || typeof input.command !== 'string') return null;
  return classifyCommand(input.command, protectedPaths, context);
}

/** Pending approvals. Each waits until the researcher decides, the turn stops, or the app exits. */
export class Approvals {
  private pending = new Map<string, { approval: Approval; decide: (ok: boolean) => void }>();
  constructor(private changed: Changed) {}
  private notify(approval: Approval, added: boolean) {
    const { sessionId, projectId, action: subject } = approval;
    const alerts = added
      ? [{ kind: 'approvalNeeded' as const, projectId, sessionId, subject }]
      : [];
    this.changed({ sessions: [sessionId], alerts });
  }
  request(approval: Omit<Approval, 'id' | 'createdAt'>, signal?: AbortSignal) {
    const entry = { ...approval, id: randomUUID(), createdAt: Date.now() };
    return new Promise<boolean>((resolve) => {
      const finish = (ok: boolean) => {
        if (!this.pending.delete(entry.id)) return;
        signal?.removeEventListener('abort', abort);
        this.notify(entry, false);
        resolve(ok);
      };
      const abort = () => finish(false);
      this.pending.set(entry.id, { approval: entry, decide: finish });
      signal?.addEventListener('abort', abort, { once: true });
      this.notify(entry, true);
      if (signal?.aborted) abort();
    });
  }
  decide(id: string, approved: boolean) {
    const entry = this.pending.get(id);
    entry?.decide(approved);
    return Boolean(entry);
  }
  list(sessionId: string) {
    return [...this.pending.values()]
      .map(({ approval }) => approval)
      .filter((approval) => approval.sessionId === sessionId);
  }
  denyAll() {
    for (const { decide } of [...this.pending.values()]) decide(false);
  }
}

export interface GuardOptions {
  workflowRoot?: string;
  approvals: Approvals;
  sessionId: string;
  projectId: string;
  protectedPaths: string[];
  /** No one is watching (scheduled runs); risky actions are refused instead of waiting. */
  unattended: boolean;
  locale: Locale;
  /** Runs after an action is allowed, before it executes. */
  allowed?: (toolCallId: string, tool: string) => Promise<void>;
  /** The project folder. File paths are resolved against it the way the file tools resolve them. */
  projectRoot?: string;
  /** True when this turn's commands run in the sandbox. */
  confined?: boolean;
  /** Lets an approved command run outside the sandbox once. */
  release?: (command: string) => void;
}
/** Protected or outside the project, judged on where the path really lands. */
async function fileCheck(root: string, path: string, protectedPaths: string[]) {
  try {
    return await fileVerdict(root, path, protectedPaths);
  } catch {
    // A path that cannot be resolved is shown to the researcher rather than written blindly.
    return 'outside' as const;
  }
}
export function createGuard(options: GuardOptions) {
  return async (
    context: BeforeToolCallContext,
    signal?: AbortSignal,
  ): Promise<BeforeToolCallResult | undefined> => {
    const tool = context.toolCall.name;
    const input = (context.args || {}) as { command?: unknown; path?: unknown };
    let verdict: ApprovalReason | 'blocked' | null =
      classify(tool, context.args, options.protectedPaths, {
        root: options.projectRoot,
        confined: options.confined,
      }) ||
      (options.workflowRoot && shellTools.has(tool) ? 'workflowCommand' : null);
    if (fileTools.has(tool) && options.projectRoot && typeof input.path === 'string' && !verdict)
      verdict = await fileCheck(options.projectRoot, input.path, options.protectedPaths);
    const deny = (code: 'guardProtected' | 'guardDenied' | 'guardUnattended') => ({
      block: true,
      reason: message(code, options.locale),
    });
    if (verdict === 'blocked') return deny('guardProtected');
    if (
      options.workflowRoot &&
      !(await workflowFileAllowed(options.workflowRoot, tool, context.args, options.protectedPaths))
    )
      return deny('guardDenied');
    if (verdict) {
      if (options.unattended) return deny('guardUnattended');
      const command = typeof input.command === 'string' ? input.command : undefined;
      // Approving a risky command lets it leave the sandbox: installing software or writing outside
      // the project is usually the very reason it needed approval. Routine experiment steps of the
      // CLI workflow stay confined.
      const unconfined = Boolean(options.confined && command && verdict !== 'workflowCommand');
      const approved = await options.approvals.request(
        {
          sessionId: options.sessionId,
          projectId: options.projectId,
          tool,
          action: String(command ?? input.path ?? ''),
          reason: verdict,
          ...(unconfined ? { unconfined } : {}),
        },
        signal,
      );
      if (!approved) return deny('guardDenied');
      if (unconfined && command) options.release?.(command);
    }
    await options.allowed?.(context.toolCall.id, tool);
    return undefined;
  };
}
/** Runs the guard before Pi's own hooks; Pi's hooks still run for actions the guard allows. */
export function installGuard(
  agent: {
    beforeToolCall?: (
      c: BeforeToolCallContext,
      s?: AbortSignal,
    ) => Promise<BeforeToolCallResult | undefined>;
  },
  guard: ReturnType<typeof createGuard>,
) {
  const original = agent.beforeToolCall;
  agent.beforeToolCall = async (context, signal) =>
    (await guard(context, signal)) ?? original?.(context, signal);
}
