#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { realpath } from 'node:fs/promises';
import { client } from './research-cli/client.mjs';
import { audit, auditMarkdown, manuscript, saveManuscript } from './research-cli/evidence.mjs';
import { connect, login } from './research-cli/providers.mjs';
import { interactive, safeText } from './research-cli/terminal.mjs';
import { interactiveResearch } from './research-cli/interactive.mjs';
import { pipeline, stageRange, checkFinal } from './research-cli/pipeline.mjs';
import { getStage, runStage, stagesList, stopSession, uuid } from './research-cli/workflow.mjs';

const help = `第二月亮 — 本地科研 CLI
  secondmoon                                打开交互研究终端（需要 TTY）
  secondmoon stages                         查看选题到论文的六个阶段（离线）
  secondmoon catalog | providers            查看接入预设或本资料库已保存的连接
  secondmoon connect --preset ID [--name 名称] [--model 模型ID]
  secondmoon login --provider UUID          重新进行交互式账号授权
  secondmoon models --provider UUID         获取连接可用模型
  secondmoon model --provider UUID --model 模型ID
  secondmoon start --project 目录 --provider UUID
  secondmoon sessions [--project 目录]       找回研究对话及其 UUID
  secondmoon stage 阶段                     预览阶段说明，不发送请求
  secondmoon stage 阶段 --session UUID --task "研究目标与边界" --run
  secondmoon pipeline --session UUID --task "研究目标与边界" --run [--resume] [--from 阶段] [--through 阶段]
  secondmoon evidence --session UUID --source 项目相对路径 --title 标题 --note 说明 [--quote 引文] [--page 页码]
  secondmoon status --session UUID          查看对话、工具与等待审批的请求
  secondmoon stop --session UUID            停止本会话的活动轮次及其后台实验
  secondmoon audit --session UUID           核对证据来源、文件哈希与实际执行记录
  secondmoon export --session UUID [--output 论文.md]

省略 --run 不会调用模型。实验和订阅/套餐用量只允许人工在场确认。
默认使用独立 CLI 资料库，不扫描桌面端进程、令牌或凭证。用法与边界见 CLI.zh.md。`;
const args = {
  options: {
    help: { type: 'boolean', short: 'h' },
    run: { type: 'boolean' },
    resume: { type: 'boolean' },
    ...Object.fromEntries(
      [
        'preset',
        'name',
        'model',
        'provider',
        'project',
        'session',
        'task',
        'output',
        'from',
        'through',
        'source',
        'title',
        'note',
        'quote',
        'page',
      ].map((k) => [k, { type: 'string' }]),
    ),
  },
  allowPositionals: true,
  strict: true,
};
const known = new Set([
  'stop',
  'pipeline',
  'evidence',
  'catalog',
  'providers',
  'connect',
  'login',
  'models',
  'model',
  'start',
  'sessions',
  'stage',
  'status',
  'audit',
  'export',
]);
const print = (value) => console.log(safeText(value));

async function main() {
  const {
    values: v,
    positionals: [cmd, stage, ...rest],
  } = parseArgs(args);
  const key = process.env.SECOND_MOON_KEY;
  delete process.env.SECOND_MOON_KEY;
  if (process.argv.length === 2 && interactive()) return interactiveResearch({ key });
  if (v.help || !cmd || cmd === 'help') {
    print(help);
    return;
  }
  if (rest.length || (cmd !== 'stage' && stage)) throw new Error('命令位置参数过多。');
  if (cmd === 'stages') {
    print(stagesList());
    return;
  }
  if (!known.has(cmd)) throw new Error('未知命令。使用 --help 查看帮助。');
  if (cmd === 'pipeline' && !v.run) {
    print(stageRange(v.from, v.through).join(' → ') + '\n预览：未调用模型。');
    return;
  }
  if (cmd === 'stage' && !v.run) {
    const entry = getStage(stage);
    print(entry.title + '\n' + entry.instruction + '\n\n预览：未调用模型。');
    return;
  }
  if (v.run && !['stage', 'pipeline'].includes(cmd))
    throw new Error('--run 仅用于 stage / pipeline。');
  if (cmd === 'stage') getStage(stage);
  if (['stage', 'status', 'stop', 'audit', 'export', 'pipeline', 'evidence'].includes(cmd))
    uuid(v.session, 'session');
  if (['models', 'model', 'login', 'start'].includes(cmd)) uuid(v.provider, 'provider');
  const { call, close } = await client();
  try {
    if (cmd === 'catalog') {
      for (const p of await call('/provider-presets'))
        print(`${p.id}\t${p.name}\t${p.authMethod}\t${p.billing}`);
    } else if (cmd === 'providers') {
      const { providers } = await call('/overview');
      if (!providers.length) print('无连接。先用 catalog 和 connect 配置一个连接。');
      for (const p of providers)
        print(`${p.id}\t${p.name}\t${p.model || '未选模型'}\t${p.billing}`);
    } else if (cmd === 'connect') await connect(call, v, key);
    else if (cmd === 'login') await login(call, v.provider);
    else if (cmd === 'models') {
      const choices = await call(`/providers/${v.provider}/models`);
      for (const m of choices) print(`${m.id}\t${m.name}`);
    } else if (cmd === 'model') {
      const p = (await call('/overview')).providers.find((x) => x.id === v.provider);
      if (!p || !v.model) throw new Error('需要有效的 --provider 和 --model。');
      const updated = await call(`/providers/${p.id}`, 'PUT', { ...p, model: v.model });
      print(`${updated.name} — ${updated.model}`);
    } else if (cmd === 'start') {
      if (!v.project) throw new Error('请用 --project 明确指定已有研究目录。');
      if (!(await call('/overview')).providers.some((p) => p.id === v.provider))
        throw new Error('此资料库不存在这个连接，请先查看 providers。');
      const project = await call('/projects', 'POST', { path: await realpath(v.project) });
      const session = await call('/sessions', 'POST', {
        projectId: project.id,
        providerId: v.provider,
      });
      print(session.id);
    } else if (cmd === 'sessions') {
      const { projects, sessions } = await call('/overview');
      const path = v.project ? await realpath(v.project) : null;
      for (const s of sessions) {
        const project = projects.find((p) => p.id === s.projectId);
        if (project && (!path || project.path === path))
          print(`${s.id}\t${s.status}\t${project.path}\t${s.title}`);
      }
    } else if (cmd === 'stage') {
      if (stage === 'final') await checkFinal(call, v.session);
      await runStage(call, v.session, stage, v.task);
    } else if (cmd === 'pipeline') await pipeline(call, v.session, v);
    else if (cmd === 'stop') {
      await stopSession(call, v.session);
      print('本会话已停止。');
    } else if (cmd === 'evidence') {
      if (!v.source || !v.title || !v.note)
        throw new Error('evidence 需要 --source、--title、--note。');
      const { conversation } = await call(`/sessions/${v.session}`);
      const e = await call(`/projects/${conversation.projectId}/research`, 'POST', {
        sessionId: v.session,
        kind: 'evidence',
        title: v.title,
        content: v.note,
        sources: [
          {
            path: v.source,
            role: 'source',
            quote: v.quote,
            page: v.page ? Number(v.page) : undefined,
          },
        ],
      });
      print(`${e.id} — ${e.sources[0].verification}`);
    } else {
      const s = await call(`/sessions/${v.session}`);
      if (cmd === 'status') {
        print(
          `${s.conversation.id} — ${s.conversation.status} — ${s.conversation.title}\n工具：${s.activeTools.join(', ') || '—'}`,
        );
        for (const a of s.approvals) print(`${a.id} — ${a.reason} — ${JSON.stringify(a.action)}`);
        const last = s.messages.findLast(
          (m) => m.role === 'user' && m.text.startsWith('[Second Moon workflow: '),
        );
        if (last) print(last.text.split('\n')[0]);
        if (s.conversation.errorCode) print(s.conversation.errorCode);
      } else if (cmd === 'audit') print(auditMarkdown(await audit(call, s)));
      else {
        const body = manuscript(s);
        const document = body + '\n\n---\n\n' + auditMarkdown(await audit(call, s));
        if (v.output) {
          const project = (await call('/overview')).projects.find(
            (p) => p.id === s.conversation.projectId,
          );
          print(await saveManuscript(project, v.output, document));
        } else print(document);
      }
    }
  } finally {
    await close();
  }
}

main().catch((error) => {
  console.error('secondmoon: ' + safeText(error.message));
  process.exitCode = 1;
});
