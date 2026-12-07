import { realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { t } from './messages.mjs';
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
  const lines = [t('auditTitle'), '', t('auditNotice'), ''];
  for (const e of records) {
    lines.push(
      t('auditRecord', {
        kind: e.kind,
        status: e.status,
        title: e.title,
        author: e.author,
        id: e.id,
      }),
    );
    for (const s of e.sources)
      lines.push(
        `  - ${s.path || s.url}${s.page ? ' — p.' + s.page : ''} — ${s.verification} — ${s.state}`,
      );
  }
  if (!records.length) lines.push(t('auditNoEvidence'));
  lines.push('', t('auditTrace'), '');
  if (!events.length) lines.push(t('auditNoEvents'));
  for (const ev of events) {
    lines.push(
      `- ${ev.tool} — ${ev.phase}${ev.exitCode != null ? ' — exit=' + ev.exitCode : ''} — ${ev.id}`,
    );
    for (const f of ev.files || [])
      lines.push(`  - ${f.path || f.url} — ${f.sha256 || t('auditNoHash')}`);
  }
  return safeText(lines.join('\n'));
}

export function manuscript(snapshot) {
  if (snapshot.conversation.status === 'running') throw new Error(t('stageRunning'));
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
  if (!last?.text.trim()) throw new Error(t('noManuscript'));
  return safeText(
    `${t('exportHeader', {
      kind: t(last.stage === 'draft' ? 'exportDraft' : 'exportFinal'),
      session: snapshot.conversation.id,
    })}\n\n${last.text.trim()}`,
  );
}

export async function saveManuscript(project, path, text) {
  if (
    !path ||
    isAbsolute(path) ||
    path.split(/[\\/]/).some((n) => ['..', '.', ''].includes(n)) ||
    extname(path).toLowerCase() !== '.md'
  )
    throw new Error(t('outputMustBeMarkdown'));
  const root = await realpath(project.path);
  if (root !== resolve(project.path)) throw new Error(t('projectMoved'));
  const parent = await realpath(dirname(resolve(root, path)));
  const rel = relative(root, parent);
  if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel))
    throw new Error(t('outputOutsideProject'));
  const output = join(parent, basename(path));
  const fold = (p) => p.normalize('NFC').toLowerCase();
  const target = fold(relative(root, output).split(sep).join('/'));
  if (
    (project.protectedPaths || []).map(fold).some((p) => target === p || target.startsWith(p + '/'))
  )
    throw new Error(t('outputProtected'));
  // wx 防止覆盖已有稿件和跟随最终文件的符号链接；上级目录必须预先存在于项目中。
  await writeFile(output, text + '\n', { flag: 'wx', mode: 0o600 });
  return output;
}
