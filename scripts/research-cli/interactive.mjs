import { realpath } from 'node:fs/promises';
import { client } from './client.mjs';
import { stageTitle, t } from './messages.mjs';
import { checkFinal } from './pipeline.mjs';
import { connect } from './providers.mjs';
import { ask, safeText } from './terminal.mjs';
import { getStage, runStage, stagesList, uuid } from './workflow.mjs';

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
    if (command === 'help') output(t('interactiveHelp'));
    else if (command === 'stages') output(stagesList());
    else if (command === 'stage') {
      const entry = getStage(value || stage);
      stage = value || stage;
      output(`${stage} — ${stageTitle(stage)}\n${entry.instruction}\n${t('noModelCalled')}`);
    } else if (command === 'new') {
      session = undefined;
      output(t('newSession'));
    } else if (command === 'project') {
      if (value) {
        const path = await realpath(literal(value));
        signal.throwIfAborted();
        scope(await call('/projects', 'POST', { path }), provider);
      }
      output(project ? t('currentProject', { path: project.path }) : t('chooseProject'));
    } else if (command === 'catalog') {
      for (const p of await call('/provider-presets'))
        output(`${p.id}\t${p.name}\t${p.authMethod}\t${p.billing}`);
    } else if (command === 'connect') {
      if (!value) throw new Error(t('connectNeedsPreset'));
      // 环境显式传入的密钥最多只消费一次，不保存在这个过程的交互历史中。
      const once = key;
      key = undefined;
      await connect(call, { preset: value }, once, signal);
      output(t('chooseConnection'));
    } else if (command === 'exit' || command === 'quit') exit = true;
    else await fromOverview(command, value, signal);
  }

  async function fromOverview(command, value, signal) {
    if (!['providers', 'use', 'sessions', 'resume'].includes(command))
      throw new Error(t('unknownInteractive'));
    if (command === 'use' && !value) {
      output(
        provider
          ? t('currentConnection', { name: provider.name, model: provider.model })
          : t('listConnections'),
      );
      return;
    }
    if (command === 'resume' && !value) {
      output(t('resumeHint'));
      return;
    }
    const overview = await call('/overview');
    signal.throwIfAborted();
    if (command === 'providers') {
      if (!overview.providers.length) output(t('noProvidersInteractive'));
      for (const p of overview.providers)
        output(`${p.id}\t${p.name}\t${p.model || t('noModel')}\t${p.billing || 'api'}`);
    } else if (command === 'use') {
      const id = uuid(value, 'provider');
      const selected = overview.providers.find((p) => p.id === id);
      if (!selected) throw new Error(t('connectionMissing'));
      scope(project, selected);
      output(
        t('currentConnection', { name: provider.name, model: provider.model || t('noModel') }),
      );
    } else if (command === 'sessions') {
      if (!overview.sessions.length) output(t('noSessions'));
      for (const s of overview.sessions) {
        const parent = overview.projects.find((p) => p.id === s.projectId);
        if (parent) output(`${s.id}\t${s.status}\t${parent.path}\t${s.title || t('untitled')}`);
      }
    } else {
      const id = uuid(value, 'session');
      const record = overview.sessions.find((s) => s.id === id);
      if (!record) throw new Error(t('sessionMissing'));
      const nextProject = overview.projects.find((p) => p.id === record.projectId);
      const nextProvider = overview.providers.find((p) => p.id === record.providerId);
      if (!nextProject || !nextProvider) throw new Error(t('sessionScopeMissing'));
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
      output(t('resumed', { session, path: project.path, stage }));
    }
  }

  async function submit(text, signal) {
    if (!project || !provider) throw new Error(t('offlineWaiting'));
    if (!session) {
      // 不向供应商发请求，只在本机资料库创建会话。切换课题或连接后绝不向旧会话发送。
      const saved = await call('/sessions', 'POST', {
        projectId: project.id,
        providerId: provider.id,
      });
      session = uuid(saved.id, 'session');
      output(t('sessionId', { session }));
    }
    if (stage === 'final') await checkFinal(call, session);
    signal.throwIfAborted();
    // 与有参 CLI 共用唯一的发送路径；用量确认、实验审批、审计及助手正文都不旁路。
    await run(call, session, stage, text, true, signal);
  }

  try {
    output(t('welcome'));
    while (!exit) {
      current = new AbortController();
      let reading = true;
      try {
        const input = (await read(t('prompt'), false, current.signal)).trim();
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
          output(t('cancelled'));
        } else output(t('errorPrefix', { message: error.message }));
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
