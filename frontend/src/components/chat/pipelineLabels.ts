/** Rótulos em pt-BR para o rastro do pipeline (painel "Ver etapas" e modo apresentação). */

export const ROUTES: Record<string, string> = {
  in_scope: 'dentro do tema',
  chitchat: 'conversa social',
  off_topic: 'fora do tema',
  injection: 'tentativa de mudar as regras',
  harmful_intent: 'intenção de causar dano',
};

export const PATHS: Record<string, string> = {
  answer: 'Resposta gerada e aprovada',
  fixed_reply: 'Resposta fixa (pré-escrita)',
  no_hits: 'Sem informação no material',
  fallback: 'Resposta de segurança (fallback)',
};

export const REASONS: Record<string, string> = {
  chitchat: 'conversa social',
  off_topic: 'fora do tema',
  injection: 'tentativa de mudar as regras',
  harmful_intent: 'intenção de causar dano',
  weak_retrieval: 'a busca não achou nada sobre o tema',
  empty_context: 'nenhum trecho disponível para este perfil',
  not_in_material: 'o modelo indicou que os trechos não respondem',
  retrieval_error: 'erro na busca',
  generation_error: 'erro ou tempo esgotado na geração',
  check_error: 'erro ou tempo esgotado na verificação (falha fechada)',
  check_failed: 'reprovada na verificação duas vezes',
  no_time_to_regenerate: 'reprovada e sem tempo para gerar de novo',
  internal_error: 'erro interno',
};

export const URGENCY: Record<string, string> = {
  none: 'nenhuma',
  medical: 'médica',
  emotional: 'emocional',
};

export const LEVELS: Record<string, string> = {
  normal: 'normal',
  attention: 'atenção',
  urgent: 'urgente',
};

export const COVERAGE: Record<string, string> = {
  full: 'completa',
  partial: 'parcial',
  none: 'nenhuma',
};

export const ms = (v?: number) =>
  v === undefined ? '—' : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`;

export const tokens = ([i, o]: [number, number]) =>
  `${i.toLocaleString('pt-BR')} → ${o.toLocaleString('pt-BR')} tokens`;
