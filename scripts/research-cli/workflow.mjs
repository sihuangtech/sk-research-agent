import { setTimeout as wait } from 'node:timers/promises';
import stages from '../../shared/research-workflow.json' with { type: 'json' };
import { stageTitle, t } from './messages.mjs';
import { ask, interactive, safeText } from './terminal.mjs';

export const stagesList = () =>
  Object.entries(stages)
    .map(([id]) => `${id.padEnd(12)} ${stageTitle(id)}`)
    .join('\n');

export async function stopSession(call, id) {
  const { conversation } = await call(`/sessions/${id}`);
  if (conversation.status === 'running') await call(`/sessions/${id}/abort`, 'POST');
  const jobs = await call(`/projects/${conversation.projectId}/jobs`);
  for (const j of jobs.filter((j) => j.sessionId === id && j.status === 'running'))
    await call(`/jobs/${uuid(j.id, 'job')}/cancel`, 'POST');
}
export function getStage(key) {
  if (!Object.hasOwn(stages, key)) throw new Error(t('unknownStage'));
  return stages[key];
}
export function uuid(value, label) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value || ''))
    throw new Error(t('uuidRequired', { label }));
  return value;
}
export async function watch(call, id, tty = interactive(), signal) {
  let stop = false;
  const interrupt = () => {
    stop = true;
  };
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  const seen = new Set();
  let activity = '';
  try {
    for (;;) {
      signal?.throwIfAborted();
      if (stop) throw new Error(t('interrupted'));
      const s = await call(`/sessions/${id}`);
      signal?.throwIfAborted();
      const note = [s.conversation.status, ...s.activeTools].join(' — ');
      if (note !== activity) {
        console.error(safeText(note));
        activity = note;
      }
      for (const a of s.approvals || []) {
        if (seen.has(a.id)) continue;
        if (!tty) throw new Error(t('approvalNeeded'));
        console.error(
          safeText(
            t('approvalDetails', {
              reason: a.reason,
              tool: a.tool,
              action: JSON.stringify(a.action),
            }),
          ),
        );
        const confirmed = (await ask(t('approvalPrompt', { id: a.id }), false, signal)) === a.id;
        await call(`/approvals/${uuid(a.id, 'approval')}`, 'POST', { approved: confirmed });
        seen.add(a.id);
        if (!confirmed) throw new Error(t('approvalDenied'));
      }
      if (s.conversation.status !== 'running') {
        if (s.conversation.status !== 'idle')
          throw new Error(safeText(s.conversation.errorCode || s.conversation.status));
        // 背景实验及后续分析可能在主轮次之后结束；保持此进程活着，否则临时宿主会在退出时停止作业。
        const jobs = await call(`/projects/${s.conversation.projectId}/jobs`);
        if (!jobs.some((j) => j.sessionId === id && j.status === 'running')) {
          const fresh = await call(`/sessions/${id}`);
          if (fresh.conversation.status === 'idle') return fresh;
        }
      }
      await wait(450, undefined, { signal });
    }
  } catch (error) {
    await stopSession(call, id).catch(() => {});
    throw error;
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
  }
}

export async function runStage(call, session, key, task, tty = interactive(), signal) {
  getStage(key);
  if (!task?.trim()) throw new Error(t('taskRequired'));
  const snap = await call(`/sessions/${session}`);
  const overview = await call('/overview');
  const provider = overview.providers.find((p) => p.id === snap.conversation.providerId);
  const project = overview.projects.find((p) => p.id === snap.conversation.projectId);
  if (!provider || !project) throw new Error(t('sessionScopeMissing'));
  if (!tty && (key === 'experiment' || ['subscription', 'coding-plan'].includes(provider.billing)))
    throw new Error(t('attendedOnly'));
  console.error(
    safeText(
      t('runSummary', {
        path: project.path,
        name: provider.name,
        model: provider.model,
        billing: provider.billing || 'api',
        stage: stageTitle(key),
      }),
    ),
  );
  if (tty && (await ask(t('confirmRun'), false, signal)) !== 'run')
    throw new Error(t('runCancelled'));
  signal?.throwIfAborted();
  await call(`/sessions/${session}/workflow`, 'POST', { stage: key, task, interactive: tty });
  const result = await watch(call, session, tty, signal);
  const lastUser = result.messages.findLastIndex((m) => m.role === 'user');
  const last = result.messages
    .slice(lastUser + 1)
    .findLast((m) => m.role === 'assistant' && !m.hasToolCalls && !m.isError);
  if (last) console.log(safeText(last.text));
  else throw new Error(t('noAnswer'));
}
