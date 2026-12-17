/**
 * Default categories and settings. Generic only: nothing personal lives in the code.
 * Ids are stable strings so rules and budgets survive renames.
 */
import type { Category, FinanceSettings } from './types';

const e = (id: string, name: string, color: string): Category => ({ id, name, kind: 'expense', color });
const i = (id: string, name: string, color: string): Category => ({ id, name, kind: 'income', color });

export const DEFAULT_CATEGORIES: Category[] = [
  e('logement', 'Logement', '#5c7cfa'),
  e('factures', 'Factures et énergie', '#748ffc'),
  e('courses', 'Courses', '#2f9e44'),
  e('restaurants', 'Restaurants', '#f08c00'),
  e('fast-food', 'Fast-food', '#e8590c'),
  e('cafe-snacks', 'Cafés et snacks', '#d9480f'),
  e('sorties', 'Sorties', '#ae3ec9'),
  e('shopping', 'Shopping', '#d6336c'),
  e('vetements', 'Vêtements', '#e64980'),
  e('tech-jeux', 'Tech et jeux vidéo', '#7048e8'),
  e('transport', 'Transport', '#1c7ed6'),
  e('permis', 'Permis et voiture', '#1971c2'),
  e('loisirs', 'Loisirs', '#9c36b5'),
  e('sante', 'Santé', '#0ca678'),
  e('abonnements', 'Abonnements', '#4263eb'),
  e('voyages', 'Voyages', '#1098ad'),
  e('cadeaux', 'Cadeaux', '#c2255c'),
  e('tabac', 'Tabac', '#868e96'),
  e('jeux-argent', 'Jeux d’argent', '#c92a2a'),
  e('especes', 'Retraits d’espèces', '#495057'),
  e('frais-bancaires', 'Frais bancaires', '#343a40'),
  e('dettes', 'Remboursements de dettes', '#5f3dc4'),
  e('etudes', 'Études', '#3b5bdb'),
  e('autres-depenses', 'Autres dépenses', '#adb5bd'),
  i('salaire', 'Salaire', '#0f9d58'),
  i('primes', 'Primes', '#2b8a3e'),
  i('caf', 'CAF et aide au logement', '#37b24d'),
  i('mobili-jeune', 'Mobili-Jeune', '#40c057'),
  i('aide-employeur', 'Aide de l’employeur', '#51cf66'),
  i('famille', 'Argent de la famille', '#69db7c'),
  i('ventes', 'Ventes (Vinted…)', '#20c997'),
  i('remboursements-frais', 'Remboursements de frais', '#12b886'),
  i('interets', 'Intérêts', '#94d82d'),
  i('exceptionnel', 'Revenus exceptionnels', '#82c91e'),
  i('autres-revenus', 'Autres revenus', '#8ce99a'),
];

export const FINANCE_SETTINGS_VERSION = 1;

export function defaultSettings(): FinanceSettings {
  return {
    version: FINANCE_SETTINGS_VERSION,
    periodStartDay: 25,
    salaryCategoryId: 'salaire',
    salaryMinAmount: 50_000,
    budgetAlertThresholds: [50, 75, 90, 100],
    savingsTarget: 0,
  };
}

/**
 * Generic merchant → category hints (public brand names only). Applied after the
 * user's own rules, so the user can always override them.
 */
export const MERCHANT_HINTS: [string, string][] = [
  ['intermarche', 'courses'], ['carrefour', 'courses'], ['leclerc', 'courses'], ['auchan', 'courses'], ['lidl', 'courses'],
  ['aldi', 'courses'], ['super u', 'courses'], ['monoprix', 'courses'], ['franprix', 'courses'], ['superette', 'courses'],
  ['casino', 'courses'], ['netto', 'courses'], ['picard', 'courses'],
  ['mcdonald', 'fast-food'], ['burger king', 'fast-food'], ['kfc', 'fast-food'], ['uber eats', 'fast-food'], ['deliveroo', 'fast-food'],
  ['tacos', 'fast-food'], ['kebab', 'fast-food'], ['subway', 'fast-food'], ['pizza', 'fast-food'], ['five guys', 'fast-food'], ['naan', 'fast-food'],
  ['boulangerie', 'cafe-snacks'], ['fournil', 'cafe-snacks'], ['selecta', 'cafe-snacks'], ['starbucks', 'cafe-snacks'], ['cafe', 'cafe-snacks'],
  ['relay', 'cafe-snacks'],
  ['restaurant', 'restaurants'], ['brasserie', 'restaurants'], ['bistro', 'restaurants'],
  ['bar', 'sorties'], ['temple bar', 'sorties'], ['cinema', 'sorties'], ['pathe', 'sorties'], ['cgr', 'sorties'],
  ['trampoline', 'loisirs'], ['ice club', 'loisirs'], ['bowling', 'loisirs'], ['laser', 'loisirs'],
  ['sncf', 'transport'], ['fairtiq', 'transport'], ['lio', 'transport'], ['blablacar', 'transport'], ['total', 'transport'],
  ['esso', 'transport'], ['uber', 'transport'], ['tisseo', 'transport'], ['parking', 'transport'],
  ['spotify', 'abonnements'], ['netflix', 'abonnements'], ['deezer', 'abonnements'], ['disney', 'abonnements'], ['twitch', 'abonnements'],
  ['icloud', 'abonnements'], ['apple', 'abonnements'], ['claude', 'abonnements'], ['anthropic', 'abonnements'], ['snapchat', 'abonnements'],
  ['abonnement premium', 'abonnements'], ['xbox', 'tech-jeux'], ['playstation', 'tech-jeux'], ['steam', 'tech-jeux'],
  ['instant-gaming', 'tech-jeux'], ['fnac', 'tech-jeux'], ['darty', 'tech-jeux'], ['boulanger', 'tech-jeux'], ['amazon', 'shopping'],
  ['action', 'shopping'], ['zara', 'vetements'], ['h&m', 'vetements'], ['primark', 'vetements'], ['jules', 'vetements'], ['celio', 'vetements'],
  ['nike', 'vetements'], ['decathlon', 'loisirs'], ['pharmacie', 'sante'], ['doctolib', 'sante'], ['airbnb', 'voyages'], ['trip.com', 'voyages'], ['sncf connect', 'transport'], ['booking', 'voyages'],
  ['ryanair', 'voyages'], ['easyjet', 'voyages'], ['tabac', 'tabac'], ['cigare', 'tabac'], ['winamax', 'jeux-argent'], ['betclic', 'jeux-argent'],
  ['unibet', 'jeux-argent'], ['pmu', 'jeux-argent'], ['fdj', 'jeux-argent'], ['parions', 'jeux-argent'], ['lycee', 'etudes'],
  ['ecf', 'permis'], ['auto-ecole', 'permis'], ['auto ecole', 'permis'], ['klarna', 'dettes'],
  ['caf de', 'caf'], ['action logement', 'mobili-jeune'], ['mangopay', 'ventes'], ['vinted', 'ventes'], ['interets', 'interets'],
];
