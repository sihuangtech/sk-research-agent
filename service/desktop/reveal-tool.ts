import type { ToolDefinition } from '@earendil-works/pi-coding-agent';
import { Type } from 'typebox';
import type { Project } from '../../shared/contracts.js';
import type { Locale } from '../../shared/locale.js';
import type { Approvals } from '../agent/guard.js';
import { DomainError, message } from '../errors.js';
import type { DesktopReveal } from './reveal.js';

/** 工具本身也检查设备开关，再逐次申请批准；不能靠构造一个模型调用跳过审批。 */
export function revealTool(
  project: Project,
  id: string,
  locale: Locale,
  reveal: DesktopReveal,
  approvals: Approvals,
): ToolDefinition {
  return {
    name: 'reveal_project_item',
    label: message('desktopRevealLabel', locale),
    description: message('desktopRevealDescription', locale),
    parameters: Type.Object({ path: Type.String({ minLength: 1, maxLength: 1000 }) }),
    execute: async (_id, args, signal) => {
      try {
        const result = await reveal.request(
          project,
          id,
          (args as { path: string }).path,
          approvals,
          signal,
        );
        return { content: [{ type: 'text' as const, text: JSON.stringify(result) }], details: {} };
      } catch (error) {
        if (error instanceof DomainError) throw new Error(message(error.code, locale));
        throw error;
      }
    },
  };
}
