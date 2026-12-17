import type { ComponentType } from 'react';
import { FinanceProvider } from '../modules/finances/data/financeContext';
import { BudgetsPage } from '../modules/finances/ui/BudgetsPage';
import { CategoriesPage } from '../modules/finances/ui/CategoriesPage';
import { DebtsPage } from '../modules/finances/ui/DebtsPage';
import { FinanceSettingsPage } from '../modules/finances/ui/FinanceSettingsPage';
import { FinancesPage } from '../modules/finances/ui/FinancesPage';
import { ImportPage } from '../modules/finances/ui/ImportPage';
import { RecurringPage } from '../modules/finances/ui/RecurringPage';
import { TransactionsPage } from '../modules/finances/ui/TransactionsPage';
import { HomePage } from '../modules/home/HomePage';
import { ModulePage } from '../modules/more/ModulePage';
import { MorePage } from '../modules/more/MorePage';
import { AboutPage } from '../modules/settings/AboutPage';
import { AppearancePage } from '../modules/settings/AppearancePage';
import { BackupPage } from '../modules/settings/BackupPage';
import { ModulesPage } from '../modules/settings/ModulesPage';
import { SecurityPage } from '../modules/settings/SecurityPage';
import { SettingsPage } from '../modules/settings/SettingsPage';
import { LockScreen } from '../screens/LockScreen';
import { Onboarding } from '../screens/Onboarding';
import { RestoreFlow } from '../screens/RestoreFlow';
import { SECONDARY, TABS } from './nav';
import { navigate, useRoute } from './router';
import { Shell } from './Shell';
import { UpdateBanner } from './UpdateBanner';
import { useAutoLock } from './useAutoLock';
import { useVault } from './vaultContext';

const FINANCE_ROUTES: Record<string, ComponentType> = {
  '/finances': FinancesPage,
  '/finances/transactions': TransactionsPage,
  '/finances/import': ImportPage,
  '/finances/budgets': BudgetsPage,
  '/finances/fixes': RecurringPage,
  '/finances/dettes': DebtsPage,
  '/finances/categories': CategoriesPage,
  '/finances/reglages': FinanceSettingsPage,
};

function Routes({ path: full }: { path: string }) {
  const { config } = useVault();
  const path = full.split('?')[0];
  const Finance = FINANCE_ROUTES[path];
  if (Finance && config.modules.finances.enabled) return <Finance key={full} />;
  switch (path) {
    case '/': return <HomePage />;
    case '/plus': return <MorePage />;
    case '/reglages': return <SettingsPage />;
    case '/reglages/securite': return <SecurityPage />;
    case '/reglages/sauvegarde': return <BackupPage />;
    case '/reglages/sauvegarde/restaurer':
      return <main className="mx-auto max-w-md px-6 pt-safe tabbar-space"><RestoreFlow onCancel={() => navigate('/reglages/sauvegarde')} onDone={() => navigate('/')} /></main>;
    case '/reglages/apparence': return <AppearancePage />;
    case '/reglages/modules': return <ModulesPage />;
    case '/reglages/a-propos': return <AboutPage />;
  }
  const tab = TABS.find((t) => t.path === path && t.module);
  if (tab?.module) return <ModulePage id={tab.module} />;
  const sec = SECONDARY.find((t) => t.path === path);
  if (sec?.module) return <ModulePage id={sec.module} back />;
  return <HomePage />;
}

export function App() {
  const { status, config, lock } = useVault();
  const path = useRoute();
  useAutoLock(status === 'unlocked', config.security.autoLockMinutes, config.security.backgroundGraceSeconds, lock);

  let body;
  if (status === 'loading') body = <div className="min-h-dvh" aria-busy="true" />;
  else if (status === 'new') body = <Onboarding />;
  else if (status === 'locked') body = <LockScreen />;
  else body = <FinanceProvider><Shell path={path.split('?')[0]}><Routes path={path} /></Shell></FinanceProvider>;

  return (
    <>
      <UpdateBanner />
      {body}
    </>
  );
}
