import type { Message } from '../../types/chat';

/** Same markers remarkAlerts turns into an urgent alert. */
const URGENT_CALLOUT = /^[ \t]*>[ \t]*\[!(CAUTION|URGENT)\]/im;

/** The answer carries its own urgent alert: a structured block or a Markdown `> [!CAUTION]`. */
export function hasOwnUrgentAlert(message: Message): boolean {
  return (
    (message.blocks ?? []).some((b) => b.type === 'alert' && b.level === 'urgent') ||
    URGENT_CALLOUT.test(message.content)
  );
}

/**
 * One emergency card per exchange. The immediate panel under the user's message covers the
 * wait; once an urgent answer is complete it shows its own card (its alert, or the default
 * one), so the panel steps aside. It stays when the answer is pending, failed, was stopped,
 * or came back not urgent (the local triage's false positives are acceptable).
 */
export function showImmediatePanel(user: Message, answer: Message | undefined): boolean {
  if (user.safetyLevel !== 'urgent') return false;
  return !(answer && answer.status === 'complete' && answer.safetyLevel === 'urgent');
}
