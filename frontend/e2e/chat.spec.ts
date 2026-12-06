import { expect, test, type Page } from '@playwright/test';

function collectProblems(page: Page) {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') problems.push(msg.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
}

/** A nota de esclarecimento abre sozinha na primeira visita e cobre a tela até ser lida. */
async function dismissDisclaimer(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Nota de esclarecimento' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Li e entendi' }).click();
  await expect(dialog).toBeHidden();
}

async function openDrawerIfMobile(page: Page) {
  const menu = page.getByRole('button', { name: 'Abrir conversas' });
  if (await menu.isVisible()) await menu.click();
}

test('fluxo principal: perguntar, receber resposta, persistir e apagar', async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto('/');
  await dismissDisclaimer(page);

  await expect(page.getByRole('heading', { name: 'Como podemos ajudar você?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Preciso de ajuda urgente' })).toBeVisible();
  await page.getByRole('button', { name: 'Entendi' }).click();

  const input = page.getByRole('textbox', { name: 'Sua mensagem' });
  await input.fill('Misturar álcool com GHB é perigoso?');
  await input.press('Enter');

  await expect(page.getByRole('button', { name: 'Interromper resposta' })).toBeVisible();
  await expect(page.getByText(/Sim\. Misturar álcool com GHB aumenta muito o risco/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copiar resposta' })).toBeVisible({
    timeout: 10_000,
  });

  // Persistência após recarregar (a nota de esclarecimento não volta).
  await page.reload();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText(/Sim\. Misturar álcool com GHB aumenta muito o risco/)).toBeVisible();

  await openDrawerIfMobile(page);
  await page.getByRole('button', { name: 'Apagar todas as conversas' }).click();
  await page.getByRole('button', { name: 'Apagar tudo' }).click();
  await expect(page.getByRole('heading', { name: 'Como podemos ajudar você?' })).toBeVisible();

  // Sem violações de CSP nem erros no console.
  expect(problems).toEqual([]);
});

test('mensagem possivelmente urgente mostra os contatos antes da resposta', async ({ page }) => {
  await page.goto('/');
  await dismissDisclaimer(page);
  const input = page.getByRole('textbox', { name: 'Sua mensagem' });
  await input.fill('Meu amigo não está respondendo. O que faço?');
  await input.press('Enter');
  const panel = page.getByRole('region', { name: /esta situação pode necessitar de atendimento imediato/ });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('link', { name: /SAMU/ })).toHaveAttribute('href', 'tel:192');
});

test('sem rolagem horizontal e diálogo de urgência dentro da viewport', async ({ page }) => {
  await page.goto('/');
  await dismissDisclaimer(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // O estado inicial cabe em uma tela, sem rolagem vertical.
  const verticalOverflow = await page
    .locator('main > div')
    .nth(0)
    .evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(verticalOverflow).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Preciso de ajuda urgente' }).click();
  const dialog = page.getByRole('dialog', { name: 'Precisa de ajuda agora?' });
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
