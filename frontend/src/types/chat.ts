import type { Language } from '../i18n/languages';

/** Perfil de linguagem escolhido por quem conversa. Afeta vocabulário e profundidade, nunca fatos ou alertas. */
export type UserProfile = 'user' | 'health-professional';

export type ChatRole = 'user' | 'assistant';

export type SafetyLevel = 'normal' | 'attention' | 'urgent';

export type MessageStatus = 'pending' | 'streaming' | 'complete' | 'error' | 'stopped';

export interface Citation {
  id: string;
  title: string;
  authors?: string[];
  year?: number;
  /** Periódico, instituição ou coleção (ex.: "Ministério da Saúde (Brasil)"). */
  publisher?: string;
  url?: string;
  documentId?: string;
  chunkId?: string;
  /** O trecho que o modelo leu desta fonte (Markdown, já filtrado para o perfil). */
  excerpt?: string;
  /** Verdadeiro para referências de demonstração (mock). Remover quando o RAG estiver conectado. */
  illustrative?: boolean;
}

export type LinkTone = 'sky' | 'lilac' | 'sun' | 'rose';

export interface ContentLink {
  label: string;
  href: string;
  tone?: LinkTone;
}

/**
 * Blocos estruturados de resposta. São opcionais: o backend pode enviar apenas `content`
 * (Markdown) e a interface o renderiza com segurança. Quando presentes, os blocos têm prioridade
 * na exibição porque permitem alertas e passos com semântica explícita.
 */
export type ContentBlock =
  | { type: 'summary'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'heading'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'steps'; items: string[] }
  | {
      type: 'alert';
      level: 'info' | 'attention' | 'urgent';
      title: string;
      text?: string;
      items?: string[];
    }
  | { type: 'details'; title: string; items: string[] }
  | { type: 'links'; items: ContentLink[] };

/**
 * Rastro do pipeline do backend (só com APP_ENV=dev). Mostrado no painel "Ver etapas";
 * fica apenas na memória, nunca é salvo no navegador.
 */
export interface PipelineDebug {
  /** answer | fixed_reply | no_hits | fallback */
  path: string;
  reason: string;
  errorKind?: string;
  totalMs?: number;
  /** A pergunta e o perfil, para o modo apresentação. */
  question?: string;
  profile?: string;
  /** Idioma em que a resposta foi pedida. */
  language?: string;
  stagesMs: Record<string, number>;
  guardrail?: {
    route: string;
    urgent: string[];
    rulesUrgency: string;
    safetyFloor: string;
    reasonCode: string;
    classifierOk: boolean;
    searchQuery: string;
    /** Padrão de urgência que casou (regras determinísticas). */
    rulesPattern?: string;
    /** Todas as regras de urgência, com um exemplo em linguagem simples de cada uma. */
    /** `language`: o idioma da regra (todas rodam em toda mensagem). */
    rulesCatalog: Array<{ urgency: string; pattern: string; example: string; language?: string }>;
    /** Resposta crua do classificador. */
    classifierOutput?: {
      route: string;
      urgency: string;
      attention: boolean;
      searchQuery: string;
      reasonCode: string;
    };
    model?: string;
    ms?: number;
  };
  retrieval?: {
    bestSimilarity: number;
    weak: boolean;
    hits: Array<{
      id: string;
      score: number;
      similarity: number;
      /** Posição em cada ranking (1 = primeiro); ausente = não apareceu nele. */
      ranks: { vector?: number; text?: number; substance?: number };
    }>;
    context: Array<{
      id: string;
      chunks: string[];
      expanded: boolean;
      title?: string;
      document?: string;
      chars?: number;
      /** O texto (Markdown) que o modelo lê como S1…Sn. */
      text?: string;
    }>;
    substances: { strong: string[]; slang: string[] };
  };
  generation: Array<{
    model: string;
    safetyLevel: string;
    sourceIds: string[];
    coverage: string;
    tokens: [number, number];
    attempt: number;
    /** O rascunho que o modelo escreveu (inclusive os reprovados). */
    content: string;
    /** Problemas apontados na tentativa anterior, enviados para a reescrita. */
    feedback: string[];
    prompt: Array<{ role: string; content: string }>;
    ms?: number;
  }>;
  check: Array<{
    attempt: number;
    repairs: string[];
    codeFailures: string[];
    /** pass | fail | error; ausente quando a verificação em código já reprovou. */
    judge?: string;
    /** Modelo que fez o papel de juiz nesta tentativa. */
    model?: string;
    rules: string[];
    claims?: number;
    raiseTo?: string;
    violations: Array<{ rule: string; quote: string }>;
    unsupported: string[];
    ms?: number;
    /** Texto depois das correções em código (só quando houve correção). */
    repairedContent?: string;
    /** Todas as perguntas do checklist do juiz, com a resposta. */
    checklist: Array<{ id: string; question: string; violation: boolean; quote: string }>;
    /** Cada afirmação da resposta e o trecho que a sustenta (S1…, allowlist, question ou unsupported). */
    claimList: Array<{ claim: string; support: string }>;
  }>;
  usage: Array<{ stage: string; model: string; tokens: [number, number] }>;
}

export interface Message {
  id: string;
  role: ChatRole;
  /** Texto da mensagem. Para o assistente, Markdown (sem HTML) — usado para copiar e para o histórico. */
  content: string;
  /** Perfil vigente quando a resposta foi pedida. */
  profile?: UserProfile;
  createdAt: string;
  status?: MessageStatus;
  citations?: Citation[];
  safetyLevel?: SafetyLevel;
  blocks?: ContentBlock[];
  /** Data ISO (AAAA-MM-DD) da última revisão do conteúdo-base. */
  reviewedAt?: string;
  /** Avaliação local "Esta resposta foi útil?". Não é enviada a lugar nenhum nesta versão. */
  feedback?: 'up' | 'down' | null;
  /** Mensagem amigável exibida quando status === 'error'. */
  errorMessage?: string;
  /** Rastro do pipeline (modo dev do backend). Fica no sessionStorage, fora do histórico. */
  debug?: PipelineDebug;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Preferences {
  profile: UserProfile;
  /** Idioma da interface e das respostas, escolhido pela pessoa. */
  language: Language;
  theme: ThemePreference;
  /** 0 = 100%, 1 = 112,5%, 2 = 125%, 3 = 137,5% (mesma escala do protótipo). */
  fontScale: 0 | 1 | 2 | 3;
  highContrast: boolean;
}
