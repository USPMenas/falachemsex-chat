/**
 * Documentos da base de conhecimento (pasta `knowledge/`, arquivos .md com front matter).
 * Para incluir um documento aprovado, basta salvar um novo .md na pasta.
 */
export interface KnowledgeDocument {
  id: string;
  title: string;
  source?: string;
  url?: string;
  year?: number;
  reviewedAt?: string;
  body: string;
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

export function parseDocument(id: string, raw: string): KnowledgeDocument {
  const match = FRONT_MATTER.exec(raw);
  const meta: Record<string, string> = {};
  if (match) {
    for (const line of match[1]!.split(/\r?\n/)) {
      const sep = line.indexOf(':');
      if (sep > 0) meta[line.slice(0, sep).trim()] = line.slice(sep + 1).trim();
    }
  }
  const body = match ? raw.slice(match[0].length) : raw;
  const year = Number(meta.year);
  return {
    id,
    title: meta.title || id,
    source: meta.source || undefined,
    url: meta.url || undefined,
    year: Number.isInteger(year) ? year : undefined,
    reviewedAt: meta.reviewedAt || undefined,
    body: body.trim(),
  };
}

/** Carrega todos os .md de `knowledge/` (empacotados pelo Vite, apenas em desenvolvimento). */
export function loadKnowledgeDocuments(): KnowledgeDocument[] {
  const files = import.meta.glob(['/knowledge/*.md', '!/knowledge/README.md'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  return Object.entries(files)
    .map(([path, raw]) => parseDocument(path.replace(/^.*\/|\.md$/g, ''), raw))
    .sort((a, b) => a.id.localeCompare(b.id));
}
