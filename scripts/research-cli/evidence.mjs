import { realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { safeText } from './terminal.mjs';

export async function audit(call, snapshot) {
  const { projectId, id } = snapshot.conversation;
  const data = await call(`/projects/${projectId}/research/export`);
  // 只纳入此轮研究和没有绑定对话的共享项目记录；避免把其他对话的实验冒认为本论文结果。
  const entries = data.entries.filter((e) => e.sessionId === id || e.sessionId === null);
  const events = data.executions.filter((x) => x.sessionId === id);
  const records = [];
  for (const e of entries) {
    const sources = e.sources.length ? await call(`/research/${e.id}/sources`) : [];
    records.push({ ...e, sources });
  }
  return { records, events };
}

export function auditMarkdown({ records, events }) {
  const lines = [
    '## 证据与执行记录',
    '',
    '文件未变化只说明当前哈希与登记时相同；URL 仅为引用，未验证其内容。执行成功也不等于结论成立。',
    '',
  ];
  for (const e of records) {
    lines.push(`- [${e.kind}/${e.status}] ${e.title}（${e.author}，${e.id}）`);
    for (const s of e.sources)
      lines.push(
        `  - ${s.path || s.url}${s.page ? ' — p.' + s.page : ''} — ${s.verification} — ${s.state}`,
      );
  }
  if (!records.length) lines.push('- 暂无登记证据。');
  lines.push('', '### 本对话执行轨迹', '');
  if (!events.length) lines.push('- 暂无执行事件。');
  for (const ev of events) {
    lines.push(
      `- ${ev.tool} — ${ev.phase}${ev.exitCode != null ? ' — exit=' + ev.exitCode : ''} — ${ev.id}`,
    );
    for (const f of ev.files || [])
      lines.push(`  - ${f.path || f.url} — ${f.sha256 || '无已登记哈希'}`);
  }
  return safeText(lines.join('\n'));
}

export function manuscript(snapshot) {
  if (snapshot.conversation.status === 'running') throw new Error('当前阶段仍在运行。');
  const chunks = [];
  let active;
  for (const m of snapshot.messages) {
    if (m.role === 'user' || m.role === 'event') {
      const stage = /^\[Second Moon workflow: (draft|final)\] /.exec(m.text)?.[1];
      active = stage ? { stage, text: '' } : undefined;
      if (active) chunks.push(active);
    } else if (active && m.role === 'assistant') {
      active.text = m.isError || m.hasToolCalls ? '' : m.text || '';
    }
  }
  // 不把随意一条助手消息（例如选题建议）冒充论文。只有明确的撰稿轮次产生的正文可导出。
  const last = chunks.at(-1);
  if (!last?.text.trim()) throw new Error('未发现可导出的论文正文。请先完成 draft 或 final 阶段。');
  return safeText(
    `> 第二月亮导出：${last.stage === 'draft' ? '草稿' : '终稿候选，仍需作者审阅'} — 研究会话 ${snapshot.conversation.id}\n\n${last.text.trim()}`,
  );
}

export async function saveManuscript(project, path, text) {
  if (
    !path ||
    isAbsolute(path) ||
    path.split(/[\\/]/).some((n) => ['..', '.', ''].includes(n)) ||
    extname(path).toLowerCase() !== '.md'
  )
    throw new Error('输出必须是项目内的相对 .md 文件名。');
  const root = await realpath(project.path);
  if (root !== resolve(project.path)) throw new Error('项目目录的位置已改变。');
  const parent = await realpath(dirname(resolve(root, path)));
  const rel = relative(root, parent);
  if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel))
    throw new Error('输出越出项目目录。');
  const output = join(parent, basename(path));
  const fold = (p) => p.normalize('NFC').toLowerCase();
  const target = fold(relative(root, output).split(sep).join('/'));
  if (
    (project.protectedPaths || []).map(fold).some((p) => target === p || target.startsWith(p + '/'))
  )
    throw new Error('目标位于项目的受保护路径。');
  // wx 防止覆盖已有稿件和跟随最终文件的符号链接；上级目录必须预先存在于项目中。
  await writeFile(output, text + '\n', { flag: 'wx', mode: 0o600 });
  return output;
}
