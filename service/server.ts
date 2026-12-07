import { EventEmitter } from 'node:events';
import Fastify from 'fastify';
import { ResearchAgent } from './agent.js';
import { followJobs } from './agent/followups.js';
import { createChangeFeed } from './changes.js';
import { DomainError } from './errors.js';
import { registerEvents } from './http/events.js';
import { registerSecurity } from './http/security.js';
import { Jobs } from './jobs.js';
import { KeychainSecrets, type SecretStore } from './providers.js';
import { registerAutomations } from './routes/automations.js';
import { registerFiles } from './routes/files.js';
import { registerJobs } from './routes/jobs.js';
import { registerLinks } from './routes/links.js';
import { registerMemories } from './routes/memories.js';
import { registerOverview } from './routes/overview.js';
import { registerPartner } from './routes/partner.js';
import { registerProjects } from './routes/projects.js';
import { registerProviders } from './routes/providers.js';
import { registerSessions } from './routes/sessions.js';
import { registerResearch } from './routes/research.js';
import { createScheduler } from './scheduler.js';
import { Store } from './store.js';
import { recoverExecutionEvents } from './research/recovery.js';
import { DesktopReveal, type RevealAdapter } from './desktop/reveal.js';
import { SandboxPreference } from './sandbox/index.js';
import { z } from 'zod';
export async function createServer(options: {
  dataDir: string;
  token: string;
  secrets?: SecretStore;
  scheduler?: boolean;
  revealItem?: RevealAdapter;
}) {
  if (options.token.length < 24) throw new DomainError('tokenTooShort');
  const app = Fastify({ logger: false, bodyLimit: 3_000_000 });
  const store = await Store.open(options.dataDir);
  const secrets = options.secrets || new KeychainSecrets();
  const events = new EventEmitter();
  events.setMaxListeners(50);
  const feed = createChangeFeed((notice) => events.emit('change', notice));
  const { changed } = feed;
  const jobs = new Jobs(store, changed);
  const desktopReveal = new DesktopReveal(store, options.revealItem);
  const sandboxes = new SandboxPreference(store);
  const agent = new ResearchAgent(
    store,
    jobs,
    secrets,
    options.dataDir,
    changed,
    desktopReveal,
    sandboxes,
  );
  await jobs.recover();
  await agent.recover();
  await recoverExecutionEvents(store);
  await registerSecurity(app, options.token);
  // HTTP 仅设置设备开关，不提供「直接显示某条路径」的路由。实际请求须来自互动对话并逐次审批。
  app.get('/api/desktop/file-manager', () => desktopReveal.state());
  app.put('/api/desktop/file-manager', async (request) => {
    const { enabled } = z.object({ enabled: z.boolean() }).strict().parse(request.body);
    return desktopReveal.set(enabled);
  });
  // Command confinement is a device setting; turning it off takes effect from the next turn.
  app.get('/api/sandbox', () => sandboxes.state());
  app.put('/api/sandbox', async (request) => {
    const { enabled } = z.object({ enabled: z.boolean() }).strict().parse(request.body);
    const state = await sandboxes.set(enabled);
    changed();
    return state;
  });
  registerEvents(app, events);
  const context = { app, store, jobs, agent, secrets, changed };
  registerOverview(context);
  registerProjects(context);
  registerProviders(context);
  registerSessions(context);
  registerFiles(context);
  registerJobs(context);
  registerMemories(context);
  registerAutomations(context);
  registerResearch(context);
  registerPartner(context);
  registerLinks(context);
  followJobs(store, jobs, agent, changed);
  const scheduler = createScheduler(store, agent, options.scheduler !== false);
  app.addHook('preClose', async () => {
    feed.close();
    events.emit('shutdown');
    await scheduler.stop();
    await agent.stop();
    await jobs.stop();
  });
  app.addHook('onClose', async () => {
    store.close();
  });
  return { app, store, agent, jobs, tick: scheduler.tick };
}
