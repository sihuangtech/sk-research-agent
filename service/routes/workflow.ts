import { z } from 'zod';
import stages from '../../shared/research-workflow.json' with { type: 'json' };
import { DomainError, requestLocale } from '../errors.js';
import { presetById } from '../connections/catalog.js';
import { task as taskText } from '../agent/followups.js';
import { id, type RouteContext } from './context.js';

export function registerWorkflow({ app, agent, store }: RouteContext) {
  app.post('/api/sessions/:id/workflow', async (req) => {
    const { stage, task, interactive } = z
      .object({
        stage: z.enum(['direction', 'literature', 'plan', 'experiment', 'draft', 'final']),
        task: z.string().trim().min(1).max(20000),
        interactive: z.boolean().default(false),
      })
      .strict()
      .parse(req.body);
    const sessionId = id(req.params);
    const session = await store.get('sessions', sessionId);
    const provider = await store.get('providers', session.providerId);
    // 不信任命令行的套餐分类。再次读取服务端连接，禁止订阅/套餐用于无人值守轮次。
    if (
      !interactive &&
      (presetById(provider.presetId)?.interactiveOnly ||
        provider.billing === 'subscription' ||
        provider.billing === 'coding-plan')
    )
      throw new DomainError('interactivePlanOnly');
    // 普通阶段只可检索、读取和记录；实验才获得完整工具。非交互模式无法承担逐项审批。
    if (stage === 'experiment' && !interactive) throw new DomainError('guardUnattended', 403);
    const locale = requestLocale(req);
    const prompt = [
      `[Second Moon workflow: ${stage}] ${stages[stage].title}`,
      stages[stage].instruction,
      taskText(locale, 'workflowMaterials'),
      task,
    ].join('\n\n');
    await agent.prompt(sessionId, prompt, 'prompt', locale, {
      workflow: true,
      profile: stage === 'experiment' ? 'full' : 'review',
      unattended: !interactive,
    });
    return { accepted: true, stage, sessionId };
  });
}
