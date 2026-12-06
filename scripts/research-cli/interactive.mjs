import { realpath } from 'node:fs/promises';
import { client } from './client.mjs';
import { checkFinal } from './pipeline.mjs';
import { connect } from './providers.mjs';
import { ask, safeText } from './terminal.mjs';
import { getStage, runStage, stagesList, uuid } from './workflow.mjs';

const commands = `直接输入研究问题；发送前仍会确认连接、阶段和用量。
  /help                     查看交互命令
  /project <目录>          打开已有研究目录（可带空格），不填写则显示当前目录
  /providers                查看本资料库已有连接
  /catalog                  查看供应商接入预设
  /connect <预设 ID>        添加连接（密钥不会回显）
  /use <连接 UUID>          选择连接
  /stage <阶段>             选择阶段或查看当前阶段，不会调用模型
  /stages                   列出六个研究阶段
  /sessions                 列出已保存的会话及其 UUID
  /resume <会话 UUID>        继续已有的会话
  /new                      保留项目和连接，新建会话
  /exit                     退出；也可在提示符按 Ctrl+D`;

const stageMarker = /^\[Second Moon workflow: (\w+)\] /;
const literal = (text) => {
  // 目录参数是整段字面量，不分词、不展开变量、不执行 shell。允许复制带引号的路径。
  if (text.length > 1 && ['"', "'"].includes(text[0]) && text.at(-1) === text[0])
    return text.slice(1, -1);
  return text;
};

export async function interactiveResearch({
  key,
  open = client,
  read = ask,
  write = console.log,
  run = runStage,
} = {}) {
  const output = (value) => write(safeText(value));
  let host;
  let project;
  let provider;
  let session;
  let stage = 'direction';
  let exit = false;
  let current;
  const interrupt = () => current?.abort();
  const terminate = () => {
    exit = true;
    interrupt();
  };
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', terminate);
  const call = async (...args) => {
    // 空闲界面、帮助和阶段预览完全本地：只在需要资料库时打开一次服务与独占锁。
    host ??= await open();
    return host.call(...args);
  };

  function scope(nextProject, nextProvider) {
    if (project?.id !== nextProject?.id || provider?.id !== nextProvider?.id) session = undefined;
    project = nextProject;
    provider = nextProvider;
  }

  async function configure(command, value, signal) {
    if (command === 'help') output(commands);
    else if (command === 'stages') output(stagesList());
    else if (command === 'stage') {
      const entry = getStage(value || stage);
      stage = value || stage;
      output(`${stage} — ${entry.title}\n${entry.instruction}\n未调用模型。`);
    } else if (command === 'new') {
      session = undefined;
      output('下一次发送会开启新会话，旧会话仍可用 /resume 恢复。');
    } else if (command === 'project') {
      if (value) {
        const path = await realpath(literal(value));
        signal.throwIfAborted();
        scope(await call('/projects', 'POST', { path }), provider);
      }
      output(project ? `当前项目：${project.path}` : '用 /project <目录> 选择研究项目。');
    } else if (command === 'catalog') {
      for (const p of await call('/provider-presets'))
        output(`${p.id}\t${p.name}\t${p.authMethod}\t${p.billing}`);
    } else if (command === 'connect') {
      if (!value) throw new Error('请用 /catalog 查找预设，再输入 /connect <预设 ID>。');
      // 环境显式传入的密钥最多只消费一次，不保存在这个过程的交互历史中。
      const once = key;
      key = undefined;
      await connect(call, { preset: value }, once, signal);
      output('使用 /providers 和 /use <连接 UUID> 选择连接。');
    } else if (command === 'exit' || command === 'quit') exit = true;
    else await fromOverview(command, value, signal);
  }

  async function fromOverview(command, value, signal) {
    if (!['providers', 'use', 'sessions', 'resume'].includes(command))
      throw new Error('未知交互命令。使用 /help 查看帮助。');
    if (command === 'use' && !value) {
      output(
        provider ? `当前连接：${provider.name} — ${provider.model}` : '用 /providers 查看连接。',
      );
      return;
    }
    if (command === 'resume' && !value) {
      output('用 /sessions 找到会话，再输入 /resume <会话 UUID>。');
      return;
    }
    const overview = await call('/overview');
    signal.throwIfAborted();
    if (command === 'providers') {
      if (!overview.providers.length) output('无连接。用 /catalog 和 /connect 配置一个连接。');
      for (const p of overview.providers)
        output(`${p.id}\t${p.name}\t${p.model || '未选模型'}\t${p.billing || 'api'}`);
    } else if (command === 'use') {
      const id = uuid(value, 'provider');
      const selected = overview.providers.find((p) => p.id === id);
      if (!selected) throw new Error('此资料库不存在该连接。');
      scope(project, selected);
      output(`当前连接：${provider.name} — ${provider.model || '未选模型'}`);
    } else if (command === 'sessions') {
      if (!overview.sessions.length) output('此 CLI 资料库还没有保存的会话。');
      for (const s of overview.sessions) {
        const parent = overview.projects.find((p) => p.id === s.projectId);
        if (parent) output(`${s.id}\t${s.status}\t${parent.path}\t${s.title || '未命名'}`);
      }
    } else {
      const id = uuid(value, 'session');
      const record = overview.sessions.find((s) => s.id === id);
      if (!record) throw new Error('此 CLI 资料库不存在该会话。');
      const nextProject = overview.projects.find((p) => p.id === record.projectId);
      const nextProvider = overview.providers.find((p) => p.id === record.providerId);
      if (!nextProject || !nextProvider) throw new Error('找不到会话对应的项目或连接。');
      const snap = await call(`/sessions/${id}`);
      signal.throwIfAborted();
      const last = snap.messages.findLast((m) => m.role === 'user' && stageMarker.test(m.text));
      const resumeStage = last && stageMarker.exec(last.text)[1];
      scope(nextProject, nextProvider);
      session = record.id;
      if (resumeStage) {
        try {
          getStage(resumeStage);
          stage = resumeStage;
        } catch {
          // 来自早期版本或迁移资料库的未知阶段，不改变用户还可继续的阶段选择。
        }
      }
      output(`已恢复会话：${session}\n项目：${project.path}\n阶段：${stage}`);
    }
  }

  async function submit(text, signal) {
    if (!project || !provider)
      throw new Error('正在离线等待。请先用 /project 选择项目，再用 /providers、/use 选择连接。');
    if (!session) {
      // 不向供应商发请求，只在本机资料库创建会话。切换课题或连接后绝不向旧会话发送。
      const saved = await call('/sessions', 'POST', {
        projectId: project.id,
        providerId: provider.id,
      });
      session = uuid(saved.id, 'session');
      output(`会话 UUID：${session}`);
    }
    if (stage === 'final') await checkFinal(call, session);
    signal.throwIfAborted();
    // 与有参 CLI 共用唯一的发送路径；用量确认、实验审批、审计及助手正文都不旁路。
    await run(call, session, stage, text, true, signal);
  }

  try {
    output('第二月亮 — 交互研究终端\n尚未连接模型。输入 /help 看命令，/exit 退出。');
    while (!exit) {
      current = new AbortController();
      let reading = true;
      try {
        const input = (await read('第二月亮 ›', false, current.signal)).trim();
        if (!input) continue;
        reading = false;
        if (input.startsWith('/')) {
          const [, command, value = ''] = /^\/(\S+)(?:\s+([\s\S]*))?$/.exec(input) ?? [];
          await configure(command, value, current.signal);
        } else await submit(input, current.signal);
      } catch (error) {
        if (
          error?.cause?.code === 'CLI_EOF' ||
          error?.code === 'CLI_EOF' ||
          (reading && (current.signal.aborted || error?.name === 'AbortError'))
        ) {
          exit = true;
        } else if (current.signal.aborted || error?.name === 'AbortError') {
          output('已取消当前操作；命令或会话不会自动重试。');
        } else output(`第二月亮：${error.message}`);
      }
    }
  } finally {
    try {
      await host?.close();
    } finally {
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', terminate);
    }
  }
}
