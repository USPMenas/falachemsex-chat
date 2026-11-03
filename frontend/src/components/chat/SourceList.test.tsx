import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SourceList } from './SourceList';
import { parseChatResponse } from '../../services/chat/validation';

const citations = [
  {
    id: 'interacoes/alcool-ghb',
    title: 'Interações entre substâncias › Álcool + GHB/GBL',
    publisher: 'Equipe FalaChemsex',
    year: 2026,
    excerpt: '### Riscos\n\nDepressão respiratória **somada**.',
  },
  { id: 'ebook/ghb', title: 'Ebook FalaChemsex › GHB' },
];

describe('SourceList: trecho de cada fonte', () => {
  it('"Ver trecho" só aparece nas fontes que trazem o texto', () => {
    render(<SourceList citations={citations} id="s" />);
    expect(screen.getAllByRole('button', { name: 'Ver trecho' })).toHaveLength(1);
  });

  it('abre e fecha o trecho, renderizado como Markdown', async () => {
    const user = userEvent.setup();
    render(<SourceList citations={citations} id="s" />);
    const toggle = screen.getByRole('button', { name: 'Ver trecho' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    const region = screen.getByRole('region', { name: `Trecho: ${citations[0]!.title}` });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('heading', { name: 'Riscos' })).toBeInTheDocument();
    expect(screen.getByText('somada').tagName).toBe('STRONG');

    await user.click(screen.getByRole('button', { name: 'Ocultar trecho' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('parseChatResponse: excerpt', () => {
  const base = { messageId: 'm1', content: 'Texto', safetyLevel: 'normal' };

  it('aceita o trecho e ignora valores que não são texto', () => {
    const r = parseChatResponse({
      ...base,
      citations: [
        { id: 'a', title: 'A', excerpt: 'Trecho A' },
        { id: 'b', title: 'B', excerpt: 42 },
      ],
    });
    expect(r.citations[0]!.excerpt).toBe('Trecho A');
    expect(r.citations[1]).not.toHaveProperty('excerpt');
  });

  it('limita o tamanho do trecho', () => {
    const r = parseChatResponse({
      ...base,
      citations: [{ id: 'a', title: 'A', excerpt: 'x'.repeat(50_000) }],
    });
    expect(r.citations[0]!.excerpt).toHaveLength(20_000);
  });
});
