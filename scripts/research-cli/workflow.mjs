import { setTimeout as wait } from 'node:timers/promises';
import { ask, interactive, safeText } from './terminal.mjs';
import stages from '../../shared/research-workflow.json' with { type: 'json' };

export const stagesList = () =>
  Object.entries(stages)
    .map(([id, s]) => `${id.padEnd(12)} ${s.title}`)
    .join('\n');

export async function stopSession(call, id) {
  const { conversation } = await call(`/sessions/${id}`);
  if (conversation.status === 'running') await call(`/sessions/${id}/abort`, 'POST');
  const jobs = await call(`/projects/${conversation.projectId}/jobs`);
  for (const j of jobs.filter((j) => j.sessionId === id && j.status === 'running'))
    await call(`/jobs/${uuid(j.id, 'job')}/cancel`, 'POST');
}
export function getStage(key) {
  if (!Object.hasOwn(stages, key)) throw new Error('未知阶段。使用 stages 列出可用阶段。');
  return stages[key];
}
export function uuid(value, label) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value || ''))
    throw new Error(`需要完整的 ${label} UUID。`);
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
      if (stop) throw new Error('已中断本轮研究。');
      const s = await call(`/sessions/${id}`);
      signal?.throwIfAborted();
      const note = [s.conversation.status, ...s.activeTools].join(' — ');
      if (note !== activity) {
        console.error(safeText(note));
        activity = note;
      }
      for (const a of s.approvals || []) {
        if (seen.has(a.id)) continue;
        if (!tty) throw new Error('需要人工审批；不在无人值守状态下放行。');
        console.error(
          safeText(
            `审批类型：${a.reason}；工具：${a.tool}\n原始动作：\n${JSON.stringify(a.action)}`,
          ),
        );
        const confirmed =
          (await ask(
            `输入完整审批编号 ${a.id} 放行，仅按回车或其他输入将拒绝：`,
            false,
            signal,
          )) === a.id;
        await call(`/approvals/${uuid(a.id, 'approval')}`, 'POST', { approved: confirmed });
        seen.add(a.id);
        if (!confirmed) throw new Error('已拒绝实验操作，流程暂停；未自动继续撰稿。');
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
  const stage = getStage(key);
  if (!task?.trim()) throw new Error('执行时请用 --task 明确本阶段的研究目标或实验边界。');
  const snap = await call(`/sessions/${session}`);
  const overview = await call('/overview');
  const provider = overview.providers.find((p) => p.id === snap.conversation.providerId);
  const project = overview.projects.find((p) => p.id === snap.conversation.projectId);
  if (!provider || !project) throw new Error('找不到会话对应的项目或连接。');
  if (!tty && (key === 'experiment' || ['subscription', 'coding-plan'].includes(provider.billing)))
    throw new Error('实验与订阅/套餐必须在交互式终端确认；不得作为无人值守任务。');
  console.error(
    safeText(
      `项目：${project.path}\n连接：${provider.name} — ${provider.model} — ${provider.billing || 'api'}\n阶段：${stage.title}`,
    ),
  );
  if (tty && (await ask('发送到上述连接并消耗其额度？输入 run 确认：', false, signal)) !== 'run')
    throw new Error('已取消，未发送模型请求。');
  signal?.throwIfAborted();
  await call(`/sessions/${session}/workflow`, 'POST', { stage: key, task, interactive: tty });
  const result = await watch(call, session, tty, signal);
  const lastUser = result.messages.findLastIndex((m) => m.role === 'user');
  const last = result.messages
    .slice(lastUser + 1)
    .findLast((m) => m.role === 'assistant' && !m.hasToolCalls && !m.isError);
  if (last) console.log(safeText(last.text));
  else throw new Error('本轮未返回可展示的助手正文，流程暂停。');
}
