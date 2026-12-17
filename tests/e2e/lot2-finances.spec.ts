import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/* Synthetic Revolut export, dated around "today" so the current pay period has data. Invented values only. */
function day(offset: number, time = '12:00:00') {
  const d = new Date(Date.now() + offset * 86_400_000);
  return `${d.toISOString().slice(0, 10)} ${time}`;
}
function statement(): string {
  const H = 'Type,Produit,Date de début,Date de fin,Description,Montant,Frais,Devise,État,Solde';
  const row = (type: string, product: string, date: string, desc: string, amount: string, state = 'TERMINÉ', fee = '0.00') =>
    `${type},${product},${date},${state === 'TERMINÉ' ? date : ''},"${desc}",${amount},${fee},EUR,${state},${state === 'TERMINÉ' ? '100.00' : ''}`;
  return [
    H,
    row('Ajout de fonds', 'Valeur actuelle', day(-40), 'Paiement envoyé par EMPLOYEUR TEST', '800.00'),
    row('Ajout de fonds', 'Valeur actuelle', day(-5), 'Paiement envoyé par EMPLOYEUR TEST', '850.00'),
    row('Virement', 'Valeur actuelle', day(-4), 'Sur la Pocket EUR LOYER depuis EUR', '-500.00'),
    row('Virement', 'Épargne', day(-4), 'Sur la Pocket EUR LOYER depuis EUR', '500.00'),
    row('Paiement par carte', 'Valeur actuelle', day(-3), 'Supermarché Test', '-42.10'),
    row('Paiement par carte', 'Valeur actuelle', day(-2), 'Boutique Inconnue', '-19.90'),
    row('Paiement par carte', 'Valeur actuelle', day(-1), 'Boutique Inconnue', '-5.00'),
    row('Paiement par carte', 'Valeur actuelle', day(-1, '18:00:00'), 'Magasin Annulé', '-30.00', 'RENVOYÉ'),
    row('Paiement par carte', 'Valeur actuelle', day(0, '08:00:00'), 'Abonnement Test', '-9.99', 'EN ATTENTE'),
  ].join('\n');
}

async function unlockedVault(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Créer mon coffre' }).click();
  const groups = await page.getByLabel('Clé de secours').locator('span').allInnerTexts();
  const key = groups.join('');
  await page.getByLabel('Je l’ai recopiée sur papier').check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('8 derniers caractères').fill(key.slice(-8));
  await page.getByRole('button', { name: 'Créer le coffre' }).click();
  await page.getByRole('button', { name: 'Plus tard' }).click({ timeout: 20_000 });
  return key;
}
const go = (page: Page, hash: string) => page.evaluate((h) => (location.hash = h), hash);

test('import Revolut, categorise, remaining-to-spend, persistence after lock', async ({ page }) => {
  const key = await unlockedVault(page);
  await expect(page.getByText('Importe ton relevé Revolut pour commencer')).toBeVisible();

  await go(page, '/finances/import');
  await page.locator('input[type=file]').setInputFiles({ name: 'releve.csv', mimeType: 'text/csv', buffer: Buffer.from(statement()) });
  await expect(page.getByRole('heading', { name: 'Aperçu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Importer 8 opérations' })).toBeVisible();
  await page.getByRole('button', { name: 'Importer 8 opérations' }).click();
  await expect(page.getByText('8 opérations ajoutées, 0 mises à jour.')).toBeVisible();

  // Import again: everything recognised as duplicates.
  await page.locator('input[type=file]').setInputFiles({ name: 'releve.csv', mimeType: 'text/csv', buffer: Buffer.from(statement()) });
  await expect(page.getByRole('button', { name: 'Importer 0 opérations' })).toBeDisabled();
  await page.getByRole('button', { name: 'Annuler' }).click();

  // One gesture categorises both "Boutique Inconnue" payments and creates a rule; salary too.
  await page.getByLabel('Catégorie pour Boutique Inconnue').selectOption({ label: 'Shopping' });
  await expect(page.getByLabel('Catégorie pour Boutique Inconnue')).toHaveCount(0);
  await page.getByLabel(/Catégorie pour Paiement envoyé par EMPLOYEUR TEST/).selectOption({ label: 'Salaire' });

  await go(page, '/finances');
  await expect(page.getByTestId('per-day')).toBeVisible();
  await page.getByRole('button', { name: 'Voir le calcul' }).click();
  await expect(page.getByText('Les virements entre tes comptes et poches ne comptent pas.')).toBeVisible();
  // 850 received − (42.10 + 19.90 + 5.00 + 9.99 pending) spent = 773.01 € left.
  await expect(page.locator('dl').getByText('773,01', { exact: false })).toBeVisible();

  // Manual expense.
  await page.getByRole('button', { name: 'Ajouter une opération' }).click();
  await page.getByLabel('Montant').fill('3,50');
  await page.getByLabel('Description').fill('Café test');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await go(page, '/finances/transactions');
  await page.getByLabel('Rechercher').fill('cafe');
  await expect(page.getByText('Café test')).toBeVisible();

  // Budget + fixed charge + calendar export.
  await go(page, '/finances/budgets');
  await page.getByRole('button', { name: 'Ajouter un budget' }).click();
  await page.getByLabel('Catégorie').selectOption({ label: 'Shopping' });
  await page.getByLabel('Limite par période').fill('20');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Dépassé de 4,90')).toBeVisible();

  await go(page, '/finances/fixes');
  await page.getByRole('button', { name: 'Ajouter une charge' }).click();
  await page.getByLabel('Nom').fill('Loyer test');
  await page.getByLabel('Montant').fill('500');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  const [ics] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Ajouter à Calendrier/ }).click()]);
  const text = readFileSync((await ics.path())!, 'utf8');
  expect(text).toContain('BEGIN:VEVENT');
  expect(text).toContain('Loyer test');

  // Delete asks for confirmation.
  await page.getByRole('button', { name: /Loyer test/ }).click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText('Supprimer « Loyer test » ?', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).last().click();
  await page.keyboard.press('Escape');

  // Every screen fits, with real-looking data in it.
  for (const h of ['/finances', '/finances/transactions', '/finances/budgets', '/finances/fixes', '/finances/categories', '/', '/finances/import']) {
    await go(page, h);
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow on ${h}`).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}${h.replace(/\//g, '_')}.png`, fullPage: true });
  }

  // Data is encrypted at rest and survives lock + unlock.
  const plain = await page.evaluate(async () => {
    const req = indexedDB.open('lifeos');
    const db: IDBDatabase = await new Promise((r) => (req.onsuccess = () => r(req.result)));
    const all: unknown[] = await new Promise((r) => {
      const g = db.transaction('records').objectStore('records').getAll();
      g.onsuccess = () => r(g.result);
    });
    return JSON.stringify(all);
  });
  expect(plain).not.toContain('Boutique');
  expect(plain).not.toContain('EMPLOYEUR');

  await go(page, '/reglages/securite');
  await page.getByRole('button', { name: 'Verrouiller maintenant' }).click();
  await page.getByLabel('Clé de secours').fill(key);
  await page.getByRole('button', { name: 'Déverrouiller' }).click();
  await go(page, '/finances/transactions');
  await page.getByLabel('Rechercher').fill('boutique');
  await expect(page.getByText('Boutique Inconnue').first()).toBeVisible();
});

test('finance screens fit small screens', async ({ page }) => {
  await unlockedVault(page);
  for (const h of ['/finances', '/finances/import', '/finances/transactions', '/finances/budgets', '/finances/fixes', '/finances/dettes', '/finances/categories', '/finances/reglages']) {
    await go(page, h);
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow on ${h}`).toBeLessThanOrEqual(0);
  }
});
