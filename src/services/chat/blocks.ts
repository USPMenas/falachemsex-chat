import type { ContentBlock } from '../../types/chat';

const ALERT_PREFIX = { info: 'Informação', attention: 'Atenção', urgent: 'Urgência' } as const;

/** Converte blocos em Markdown (sem HTML). Usado para `content`, cópia e histórico. */
export function blocksToMarkdown(blocks: ContentBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'summary':
        case 'paragraph':
          return block.text;
        case 'heading':
          return `### ${block.text}`;
        case 'list':
          return block.items.map((item) => `- ${item}`).join('\n');
        case 'steps':
          return block.items.map((item, i) => `${i + 1}. ${item}`).join('\n');
        case 'alert': {
          const lines = [`**${ALERT_PREFIX[block.level]}: ${block.title}**`];
          if (block.text) lines.push(block.text);
          if (block.items?.length) lines.push(block.items.map((item) => `- ${item}`).join('\n'));
          return lines.map((line) => line.replace(/^/gm, '> ')).join('\n>\n');
        }
        case 'details':
          return [`**${block.title}**`, block.items.map((item) => `- ${item}`).join('\n')].join(
            '\n',
          );
        case 'links':
          return (
            'Leia mais: ' + block.items.map((link) => `[${link.label}](${link.href})`).join(', ')
          );
      }
    })
    .join('\n\n');
}

/** Texto simples para a área de transferência. */
export function blocksToPlainText(blocks: ContentBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'summary':
        case 'paragraph':
        case 'heading':
          return block.text;
        case 'list':
          return block.items.map((item) => `• ${item}`).join('\n');
        case 'steps':
          return block.items.map((item, i) => `${i + 1}. ${item}`).join('\n');
        case 'alert':
          return [
            `${ALERT_PREFIX[block.level]}: ${block.title}`,
            block.text,
            ...(block.items ?? []).map((item) => `• ${item}`),
          ]
            .filter(Boolean)
            .join('\n');
        case 'details':
          return [block.title, ...block.items.map((item) => `• ${item}`)].join('\n');
        case 'links':
          return (
            'Leia mais: ' + block.items.map((link) => `${link.label} (${link.href})`).join(', ')
          );
      }
    })
    .join('\n\n');
}
