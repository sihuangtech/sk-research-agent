import { Terminal } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import 'katex/dist/katex.min.css';

import type { ChatMessage } from '../../../../shared/contracts';
import { serviceMessage } from '../../i18n';
import { useDeskPreference } from '../../hooks/useDeskPreference';
import { useWorkbench } from '../../state/WorkbenchContext';
import ApprovalCards from '../agent/ApprovalCards';
import MarkdownLink from './MarkdownLink';

const markdownComponents = { a: MarkdownLink };

const same = (a: ChatMessage, b: ChatMessage) =>
  a.text === b.text && a.role === b.role && a.isError === b.isError && a.toolName === b.toolName;

// Markdown and KaTeX are parsed again only when this message's own content changes.
const MessageItem = memo(
  function MessageItem({ message, expanded }: { message: ChatMessage; expanded: boolean }) {
    const { t } = useTranslation();
    // Things the app started, such as a follow-up after a background job.
    if (message.role === 'event') return <div className="event-note">{message.text}</div>;
    return (
      <article
        className={`message ${message.role === 'user' ? 'user' : message.role === 'toolResult' ? 'tool' : 'assistant'}`}
      >
        {message.role === 'toolResult' ? (
          <details key={expanded ? 'expanded' : 'collapsed'} open={expanded}>
            <summary>
              <Terminal size={14} />
              {message.toolName || t('toolResult')}
              <span className={message.isError ? 'bad' : 'muted'}>
                {message.isError ? t('failed') : t('completed')}
              </span>
            </summary>
            <pre>{message.text}</pre>
          </details>
        ) : (
          <>
            <div className="message-author">
              {message.role === 'user' ? t('you') : t('brand')}
              <span>{message.role === 'user' ? t('researcher') : t('agent')}</span>
            </div>
            <div className="markdown">
              <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkMath]}
                rehypePlugins={[rehypeKatex]}
                components={markdownComponents}
              >
                {message.text}
              </ReactMarkdown>
            </div>
          </>
        )}
      </article>
    );
  },
  (previous, next) => previous.expanded === next.expanded && same(previous.message, next.message),
);

export default function Messages() {
  const { t } = useTranslation();
  const expanded = useDeskPreference('toolOutput') === 'unfolded';

  const { sessionId, snapshot, chatEnd, running } = useWorkbench();
  return (
    <>
      {sessionId && !snapshot && <p className="muted padded">{t('restoring')}</p>}
      {snapshot?.messages.map((message) => (
        <MessageItem
          key={message.key}
          message={message}
          expanded={message.role === 'toolResult' && expanded}
        />
      ))}
      {snapshot?.activeTools.map((tool) => (
        <div key={tool} className="activity">
          <i className="pulse" />
          {t('executingTool', { tool })}
        </div>
      ))}
      {running && !snapshot?.activeTools.length && (
        <div className="activity">
          <i className="pulse" />
          {t('working')}
        </div>
      )}
      <ApprovalCards />
      {snapshot?.queued.map((q, i) => (
        <div className="queued" key={i}>
          {t('queuedGuidance', { text: q })}
        </div>
      ))}
      {(snapshot?.conversation.error || snapshot?.conversation.errorCode) && (
        <div className="session-error">
          {serviceMessage(snapshot.conversation.errorCode, snapshot.conversation.error)}
        </div>
      )}
      <div ref={chatEnd} />
    </>
  );
}
