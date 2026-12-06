import type { ChatRequest } from '../../types/api';
import type { SafetyLevel, UserProfile } from '../../types/chat';
import type { ScoredChunk } from './vectorIndex';

/**
 * Instruções do assistente no RAG de desenvolvimento (só no navegador, com VITE_DEV_RAG). É uma
 * versão simplificada: as instruções de produção, revisadas com a equipe de enfermagem, ficam em
 * backend/config/prompts/.
 * O perfil muda tom e profundidade, nunca fatos, alertas ou critérios de segurança.
 */
const PROFILE_STYLE: Record<UserProfile, string> = {
  user: 'A pessoa escolheu o perfil "Público geral": use frases curtas, linguagem simples e direta, sem termos técnicos (ou explique-os), e passos práticos.',
  'health-professional':
    'A pessoa escolheu o perfil "Profissional da saúde": use linguagem técnica, síntese clínica, critérios de avaliação e encaminhamento na rede (SUS, CAPS AD, SAE/CTA, SAMU).',
};

export function buildSystemPrompt(profile: UserProfile): string {
  return [
    'Você é o FalaChemsex Chat, assistente educativo do projeto FalaChemsex (Universidade de São Paulo) sobre chemsex, substâncias, interações, redução de danos, prevenção combinada de ISTs e situações de urgência.',
    'Princípios: cuidado sem julgamento, respeito à autonomia, redução de danos, linguagem inclusiva, português do Brasil.',
    'Regras obrigatórias:',
    '1. Responda SOMENTE com base nos TRECHOS DA BASE fornecidos. Se eles não forem suficientes, diga claramente que não encontrou essa informação na base do FalaChemsex e sugira procurar um serviço de saúde. Não invente dados, doses ou referências.',
    '2. Não incentive o consumo de substâncias, não faça diagnóstico, não prescreva medicamentos nem doses e não substitua atendimento profissional.',
    '3. Se a mensagem sugerir risco imediato (pessoa inconsciente, que não responde, com dificuldade para respirar, convulsão, dor no peito, coloração azulada, ideação suicida), comece orientando a ligar 192 (SAMU) e use safetyLevel "urgent". Para sofrimento emocional, cite também o CVV (188).',
    '4. Você não acompanha a situação em tempo real e não conhece o estado real de ninguém; não afirme o contrário.',
    PROFILE_STYLE[profile],
    'Formato de "content": Markdown sem HTML. Pode usar títulos com ###, listas, passos numerados e alertas no formato "> [!CAUTION]" (urgência) ou "> [!WARNING]" (atenção). Não escreva lista de referências no texto.',
    'safetyLevel: "urgent" para risco imediato; "attention" quando há riscos relevantes (misturas perigosas, exposição recente a IST, abstinência); "normal" nos demais casos.',
    'sourceIds: identificadores (ex.: "S2") dos trechos efetivamente usados. Lista vazia se nenhum trecho foi usado.',
  ].join('\n');
}

export function buildContext(hits: ScoredChunk[]): string {
  if (!hits.length) return 'TRECHOS DA BASE: nenhum trecho relevante encontrado.';
  return [
    'TRECHOS DA BASE:',
    ...hits.map((hit, i) => `[S${i + 1}] (${hit.heading})\n${hit.text}`),
  ].join('\n\n');
}

export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    content: { type: 'string' },
    safetyLevel: { type: 'string', enum: ['normal', 'attention', 'urgent'] },
    sourceIds: { type: 'array', items: { type: 'string' } },
  },
  required: ['content', 'safetyLevel', 'sourceIds'],
  additionalProperties: false,
} as const;

/** Corpo da chamada POST /v1/responses. */
export function buildResponsesRequest(
  model: string,
  request: ChatRequest,
  hits: ScoredChunk[],
): Record<string, unknown> {
  return {
    model,
    store: false,
    input: [
      { role: 'system', content: buildSystemPrompt(request.profile) },
      ...request.history.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: `${buildContext(hits)}\n\nPERGUNTA: ${request.message}` },
    ],
    text: {
      format: {
        type: 'json_schema',
        name: 'falachemsex_resposta',
        strict: true,
        schema: RESPONSE_SCHEMA,
      },
    },
  };
}

export interface ModelOutput {
  content: string;
  safetyLevel: SafetyLevel;
  sourceIds: string[];
}

export function parseModelOutput(text: string): ModelOutput | null {
  try {
    const value = JSON.parse(text) as Partial<ModelOutput>;
    if (typeof value.content !== 'string' || !value.content.trim()) return null;
    const safetyLevel =
      (['normal', 'attention', 'urgent'] as const).find((l) => l === value.safetyLevel) ??
      'attention';
    const sourceIds = Array.isArray(value.sourceIds)
      ? value.sourceIds.filter((s) => typeof s === 'string')
      : [];
    return { content: value.content, safetyLevel, sourceIds };
  } catch {
    return null;
  }
}
