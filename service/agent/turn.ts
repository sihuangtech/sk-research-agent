import type { AgentMessage } from '@earendil-works/pi-agent-core';
import type { AgentSession } from '@earendil-works/pi-coding-agent';
import type { Conversation, Project } from '../../shared/contracts.js';
import type { Locale } from '../../shared/locale.js';
import type { Changed } from '../changes.js';
import type { DesktopReveal } from '../desktop/reveal.js';
import type { Jobs } from '../jobs.js';
import type { SecretStore } from '../providers.js';
import { ExecutionAudit } from '../research/audit.js';
import type { SandboxPreference } from '../sandbox/index.js';
import type { Store } from '../store.js';
import { type Approvals, createGuard, installGuard } from './guard.js';
import { createResearchSession, type TurnOptions } from './runtime.js';

export interface LiveSession {
  session?: AgentSession;
  partial?: AgentMessage;
  activeTools: Set<string>;
  queued: string[];
  done?: Promise<void>;
  ready: Promise<void>;
  aborting: boolean;
  audit?: ExecutionAudit;
}
export interface TurnServices {
  store: Store;
  jobs: Jobs;
  secrets: SecretStore;
  dataDir: string;
  changed: Changed;
  approvals: Approvals;
  desktopReveal: DesktopReveal;
  sandboxes: SandboxPreference;
}

/** Opens the Pi session for one turn: its tools, sandbox, guard, audit and live state updates. */
export async function openTurn(
  services: TurnServices,
  record: Conversation,
  project: Project,
  locale: Locale,
  visible: string,
  options: TurnOptions,
  state: LiveSession,
) {
  const { store, changed, approvals } = services;
  const { id } = record;
  const projectId = project.id;
  const profile = options.profile || 'full';
  // Review and report turns run no commands; only turns with the full tool set need the sandbox.
  const sandbox = profile === 'full' ? await services.sandboxes.forTurn(project) : undefined;
  const session = await createResearchSession(
    store,
    services.jobs,
    services.secrets,
    services.dataDir,
    record,
    id,
    locale,
    visible,
    changed,
    {
      profile,
      workflow: options.workflow,
      reportKind: options.reportKind,
      reveal: options.unattended ? undefined : services.desktopReveal,
      approvals,
      sandbox,
    },
  );
  state.session = session;
  const audit = new ExecutionAudit(store, projectId, id, project.path, () =>
    changed({ research: [projectId] }),
  );
  state.audit = audit;
  installGuard(
    session.agent,
    createGuard({
      workflowRoot: options.workflow ? project.path : undefined,
      approvals,
      sessionId: id,
      projectId,
      protectedPaths: project.protectedPaths || [],
      unattended: Boolean(options.unattended),
      locale,
      allowed: (callId, tool) => audit.prepare(callId, tool),
      projectRoot: project.path,
      confined: Boolean(sandbox),
      release: (command) => sandbox?.release(command),
    }),
  );
  await store.put('sessions', {
    ...(await store.get('sessions', id)),
    sessionFile: session.sessionFile!,
  });
  session.subscribe((event) => {
    state.audit?.observe(event);
    if (event.type === 'message_update') state.partial = event.message;
    if (event.type === 'message_end') {
      state.partial = undefined;
      if (event.message.role === 'user') state.queued.shift();
    }
    if (event.type === 'tool_execution_start') state.activeTools.add(event.toolName);
    if (event.type === 'tool_execution_end') state.activeTools.delete(event.toolName);
    // Streaming updates touch only this session; finished tools may also have changed files.
    const files = event.type === 'tool_execution_end' ? [projectId] : [];
    changed({ sessions: [id], files });
  });
  return session;
}
