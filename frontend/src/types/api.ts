import type { Language } from '../i18n/languages';
import type { Citation, ContentBlock, PipelineDebug, SafetyLevel, UserProfile } from './chat';

/** Corpo de POST /api/v1/chat. */
export interface ChatRequest {
  conversationId: string;
  message: string;
  profile: UserProfile;
  /** Idioma escolhido na interface: o backend responde nele. */
  language: Language;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}

/** Resposta de POST /api/v1/chat. `blocks` é uma extensão opcional ao contrato mínimo. */
export interface ChatResponse {
  messageId: string;
  content: string;
  citations: Citation[];
  safetyLevel: SafetyLevel;
  reviewedAt?: string;
  blocks?: ContentBlock[];
  /** Só com APP_ENV=dev no backend: as etapas do pipeline. */
  debug?: PipelineDebug;
}

export interface SendOptions {
  signal?: AbortSignal;
}

export interface ChatService {
  /** Identifica se perguntas saem do navegador. Usado para o texto de privacidade. */
  /**
   * mock: respostas simuladas, nada sai do navegador.
   * api: backend do FalaChemsex (produção).
   * direct: desenvolvimento local, RAG no navegador chamando a OpenAI diretamente.
   */
  readonly mode: 'mock' | 'api' | 'direct';
  sendMessage(request: ChatRequest, options?: SendOptions): Promise<ChatResponse>;
}

export type ChatErrorKind =
  | 'aborted'
  | 'timeout'
  | 'network'
  | 'client'
  | 'rate-limit'
  | 'server'
  | 'invalid-response'
  | 'config';
