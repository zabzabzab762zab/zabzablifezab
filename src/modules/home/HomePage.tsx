/**
 * Home. In lot 1 it only shows real states (backup age, install status, what comes next):
 * the money widgets arrive with the finance data in lots 2 and 3, never as fake numbers.
 */
import { CloudUpload, Smartphone } from 'lucide-react';
import { useVault } from '../../app/vaultContext';
import { Button, Card, Notice, Page } from '../../ui/primitives';
import { daysSince, isIos, isStandalone } from '../../ui/format';
import { navigate } from '../../app/router';

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
}

export function HomePage() {
  const { config } = useVault();
  const age = daysSince(config.backup.lastBackupAt);
  const backupLate = age === null || age >= 7;
  const today = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  return (
    <Page title={greeting()} subtitle={today.charAt(0).toUpperCase() + today.slice(1)}>
      {isIos() && !isStandalone() && (
        <Card>
          <div className="flex gap-3">
            <Smartphone className="mt-0.5 shrink-0 text-accent" size={22} />
            <p className="text-[15px] leading-snug">
              Tu utilises Life OS dans Safari. Pour l’avoir en plein écran, touche <strong>Partager</strong> puis
              <strong> Sur l’écran d’accueil</strong>. Attention : l’appli installée a son propre coffre, séparé de Safari.
            </p>
          </div>
        </Card>
      )}

      <Card>
        <div className="flex items-start gap-3">
          <CloudUpload className={`mt-0.5 shrink-0 ${backupLate ? 'text-warning' : 'text-good'}`} size={22} />
          <div className="flex-1">
            <h2 className="text-[17px] font-semibold">Sauvegarde</h2>
            <p className="mt-0.5 text-[15px] text-ink-2">
              {age === null ? 'Aucune sauvegarde pour l’instant.' : age === 0 ? 'Dernière sauvegarde aujourd’hui.' : `Dernière sauvegarde il y a ${age} jour${age > 1 ? 's' : ''}.`}
            </p>
            {backupLate && (
              <Button variant="secondary" className="mt-3" onClick={() => navigate('/reglages/sauvegarde')}>Sauvegarder maintenant</Button>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="text-[17px] font-semibold">Ton Life OS se construit</h2>
        <ol className="mt-3 space-y-2 text-[15px]">
          <li className="flex gap-2"><span className="text-good">✓</span> Lot 1 : coffre chiffré, Face ID, sauvegardes, navigation.</li>
          <li className="flex gap-2"><span className="text-ink-3">○</span> Lot 2 : finances (import Revolut, budgets, reste à dépenser).</li>
          <li className="flex gap-2"><span className="text-ink-3">○</span> Lot 3 : accueil personnalisé, épargne, envies, conseiller.</li>
        </ol>
      </Card>

      <Notice>Cet écran affichera ton reste à dépenser du jour dès que tes premières transactions seront importées.</Notice>
    </Page>
  );
}
