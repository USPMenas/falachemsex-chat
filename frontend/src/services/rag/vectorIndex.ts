import type { Chunk } from './chunking';

export interface IndexedChunk extends Chunk {
  embedding: number[];
}

export interface ScoredChunk extends IndexedChunk {
  score: number;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

/** Busca exata (força bruta): suficiente para centenas/milhares de trechos no navegador. */
export function searchIndex(
  index: IndexedChunk[],
  query: number[],
  options: { topK: number; minScore: number },
): ScoredChunk[] {
  return index
    .map((chunk) => ({ ...chunk, score: cosineSimilarity(chunk.embedding, query) }))
    .filter((chunk) => chunk.score >= options.minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, options.topK);
}
