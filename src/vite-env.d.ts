/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL do backend RAG (produção). */
  readonly VITE_API_BASE_URL?: string;
  /** Proibida (a chave iria para o navegador). Use OPENAI_API_KEY; o build falha se existir. */
  readonly VITE_OPENAI_API_KEY?: never;
  readonly VITE_OPENAI_MODEL?: string;
  readonly VITE_OPENAI_EMBEDDING_MODEL?: string;
}

/** Caminho do proxy local da OpenAI quando OPENAI_API_KEY existe em `npm run dev`; senão "". */
declare const __OPENAI_DEV_PROXY__: string;

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
