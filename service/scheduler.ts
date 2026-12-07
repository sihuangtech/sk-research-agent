import type { Automation } from '../shared/contracts.js';
import type { ResearchAgent } from './agent.js';
import { presetById } from './connections/catalog.js';
import type { Store } from './store.js';

// An automation that cannot start (its project, model or last session is gone) waits this long
// before the next attempt, so one broken automation neither spins nor holds up the others.
const retryAfter = 15 * 60000;

export function createScheduler(store: Store, agent: ResearchAgent, enabled = true) {
  let ticking = false;
  let stopping = false;
  const stillRunning = async (sessionId?: string) => {
    if (!sessionId) return false;
    const session = await store.get('sessions', sessionId).catch(() => null);
    return session?.status === 'running';
  };
  const runOne = async (a: Automation) => {
    if (presetById((await store.get('providers', a.providerId)).presetId)?.interactiveOnly) {
      await store.put('automations', { ...a, enabled: false });
      return;
    }
    if (await stillRunning(a.lastSessionId)) return;
    const session = await agent.create(a.projectId, a.providerId, a.name);
    // Advance before executing: restart does not silently rerun side effects.
    await store.put('automations', {
      ...a,
      lastSessionId: session.id,
      nextRunAt: Date.now() + a.intervalMinutes * 60000,
    });
    try {
      await agent.prompt(session.id, a.prompt, 'prompt', a.locale, {
        profile: a.profile,
        unattended: true,
      });
    } catch {
      /* session records its actual failure */
    }
  };
  const tick = async () => {
    if (ticking || stopping) return;
    ticking = true;
    try {
      for (const a of await store.list('automations')) {
        if (stopping) break;
        if (!a.enabled || a.nextRunAt > Date.now()) continue;
        try {
          await runOne(a);
        } catch (error) {
          console.error(`automation ${a.id} could not start`, error);
          const current = await store.get('automations', a.id).catch(() => null);
          if (current && current.nextRunAt <= Date.now())
            await store
              .put('automations', { ...current, nextRunAt: Date.now() + retryAfter })
              .catch(() => {});
        }
      }
    } finally {
      ticking = false;
    }
  };
  const timer = !enabled
    ? undefined
    : setInterval(() => {
        void tick().catch(() => {});
      }, 10000);
  return {
    tick,
    async stop() {
      stopping = true;
      if (timer) clearInterval(timer);
      while (ticking) await new Promise((resolve) => setTimeout(resolve, 10));
    },
  };
}
