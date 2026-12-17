/** Shared building blocks, in the spirit of iOS Settings and Wallet. */
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Page({ title, subtitle, children, back }: { title: string; subtitle?: ReactNode; children: ReactNode; back?: { label: string; href: string } }) {
  return (
    <main className="fade-in mx-auto w-full max-w-2xl px-4 pt-safe tabbar-space md:px-8 md:pt-10">
      {back && (
        <a href={`#${back.href}`} className="mt-3 inline-flex min-h-11 items-center text-[17px] text-accent md:mt-0">
          ‹ {back.label}
        </a>
      )}
      <header className={cx('mb-5', back ? 'mt-1' : 'mt-6 md:mt-0')}>
        <h1 className="text-[32px] font-bold leading-tight tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-ink-2">{subtitle}</p>}
      </header>
      <div className="space-y-6">{children}</div>
    </main>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-2xl bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]', className)}>{children}</section>;
}

/** A titled group of rows, like a section of iOS Settings. */
export function Group({ title, footer, children }: { title?: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <section>
      {title && <h2 className="mb-1.5 px-4 text-[13px] uppercase tracking-wide text-ink-2">{title}</h2>}
      <div className="divide-y divide-sep overflow-hidden rounded-2xl bg-surface">{children}</div>
      {footer && <p className="mt-1.5 px-4 text-[13px] leading-snug text-ink-2">{footer}</p>}
    </section>
  );
}

interface RowProps {
  icon?: LucideIcon;
  iconColor?: string;
  label: ReactNode;
  detail?: ReactNode;
  href?: string;
  onClick?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  right?: ReactNode;
}

export function Row({ icon: Icon, iconColor, label, detail, href, onClick, destructive, disabled, right }: RowProps) {
  const inner = (
    <>
      {Icon && (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: iconColor ?? 'var(--accent)' }}>
          <Icon size={18} strokeWidth={2.2} />
        </span>
      )}
      <span className={cx('min-w-0 flex-1 text-[17px]', destructive && 'text-danger', disabled && 'text-ink-3')}>{label}</span>
      {detail && <span className="shrink-0 text-[15px] text-ink-2">{detail}</span>}
      {right}
      {(href || (onClick && !right && !destructive)) && <ChevronRight size={18} className="shrink-0 text-ink-3" />}
    </>
  );
  const cls = 'flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-2 disabled:active:bg-transparent';
  if (href) return <a href={`#${href}`} className={cls}>{inner}</a>;
  if (onClick) return <button type="button" className={cls} onClick={onClick} disabled={disabled}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

type Variant = 'primary' | 'secondary' | 'plain' | 'destructive';
export function Button({ variant = 'primary', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const v: Record<Variant, string> = {
    primary: 'bg-accent text-accent-ink',
    secondary: 'bg-accent-soft text-accent',
    plain: 'text-accent',
    destructive: 'bg-danger text-white',
  };
  return (
    <button
      type="button"
      {...p}
      className={cx('min-h-12 rounded-xl px-5 text-[17px] font-semibold transition-opacity active:opacity-70 disabled:opacity-40', v[variant], className)}
    />
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors', checked ? 'bg-good' : 'bg-ink-3/40')}
    >
      <span className={cx('absolute top-[2px] size-[27px] rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-[2px]')} />
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cx('min-h-9 flex-1 rounded-lg text-[15px]', value === o.id ? 'bg-surface font-semibold shadow-sm' : 'text-ink-2')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'danger' | 'good'; children: ReactNode }) {
  const t = { info: 'bg-accent-soft text-ink', warning: 'bg-warning/15 text-ink', danger: 'bg-danger/12 text-danger', good: 'bg-good/12 text-ink' }[tone];
  return <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('rounded-xl px-4 py-3 text-[15px] leading-snug', t)}>{children}</div>;
}

/** Bottom sheet on iPhone, centred dialog on larger screens. Used for every destructive confirmation. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 md:items-center" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="fade-in w-full max-w-md rounded-t-3xl bg-surface p-5 pb-safe outline-none md:rounded-3xl md:pb-5"
      >
        <h2 className="mb-2 text-[20px] font-semibold">{title}</h2>
        <div className="space-y-3 pb-3">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmSheet(props: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Sheet open={props.open} onClose={props.onCancel} title={props.title}>
      <div className="text-[15px] leading-snug text-ink-2">{props.message}</div>
      <Button variant={props.destructive ? 'destructive' : 'primary'} className="w-full" onClick={props.onConfirm}>
        {props.confirmLabel}
      </Button>
      <Button variant="plain" className="w-full" onClick={props.onCancel}>
        Annuler
      </Button>
    </Sheet>
  );
}

export function TextField(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  mono?: boolean;
  onEnter?: () => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block px-1 text-[13px] text-ink-2">{props.label}</span>
      <input
        className={cx('min-h-12 w-full rounded-xl border border-sep bg-surface px-4 text-ink outline-none focus:border-accent', props.mono && 'font-mono tracking-wider uppercase')}
        value={props.value}
        placeholder={props.placeholder}
        autoFocus={props.autoFocus}
        autoCapitalize="characters"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => props.onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && props.onEnter?.()}
      />
    </label>
  );
}
