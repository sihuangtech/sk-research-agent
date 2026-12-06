import type { AgentMessage } from '@earendil-works/pi-agent-core';
import type { ChatMessage } from '../../shared/contracts.js';
import type { Locale } from '../../shared/locale.js';
import { message as translate } from '../errors.js';

/** Starts prompts the app sends itself, e.g. after a background job ends. */
export const eventMarker = '[[second-moon:event]]\n';
/** The one-line summary of an app-initiated prompt, or null for the researcher's own words. */
export function eventSummary(text: string) {
  return text.startsWith(eventMarker) ? text.slice(eventMarker.length).split('\n')[0] : null;
}
export function presentMessages(messages: AgentMessage[], locale: Locale = 'zh-CN'): ChatMessage[] {
  return messages
    .map((message, index) => {
      const m = message as unknown as {
        role: string;
        timestamp?: number;
        content?:
          | string
          | Array<{ type: string; text?: string; name?: string; arguments?: unknown }>;
        toolName?: string;
        isError?: boolean;
        errorMessage?: string;
      };
      const text =
        typeof m.content === 'string'
          ? m.content
          : (m.content || [])
              .map((c) =>
                c.type === 'text'
                  ? c.text || ''
                  : c.type === 'toolCall'
                    ? `${translate('toolCall', locale)}: ${c.name}\n${JSON.stringify(c.arguments, null, 2)}`
                    : '',
              )
              .filter(Boolean)
              .join('\n');
      // App-initiated prompts show only their summary; the instructions stay in the history.
      const event = m.role === 'user' ? eventSummary(text) : null;
      return {
        // History index plus timestamp: compaction or a different history changes the key.
        key: `${index}:${m.timestamp ?? ''}:${m.role}`,
        role: event === null ? m.role : 'event',
        text: event ?? (text || m.errorMessage || ''),
        toolName: m.toolName,
        // 正文导出不能把“正在调用工具”的中间消息当作论文末稿。
        ...(Array.isArray(m.content) && m.content.some((c) => c.type === 'toolCall')
          ? { hasToolCalls: true }
          : {}),
        isError: m.isError || Boolean(m.errorMessage),
      };
    })
    .filter((m) => m.text);
}
