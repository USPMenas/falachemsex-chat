import { useEffect, useId, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  ListTree,
  RotateCcw,
  Square,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { Message } from '../../types/chat';
import { blocksToPlainText } from '../../services/chat/blocks';
import { formatReviewDate } from '../../utils/text';
import { LogoMark } from '../common/Logo';
import { Alert } from './Alert';
import { ContentBlocks } from './ContentBlocks';
import { MarkdownContent } from './MarkdownContent';
import { PipelineSteps } from './PipelineSteps';
import { PipelineViewer } from './PipelineViewer';
import { SourceList } from './SourceList';
import { TypingIndicator } from './TypingIndicator';
import { hasOwnUrgentAlert } from './urgency';
import styles from './Messages.module.css';
import { useT } from '../../i18n';

interface AssistantMessageProps {
  message: Message;
  /** Há outra resposta sendo gerada (desabilita "Tentar novamente"). */
  busy: boolean;
  onRetry: () => void;
  onFeedback: (value: 'up' | 'down') => void;
  onCopied: () => void;
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
    } finally {
      area.remove();
    }
  }
}

export function AssistantMessage({
  message,
  busy,
  onRetry,
  onFeedback,
  onCopied,
}: AssistantMessageProps) {
  const t = useT();
  const a = t.answer;
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sourcesId = useId();
  const stepsId = useId();
  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const status = message.status ?? 'complete';
  const blocks = message.blocks ?? [];
  const citations = message.citations ?? [];
  const hasBody = blocks.length > 0 || message.content.trim() !== '';
  const isPro = message.profile === 'health-professional';
  const hasUrgentBlock = hasOwnUrgentAlert(message);

  const handleCopy = async () => {
    await copyText(blocks.length ? blocksToPlainText(blocks) : message.content);
    setCopied(true);
    onCopied();
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <article
      className={styles.assistant}
      aria-label={a.label}
      aria-busy={status === 'pending' || status === 'streaming'}
    >
      <div className={styles.assistantHeader}>
        <LogoMark variant="avatar" />
        <span className={styles.assistantName}>FalaChemsex Chat</span>
        {message.profile && (
          <span className={`${styles.profileChip} ${isPro ? styles.chipPro : styles.chipUser}`}>
            {a.profileChip(t.profile.options[message.profile].label)}
          </span>
        )}
      </div>

      {status === 'pending' && <TypingIndicator />}

      {/* Urgência sinalizada pelo backend sem alerta próprio (bloco ou `> [!CAUTION]`): alerta padrão. */}
      {message.safetyLevel === 'urgent' && !hasUrgentBlock && status === 'complete' && (
        <Alert level="urgent" title={a.urgentTitle}>
          <p>{a.urgentText}</p>
        </Alert>
      )}

      {blocks.length > 0 ? (
        <ContentBlocks blocks={blocks} profile={message.profile} />
      ) : (
        message.content.trim() && <MarkdownContent content={message.content} />
      )}

      {status === 'error' && (
        <div className={styles.errorBox}>
          <Alert level="attention" title={a.errorTitle}>
            <p>{message.errorMessage ?? a.errorFallback}</p>
            <p>{a.errorRisk}</p>
          </Alert>
          <button type="button" className={styles.actionButton} onClick={onRetry} disabled={busy}>
            <RotateCcw aria-hidden="true" size={16} />
            {a.retry}
          </button>
        </div>
      )}

      {status === 'stopped' && (
        <div className={styles.stoppedRow}>
          <p className={styles.stopped}>
            <Square aria-hidden="true" size={14} fill="currentColor" />
            {a.stopped}
          </p>
          <button type="button" className={styles.actionButton} onClick={onRetry} disabled={busy}>
            <RotateCcw aria-hidden="true" size={16} />
            {a.retry}
          </button>
        </div>
      )}

      {status === 'complete' && hasBody && (
        <footer className={styles.footer}>
          <p className={styles.reviewed}>
            {a.educational}
            {message.reviewedAt && (
              <> · {a.reviewed(formatReviewDate(message.reviewedAt, t.locale))}</>
            )}
            {citations.length === 0 && <> · {a.noSources}</>}
          </p>
          <div className={styles.actions}>
            {citations.length > 0 && (
              <button
                type="button"
                className={styles.actionButton}
                aria-expanded={sourcesOpen}
                aria-controls={sourcesOpen ? sourcesId : undefined}
                onClick={() => setSourcesOpen((v) => !v)}
              >
                <BookOpen aria-hidden="true" size={16} />
                {sourcesOpen ? a.hideSources : a.showSources(citations.length)}
              </button>
            )}
            {message.debug && (
              <button
                type="button"
                className={styles.actionButton}
                aria-expanded={stepsOpen}
                aria-controls={stepsOpen ? stepsId : undefined}
                onClick={() => setStepsOpen((v) => !v)}
              >
                <ListTree aria-hidden="true" size={16} />
                {stepsOpen ? a.hideSteps : a.showSteps}
              </button>
            )}
            <button type="button" className={styles.actionButton} onClick={handleCopy}>
              {copied ? (
                <Check aria-hidden="true" size={16} strokeWidth={2.6} />
              ) : (
                <Copy aria-hidden="true" size={16} />
              )}
              {copied ? a.copied : a.copy}
            </button>
            <div role="group" aria-label={a.feedbackQuestion} className={styles.feedback}>
              <span className={styles.feedbackText}>
                {message.feedback ? a.feedbackThanks : a.feedbackQuestion}
              </span>
              <button
                type="button"
                className={styles.feedbackButton}
                aria-pressed={message.feedback === 'up'}
                aria-label={a.yesLabel}
                onClick={() => onFeedback('up')}
              >
                <ThumbsUp aria-hidden="true" size={15} />
                {a.yes}
              </button>
              <button
                type="button"
                className={styles.feedbackButton}
                aria-pressed={message.feedback === 'down'}
                aria-label={a.noLabel}
                onClick={() => onFeedback('down')}
              >
                <ThumbsDown aria-hidden="true" size={15} />
                {a.no}
              </button>
            </div>
          </div>
          {sourcesOpen && citations.length > 0 && (
            <SourceList citations={citations} id={sourcesId} />
          )}
          {stepsOpen && message.debug && (
            <PipelineSteps
              debug={message.debug}
              id={stepsId}
              onPresent={() => setPresenting(true)}
            />
          )}
          {presenting && message.debug && (
            <PipelineViewer
              debug={message.debug}
              message={message}
              onClose={() => setPresenting(false)}
            />
          )}
        </footer>
      )}
    </article>
  );
}
