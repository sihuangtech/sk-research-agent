import stages from '../../shared/research-workflow.json' with { type: 'json' };
import { audit, auditMarkdown } from './evidence.mjs';
import { runStage } from './workflow.mjs';
const order = Object.keys(stages);

export function stageRange(from = 'direction', through = 'final') {
  const a = order.indexOf(from);
  const b = order.indexOf(through);
  if (a < 0 || b < a) throw new Error('无效的 --from / --through 阶段区间。');
  return order.slice(a, b + 1);
}

export function completedStages(snapshot) {
  const finished = new Set();
  let stage;
  let good = false;
  for (const m of snapshot.messages) {
    if (m.role === 'user' || m.role === 'event') {
      if (stage && good) finished.add(stage);
      stage = /^\[Second Moon workflow: (\w+)\] /.exec(m.text)?.[1];
      // 重新做上游会使其后的结果过时，不能因为旧对话中有终稿就跳过重新核证。
      if (order.includes(stage))
        for (const downstream of order.slice(order.indexOf(stage))) finished.delete(downstream);
      good = false;
    } else if (m.role === 'assistant')
      good = Boolean(m.text?.trim() && !m.hasToolCalls && !m.isError);
  }
  if (stage && good && snapshot.conversation.status === 'idle') finished.add(stage);
  return finished;
}

export async function pipeline(call, id, v) {
  const range = stageRange(v.from, v.through);
  const snapshot = await call(`/sessions/${id}`);
  const done = completedStages(snapshot);
  if (v.resume && snapshot.messages.length && done.size === 0 && !v.from)
    throw new Error(
      '没有从当前会话历史识别到已完成的阶段。请核对 status 后明确 --from，避免重复调用。',
    );
  if (!v.resume && !v.from && done.size)
    throw new Error('此对话已有完成的阶段；请用 --resume 继续或明确 --from 重做。');
  if (!v.task?.trim()) throw new Error('请用 --task 明确研究主题、允许的实验和资源边界。');
  for (const stage of range) {
    if (v.resume && done.has(stage)) continue;
    if (stage === 'final') await checkFinal(call, id);
    await runStage(call, id, stage, v.task);
  }
}

export async function checkFinal(call, id) {
  const evidence = await audit(call, await call(`/sessions/${id}`));
  console.error(auditMarkdown(evidence));
  // 哈希一致只证明文件未变；这里设置的是最低证据门槛，而非对文献或科学结论的背书。
  const resolved = evidence.records.some((e) =>
    e.sources.some((s) => s.role === 'source' && s.state === 'unchanged'),
  );
  if (!resolved)
    throw new Error(
      '终稿阶段已暂停：没有可回查且未变化的本地来源。请用 evidence 登记材料；仍可导出已有草稿。',
    );
}
