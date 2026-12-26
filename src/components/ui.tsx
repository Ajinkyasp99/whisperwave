import { type ReactNode, useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export function Panel({
  children,
  className = '',
  highlight = false,
  cornerMarks = true,
}: {
  children: ReactNode;
  className?: string;
  highlight?: boolean;
  cornerMarks?: boolean;
}) {
  return (
    <section
      className={`panel relative p-3.5 sm:p-5 transition-all duration-300 ${
        cornerMarks ? 'corner-mark corner-mark-tl corner-mark-br' : ''
      } ${
        highlight ? 'border-white/25 shadow-2xl neon-glow' : ''
      } ${className}`}
    >
      {highlight && (
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full opacity-20 blur-3xl"
          style={{ background: 'var(--accent)' }}
          aria-hidden
        />
      )}
      {children}
    </section>
  );
}

export function PanelTitle({
  children,
  hint,
  icon,
}: {
  children: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <header className="mb-3.5 sm:mb-4 flex items-center justify-between gap-2.5 border-b border-white/[0.08] pb-2.5 sm:pb-3">
      <div className="flex items-center gap-2 min-w-0">
        {icon && (
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/[0.04] border border-white/10 accent-text">
            {icon}
          </div>
        )}
        <h2 className="text-[0.68rem] sm:text-[0.72rem] font-extrabold uppercase tracking-[0.18em] text-white/80 truncate">
          {children}
        </h2>
      </div>
      {hint ? (
        <span className="num shrink-0 rounded-md bg-white/[0.04] px-2 sm:px-2.5 py-0.5 text-[0.62rem] sm:text-[0.68rem] font-bold text-white/60 border border-white/[0.08] tracking-wider">
          {hint}
        </span>
      ) : null}
    </header>
  );
}

export function Stat({
  label,
  value,
  unit,
  icon,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl bg-white/[0.03] border border-white/[0.06] p-2 sm:p-2.5 transition-all duration-200 hover:bg-white/[0.06] hover:border-white/15">
      <div className="flex items-center gap-1 truncate text-[0.58rem] sm:text-[0.62rem] font-bold uppercase tracking-[0.14em] text-white/45">
        {icon && <span className="opacity-75 accent-text shrink-0">{icon}</span>}
        <span className="truncate">{label}</span>
      </div>
      <div className="num mt-0.5 sm:mt-1 flex items-baseline gap-1 truncate text-[0.82rem] sm:text-base font-bold text-white">
        <span className="truncate">{value}</span>
        {unit ? <span className="text-[0.62rem] sm:text-[0.68rem] font-normal text-white/45 shrink-0">{unit}</span> : null}
      </div>
    </div>
  );
}

interface ButtonProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'accent' | 'ghost' | 'danger' | 'secondary';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  title?: string;
  type?: 'button' | 'submit' | 'reset';
  icon?: ReactNode;
  scanline?: boolean;
}

export function Button({
  children,
  onClick,
  disabled,
  variant = 'ghost',
  size = 'md',
  className = '',
  title,
  type = 'button',
  icon,
  scanline = false,
}: ButtonProps) {
  const base =
    'no-tap inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-all duration-200 ' +
    'disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 select-none';

  const sizes =
    size === 'lg'
      ? 'min-h-[3.25rem] px-5 sm:px-6 text-sm sm:text-base tracking-wide'
      : size === 'sm'
      ? 'min-h-[2.25rem] px-2.5 sm:px-3 text-xs'
      : 'min-h-[2.75rem] px-3.5 sm:px-4 text-xs sm:text-sm';

  const variants: Record<string, string> = {
    accent:
      'text-slate-950 font-extrabold shadow-lg shadow-black/50 hover:brightness-110 active:brightness-95 hover:shadow-[0_0_25px_0_var(--accent-glow)] border border-white/20',
    ghost:
      'border border-white/12 bg-white/[0.04] text-white/85 hover:bg-white/[0.09] hover:border-white/25 active:bg-white/[0.14]',
    secondary:
      'border border-white/20 bg-white/[0.08] text-white hover:bg-white/[0.15] active:bg-white/[0.2]',
    danger:
      'border border-rose-500/40 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30 hover:border-rose-500/60 shadow-[0_0_15px_rgba(244,63,94,0.2)]',
  };

  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      style={
        variant === 'accent'
          ? {
              background: 'var(--accent)',
              outlineColor: 'var(--accent)',
            }
          : undefined
      }
      className={`${base} ${sizes} ${variants[variant]} ${scanline ? 'scanline' : ''} ${className}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span className="truncate">{children}</span>
    </button>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  icon,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
  icon?: ReactNode;
}) {
  return (
    <label className="block rounded-xl bg-white/[0.025] border border-white/[0.05] p-2.5 sm:p-3 transition hover:border-white/[0.1] hover:bg-white/[0.04]">
      <div className="mb-1.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {icon && <span className="accent-text opacity-90">{icon}</span>}
          <span className="text-xs font-semibold text-white/75">{label}</span>
        </div>
        <span className="num rounded-md bg-white/[0.08] px-2 py-0.5 text-xs font-extrabold text-white border border-white/10">
          {format(value)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  icon,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'warn' | 'success' | 'danger';
  icon?: ReactNode;
}) {
  const tones: Record<string, string> = {
    neutral: 'border-white/12 bg-white/[0.04] text-white/75',
    accent: 'border-transparent text-slate-950 font-extrabold',
    warn: 'border-amber-400/40 bg-amber-400/15 text-amber-200',
    success: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200',
    danger: 'border-rose-400/40 bg-rose-400/15 text-rose-200',
  };

  return (
    <span
      style={tone === 'accent' ? { background: 'var(--accent)' } : undefined}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.65rem] sm:text-[0.68rem] font-bold transition tracking-wide ${tones[tone]}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  icon,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  icon?: ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  // Callers pass inline closures; reading through a ref keeps the effect below
  // from re-running (and re-focusing) on every parent render.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Focus moves into the dialog on open, stays inside it while open, and goes
  // back to whatever opened it on close - otherwise a keyboard or screen
  // reader user is left tabbing through the page underneath.
  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const focusables = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    (focusables()[0] ?? dialog)?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      opener?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="panel relative z-10 max-h-[88vh] w-full max-w-2xl overflow-y-auto border border-white/20 bg-[#070d1a]/95 p-4 sm:p-6 shadow-2xl neon-glow outline-none"
      >
        <div className="mb-3.5 sm:mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            {icon && <span className="accent-text flex items-center shrink-0">{icon}</span>}
            <h3 id={titleId} className="text-sm sm:text-lg font-bold tracking-tight text-white truncate">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-2 text-white/50 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
  icon,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`no-tap flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition-all disabled:opacity-40 ${
        checked
          ? 'border-white/25 bg-white/[0.07]'
          : 'border-white/[0.06] bg-white/[0.025] hover:border-white/15 hover:bg-white/[0.05]'
      }`}
    >
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-xs font-bold text-white/85">
          {icon && <span className="accent-text shrink-0">{icon}</span>}
          <span className="truncate">{label}</span>
        </span>
        {hint && <span className="mt-0.5 block text-[0.62rem] leading-tight text-white/45">{hint}</span>}
      </span>
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors ${
          checked ? 'border-transparent' : 'border-white/15 bg-white/10'
        }`}
        style={checked ? { background: 'var(--accent)' } : undefined}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
            checked ? 'left-[1.15rem]' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ value: T; label: string; icon?: ReactNode }>;
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex gap-1 rounded-xl border border-white/[0.08] bg-black/40 p-1"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`no-tap flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[0.68rem] font-bold uppercase tracking-wider transition-all ${
              active ? 'bg-white/[0.1] text-white shadow' : 'text-white/45 hover:bg-white/[0.05] hover:text-white/75'
            }`}
            style={active ? { color: 'var(--accent)', borderColor: 'var(--accent)' } : undefined}
          >
            <span className="shrink-0">{o.icon}</span>
            <span className="truncate">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
