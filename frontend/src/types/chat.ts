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
  theme: ThemePreference;
  /** 0 = 100%, 1 = 112,5%, 2 = 125%, 3 = 137,5% (mesma escala do protótipo). */
  fontScale: 0 | 1 | 2 | 3;
  highContrast: boolean;
}
