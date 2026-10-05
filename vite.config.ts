/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { buildCsp } from './csp.ts';

/** Injeta a CSP somente no build: o servidor de desenvolvimento usa scripts inline (HMR). */
function cspPlugin(apiBaseUrl: string | undefined): Plugin {
  return {
    name: 'falachemsex-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const meta = `<meta http-equiv="Content-Security-Policy" content="${buildCsp(apiBaseUrl)}" />`;
      return html.replace('<!-- CSP -->', meta);
    },
  };
}

/** Caminho do proxy local para a OpenAI (somente `npm run dev`). */
const OPENAI_PROXY_PATH = '/openai-dev';

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // Sem prefixo VITE_: esta variável NUNCA é exposta ao código do navegador.
  const openAiKey = loadEnv(mode, process.cwd(), '').OPENAI_API_KEY?.trim();
  const devProxy = command === 'serve' && mode !== 'test' && Boolean(openAiKey);
  if (env.VITE_OPENAI_API_KEY) {
    throw new Error(
      '[falachemsex] Não use VITE_OPENAI_API_KEY (iria para o navegador). Renomeie para OPENAI_API_KEY no .env.local.',
    );
  }
  return {
    plugins: [react(), cspPlugin(env.VITE_API_BASE_URL)],
    define: {
      // Liga o RAG local apenas quando o proxy de desenvolvimento existe.
      __OPENAI_DEV_PROXY__: JSON.stringify(devProxy ? OPENAI_PROXY_PATH : ''),
    },
    server: devProxy
      ? {
          proxy: {
            // O servidor de desenvolvimento (Node, na sua máquina) acrescenta a chave e repassa
            // para a OpenAI. O navegador nunca vê a chave.
            [OPENAI_PROXY_PATH]: {
              target: 'https://api.openai.com',
              changeOrigin: true,
              rewrite: (path: string) => path.replace(OPENAI_PROXY_PATH, '/v1'),
              headers: { Authorization: `Bearer ${openAiKey}` },
            },
          },
        }
      : undefined,
    build: { sourcemap: false },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: { modules: { classNameStrategy: 'non-scoped' } },
      restoreMocks: true,
    },
  };
});
