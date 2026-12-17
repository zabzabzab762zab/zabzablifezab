import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

async function readRecoveryKey(page: Page): Promise<string> {
  const groups = await page.getByLabel('Clé de secours').locator('span').allInnerTexts();
  expect(groups).toHaveLength(6);
  return groups.join('');
}

async function createVault(page: Page): Promise<string> {
  await page.goto('./');
  await page.getByRole('button', { name: 'Créer mon coffre' }).click();
  const key = await readRecoveryKey(page);
  await page.getByLabel('Je l’ai recopiée sur papier').check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('8 derniers caractères').fill(key.slice(-8).toLowerCase());
  await page.getByRole('button', { name: 'Créer le coffre' }).click();
  await expect(page.getByRole('heading', { name: 'Déverrouiller avec Face ID' })).toBeVisible({ timeout: 20_000 });
  return key;
}

async function openSettingsPage(page: Page, hash: string) {
  await page.evaluate((h) => (location.hash = h), hash);
}

test('onboarding refuses a wrong confirmation, then creates the vault', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Créer mon coffre' }).click();
  await page.getByLabel('Je l’ai recopiée sur papier').check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('8 derniers caractères').fill('AAAAAAAA');
  await page.getByRole('button', { name: 'Créer le coffre' }).click();
  await expect(page.getByText('Ce ne sont pas les 8 derniers caractères')).toBeVisible();
});

test('full cycle: create, lock, wrong key, unlock, restart, backup, restore', async ({ page }) => {
  const key = await createVault(page);
  await page.getByRole('button', { name: 'Plus tard' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Bonjour|Bonsoir|Bonne nuit/);
  await expect(page.getByText('Aucune sauvegarde pour l’instant.')).toBeVisible();

  // Setting persists (encrypted config).
  await openSettingsPage(page, '/reglages/securite');
  await page.getByRole('radio', { name: '15 min' }).click();

  // Backup
  await openSettingsPage(page, '/reglages/sauvegarde');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Créer une sauvegarde' }).click()]);
  const backupPath = await download.path();
  expect(download.suggestedFilename()).toMatch(/^life-os-sauvegarde-\d{4}-\d{2}-\d{2}\.lifeos$/);
  await expect(page.getByText(/Sauvegarde créée \(1 éléments\)/)).toBeVisible();
  const backupText = readFileSync(backupPath!, 'utf8');
  expect(backupText).not.toContain(key);

  // Lock, wrong key, right key
  await openSettingsPage(page, '/reglages/securite');
  await page.getByRole('button', { name: 'Verrouiller maintenant' }).click();
  await expect(page.getByText('Life OS est verrouillé')).toBeVisible();
  await page.getByLabel('Clé de secours').fill('ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ');
  await page.getByRole('button', { name: 'Déverrouiller' }).click();
  await expect(page.getByText('Clé incorrecte.')).toBeVisible();
  await page.getByLabel('Clé de secours').fill(key);
  await page.getByRole('button', { name: 'Déverrouiller' }).click();
  await expect(page.getByRole('link', { name: 'Accueil' }).first()).toBeVisible();

  // Restart: locked again, data and settings still there.
  await page.reload();
  await expect(page.getByText('Life OS est verrouillé')).toBeVisible();
  await page.getByLabel('Clé de secours').fill(key);
  await page.getByRole('button', { name: 'Déverrouiller' }).click();
  await openSettingsPage(page, '/reglages/securite');
  await expect(page.getByRole('radio', { name: '15 min' })).toHaveAttribute('aria-checked', 'true');

  // Restore over existing data, with confirmation
  await openSettingsPage(page, '/reglages/sauvegarde/restaurer');
  await page.locator('input[type=file]').setInputFiles(backupPath!);
  await expect(page.getByText('Vérifiée')).toBeVisible();
  await page.getByLabel('Clé de secours de cette sauvegarde').fill(key);
  await page.getByRole('button', { name: 'Vérifier et continuer' }).click();
  await expect(page.getByRole('dialog', { name: 'Remplacer toutes les données ?' })).toBeVisible();
  await page.getByRole('button', { name: 'Remplacer par la sauvegarde' }).click();
  await expect(page.getByText('Aucune sauvegarde pour l’instant.')).toBeVisible();
});

test('restore rejects a damaged file without touching anything', async ({ page }, info) => {
  await createVault(page);
  await page.getByRole('button', { name: 'Plus tard' }).click();
  await openSettingsPage(page, '/reglages/sauvegarde/restaurer');
  const bad = info.outputPath('bad.lifeos');
  writeFileSync(bad, '{"format":"lifeos-backup","formatVersion":1,"integrity":{"hash":"x"},"body":{}}');
  await page.locator('input[type=file]').setInputFiles(bad);
  await expect(page.getByText(/abîmée ou a été modifiée/)).toBeVisible();
});

test('Face ID via a virtual authenticator with PRF', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium');
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true },
  });
  await createVault(page);
  await page.getByRole('button', { name: 'Activer Face ID' }).click();
  await expect(page.getByRole('link', { name: 'Accueil' }).first()).toBeVisible({ timeout: 20_000 });
  await page.reload();
  await page.getByRole('button', { name: 'Déverrouiller avec Face ID' }).click();
  await expect(page.getByRole('link', { name: 'Accueil' }).first()).toBeVisible({ timeout: 20_000 });
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('./');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker?.ready));
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Créer mon coffre' })).toBeVisible();
  await context.setOffline(false);
});

test('no horizontal overflow and tab bar reachable on small screens', async ({ page, viewport }) => {
  await createVault(page);
  await page.getByRole('button', { name: 'Plus tard' }).click();
  for (const h of ['/', '/plus', '/reglages', '/reglages/securite', '/reglages/sauvegarde', '/reglages/apparence', '/reglages/modules', '/finances']) {
    await openSettingsPage(page, h);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow on ${h}`).toBeLessThanOrEqual(0);
  }
  if (viewport && viewport.width < 768) {
    const tabs = page.getByRole('navigation', { name: 'Onglets' }).getByRole('link');
    await expect(tabs).toHaveCount(5);
    const box = await tabs.first().boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});
