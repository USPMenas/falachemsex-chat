import { formatReviewDate, makeConversationTitle } from './text';
import { safeUrl } from './url';

describe('makeConversationTitle', () => {
  it('usa a primeira pergunta sem pontuação final e com inicial maiúscula', () => {
    expect(makeConversationTitle('misturar álcool com GHB é perigoso?')).toBe(
      'Misturar álcool com GHB é perigoso',
    );
  });

  it('normaliza espaços', () => {
    expect(makeConversationTitle('  oi \n  tudo   bem  ')).toBe('Oi tudo bem');
  });

  it('corta títulos longos em uma palavra inteira com reticências', () => {
    const title = makeConversationTitle(
      'O que devo investigar no acolhimento de uma pessoa que relata chemsex?',
    );
    expect(title.length).toBeLessThanOrEqual(42);
    expect(title).toBe('O que devo investigar no acolhimento de…');
  });
});

describe('formatReviewDate', () => {
  it('formata data ISO como mês e ano', () => {
    expect(formatReviewDate('2026-08-01')).toBe('agosto de 2026');
  });

  it('mantém textos que não são datas (dados do protótipo)', () => {
    expect(formatReviewDate('agosto de 2026')).toBe('agosto de 2026');
  });
});

describe('safeUrl', () => {
  it.each(['https://falachemsexusp.web.app/', 'tel:192', 'mailto:a@b.org'])('aceita %s', (url) => {
    expect(safeUrl(url)).toBeDefined();
  });

  it.each([
    'javascript:alert(1)',
    ' JaVaScRiPt:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox',
    '/relativo',
    '',
    42,
  ])('bloqueia %s', (url) => {
    expect(safeUrl(url)).toBeUndefined();
  });
});
