/**
 * Finance data model. Every amount is an integer number of CENTS (never floats):
 * 0.1 + 0.2 must stay exact over years of transactions.
 */
export type Cents = number;

/** expense < 0, income > 0, transfer = between my own accounts (never counted), refund > 0 reduces an expense category. */
export type TxKind = 'expense' | 'income' | 'transfer' | 'refund';

export interface Transaction {
  id: string;
  /** Local date-time "YYYY-MM-DDTHH:mm" (no time zone games). */
  date: string;
  /** Signed: negative = money out. Fees already included. */
  amount: Cents;
  description: string;
  kind: TxKind;
  categoryId: string | null;
  /** Where the money moved: "revolut:current", "revolut:pocket", "revolut:savings", "manual"… */
  account: string;
  paymentMethod?: 'card' | 'transfer' | 'cash' | 'direct-debit' | 'other';
  /** Prévue (planned) or imprévue. Undefined = not said. */
  planned?: boolean;
  note?: string;
  status: 'done' | 'pending';
  source: { kind: 'manual' } | { kind: 'revolut'; fingerprint: string; looseKey: string };
  /** Who chose the category: a rule, the user, or nobody yet. */
  categorizedBy: 'rule' | 'user' | 'none';
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income';
  color: string;
  parentId?: string | null;
  archived?: boolean;
}

export type MatchOp = 'contains' | 'equals' | 'startsWith';

export interface Rule {
  id: string;
  /** Case- and accent-insensitive match on the description. */
  match: { op: MatchOp; value: string; account?: string; sign?: 'in' | 'out' };
  set: { kind?: TxKind; categoryId?: string | null };
  createdAt: string;
}

export type Frequency = 'monthly' | 'quarterly' | 'yearly' | 'weekly';

/** A fixed charge (loyer, abonnement) or a recurring income (salaire, CAF, aide). */
export interface Recurring {
  id: string;
  kind: 'expense' | 'income';
  name: string;
  /** Positive amount; the sign comes from `kind`. */
  amount: Cents;
  dayOfMonth: number;
  frequency: Frequency;
  categoryId: string | null;
  /** Text found in the bank description, to detect "payé / reçu" automatically. */
  matchText?: string;
  /** First and last expected occurrence (aides with an end date). ISO dates. */
  startDate?: string;
  endDate?: string;
  active: boolean;
  /** For aides: never assumed guaranteed. */
  certainty?: 'sure' | 'probable' | 'uncertain';
  reminderDaysBefore?: number;
  notes?: string;
}

export interface Debt {
  id: string;
  name: string;
  lender?: string;
  initial: Cents;
  remaining: Cents;
  monthlyPayment: Cents;
  dueDay?: number;
  notes?: string;
  history: { date: string; amount: Cents; note?: string }[];
}

export interface Budget {
  categoryId: string;
  /** Limit per budget period (paie à paie). */
  limit: Cents;
}

export interface FinanceSettings {
  version: number;
  /** Fallback first day of a period when no salary is found. */
  periodStartDay: number;
  /** Category whose income marks the start of a period. */
  salaryCategoryId: string;
  /** Minimum salary amount to start a period (ignores small transfers in that category). */
  salaryMinAmount: Cents;
  budgetAlertThresholds: number[];
  /** Amount to put aside at each payday (lot 3 uses it more). */
  savingsTarget: Cents;
}

export interface FinanceData {
  transactions: Transaction[];
  categories: Category[];
  rules: Rule[];
  recurring: Recurring[];
  debts: Debt[];
  budgets: Budget[];
  settings: FinanceSettings;
}
