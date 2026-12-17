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

function Routes({ path }: { path: string }) {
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
  else body = <Shell path={path}><Routes path={path} /></Shell>;

  return (
    <>
      <UpdateBanner />
      {body}
    </>
  );
}
