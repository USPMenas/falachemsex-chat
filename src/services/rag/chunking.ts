import type { KnowledgeDocument } from './documents';

export interface Chunk {
  /** `${documentId}#${n}` */
  id: string;
  documentId: string;
  /** Caminho de títulos (ex.: "GHB/GBL e álcool › Linguagem para profissionais") para dar contexto. */
  heading: string;
  text: string;
}

export interface ChunkOptions {
  /** Tamanho alvo em caracteres (~250 tokens por 1000 caracteres em português). */
  maxChars: number;
}

/**
 * Divide o documento por seções (## e ###) e depois por parágrafos, sem quebrar parágrafos
 * no meio. Cada trecho leva o caminho de títulos, o que melhora a recuperação.
 */
export function chunkDocument(
  doc: KnowledgeDocument,
  options: ChunkOptions = { maxChars: 1200 },
): Chunk[] {
  const chunks: Chunk[] = [];
  const headings: string[] = [doc.title];
  let buffer: string[] = [];

  const flush = () => {
    const text = buffer.join('\n\n').trim();
    if (text) {
      chunks.push({
        id: `${doc.id}#${chunks.length + 1}`,
        documentId: doc.id,
        heading: headings.filter(Boolean).join(' › '),
        text,
      });
    }
    buffer = [];
  };

  for (const block of doc.body.split(/\n\s*\n/)) {
    const [firstLine = '', ...rest] = block.trim().split('\n');
    // Título na primeira linha do bloco (com ou sem texto logo abaixo dele).
    const heading = /^(#{1,3})\s+(.*)$/.exec(firstLine);
    if (heading) {
      const level = heading[1]!.length;
      if (level > 1) {
        flush();
        headings.length = level; // nível 2 → [titulo, h2]; nível 3 → [titulo, h2, h3]
        headings[level - 1] = heading[2]!.trim();
      } // nível 1: título do documento, já em `doc.title`
    }
    const trimmed = (heading ? rest.join('\n') : block).trim();
    if (!trimmed) continue;
    const size = buffer.reduce((sum, b) => sum + b.length, 0);
    if (size + trimmed.length > options.maxChars && buffer.length) flush();
    buffer.push(trimmed);
  }
  flush();
  return chunks;
}
