import { render, screen } from '@testing-library/react';
import { MarkdownContent } from './MarkdownContent';

describe('MarkdownContent', () => {
  it('renderiza títulos, listas e ênfase', () => {
    render(<MarkdownContent content={'# Título\n\n- item **forte**\n\n1. passo'} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Título' })).toBeInTheDocument();
    expect(screen.getByText('forte').tagName).toBe('STRONG');
    expect(screen.getAllByRole('list')).toHaveLength(2);
  });

  it('não injeta HTML bruto retornado pela API', () => {
    const { container } = render(
      <MarkdownContent content={'Olá <img src=x onerror="alert(1)"> <script>alert(1)</script>'} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.innerHTML).not.toContain('onerror');
  });

  it('neutraliza links javascript: e abre externos com noopener noreferrer', () => {
    render(<MarkdownContent content={'[mau](javascript:alert(1)) e [bom](https://a.org)'} />);
    expect(screen.queryByRole('link', { name: 'mau' })).toBeNull();
    const good = screen.getByRole('link', { name: /bom/ });
    expect(good).toHaveAttribute('target', '_blank');
    expect(good).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('remove imagens em Markdown', () => {
    const { container } = render(
      <MarkdownContent content={'![rastreador](https://evil.example/p.gif)'} />,
    );
    expect(container.querySelector('img')).toBeNull();
  });

  it('converte alertas no formato > [!WARNING]', () => {
    render(<MarkdownContent content={'> [!CAUTION]\n> Ligue 192 agora.'} />);
    const alert = screen.getByRole('note', { name: 'Urgência' });
    expect(alert).toHaveTextContent('Ligue 192 agora.');
    expect(alert).toHaveTextContent('Urgência: procure ajuda agora');
    expect(alert).not.toHaveTextContent('Urgência: Urgência');
    expect(screen.getByRole('link', { name: /Ligar para o SAMU/ })).toHaveAttribute(
      'href',
      'tel:192',
    );
  });
});
