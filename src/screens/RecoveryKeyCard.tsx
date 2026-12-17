import { formatRecoveryKey } from '../core/crypto/recoveryKey';

export function RecoveryKeyCard({ recoveryKey }: { recoveryKey: string }) {
  const groups = formatRecoveryKey(recoveryKey).split('-');
  return (
    <div className="rounded-2xl border-2 border-dashed border-accent bg-surface p-4" aria-label="Clé de secours">
      <div className="grid grid-cols-3 gap-2 font-mono text-[22px] font-semibold tracking-[0.12em] tabular">
        {groups.map((g, i) => (
          <span key={i} className="rounded-lg bg-surface-2 py-2 text-center" translate="no">
            {g}
          </span>
        ))}
      </div>
    </div>
  );
}
