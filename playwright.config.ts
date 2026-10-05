import { defineConfig, devices } from '@playwright/test';

/**
 * Testes end-to-end contra o build de produção (com a CSP ativa).
 * Por padrão usa o Microsoft Edge instalado no sistema (`channel: 'msedge'`), sem baixar navegadores.
 * Em CI, defina PW_CHANNEL=chromium após `npx playwright install chromium`.
 */
const channel = process.env.PW_CHANNEL ?? 'msedge';
const browser = channel === 'chromium' ? {} : { channel };

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], ...browser, viewport: { width: 1280, height: 720 } },
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'], ...browser, viewport: { width: 375, height: 812 } },
    },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
