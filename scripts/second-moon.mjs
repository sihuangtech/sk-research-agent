#!/usr/bin/env node
import { realpath } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { client } from './research-cli/client.mjs';
import { audit, auditMarkdown, manuscript, saveManuscript } from './research-cli/evidence.mjs';
import { interactiveResearch } from './research-cli/interactive.mjs';
import { stageTitle, t } from './research-cli/messages.mjs';
import { checkFinal, pipeline, stageRange } from './research-cli/pipeline.mjs';
import { connect, login } from './research-cli/providers.mjs';
import { interactive, safeText } from './research-cli/terminal.mjs';
import { getStage, runStage, stagesList, stopSession, uuid } from './research-cli/workflow.mjs';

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
    print(t('help'));
    return;
  }
  if (rest.length || (cmd !== 'stage' && stage)) throw new Error(t('tooManyArguments'));
  if (cmd === 'stages') {
    print(stagesList());
    return;
  }
  if (!known.has(cmd)) throw new Error(t('unknownCommand'));
  if (cmd === 'pipeline' && !v.run) {
    print(stageRange(v.from, v.through).join(' → ') + '\n' + t('previewOnly'));
    return;
  }
  if (cmd === 'stage' && !v.run) {
    const entry = getStage(stage);
    print(stageTitle(stage) + '\n' + entry.instruction + '\n\n' + t('previewOnly'));
    return;
  }
  if (v.run && !['stage', 'pipeline'].includes(cmd)) throw new Error(t('runOnlyForStages'));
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
      if (!providers.length) print(t('noProviders'));
      for (const p of providers)
        print(`${p.id}\t${p.name}\t${p.model || t('noModel')}\t${p.billing}`);
    } else if (cmd === 'connect') await connect(call, v, key);
    else if (cmd === 'login') await login(call, v.provider);
    else if (cmd === 'models') {
      const choices = await call(`/providers/${v.provider}/models`);
      for (const m of choices) print(`${m.id}\t${m.name}`);
    } else if (cmd === 'model') {
      const p = (await call('/overview')).providers.find((x) => x.id === v.provider);
      if (!p || !v.model) throw new Error(t('providerAndModelRequired'));
      const updated = await call(`/providers/${p.id}`, 'PUT', { ...p, model: v.model });
      print(`${updated.name} — ${updated.model}`);
    } else if (cmd === 'start') {
      if (!v.project) throw new Error(t('projectRequired'));
      if (!(await call('/overview')).providers.some((p) => p.id === v.provider))
        throw new Error(t('unknownProvider'));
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
      print(t('sessionStopped'));
    } else if (cmd === 'evidence') {
      if (!v.source || !v.title || !v.note) throw new Error(t('evidenceFieldsRequired'));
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
          `${s.conversation.id} — ${s.conversation.status} — ${s.conversation.title}\n${t('statusTools', { tools: s.activeTools.join(', ') || '—' })}`,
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
