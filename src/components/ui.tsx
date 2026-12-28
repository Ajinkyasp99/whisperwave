import { type ReactNode, useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

/** A titled stretch of a sheet. Spacing separates sections, not boxes. */
export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <div className="mb-3 flex min-h-7 items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-cream">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Note({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'warn' }) {
  return (
    <div className={`text-sm leading-relaxed ${tone === 'warn' ? 'text-amber' : 'text-lilac'}`}>{children}</div>
  );
}

/** Name and value on one line; stack several inside a <dl>. */
export function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[0.95rem]">
      <dt className="text-lilac">{label}</dt>
      <dd className="num min-w-0 text-right font-semibold text-cream">{value}</dd>
    </div>
  );
}

interface ButtonProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'accent' | 'plain' | 'danger';
  className?: string;
  icon?: ReactNode;
}

export function Button({ children, onClick, disabled, variant = 'plain', className = '', icon }: ButtonProps) {
  const variants = {
    accent: 'bg-amber text-plum-950 hover:bg-[#ffd68f]',
    plain: 'bg-plum-700 text-cream hover:bg-plum-600',
    danger: 'bg-transparent text-coral ring-1 ring-inset ring-coral/60 hover:bg-coral/15',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`no-tap inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[0.95rem] font-semibold transition-colors disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {icon && <span className="shrink-0" aria-hidden>{icon}</span>}
      <span>{children}</span>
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
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3 text-[0.95rem]">
        <span className="text-lilac">{label}</span>
        {format && <span className="num font-semibold text-cream">{format(value)}</span>}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        aria-valuetext={format?.(value)}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const hintId = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={hint ? hintId : undefined}
      onClick={() => onChange(!checked)}
      className="no-tap flex min-h-11 w-full items-center justify-between gap-4 py-2 text-left"
    >
      <span className="min-w-0">
        <span className="block text-[0.95rem] font-semibold text-cream">{label}</span>
        {hint && <span id={hintId} className="mt-0.5 block text-sm leading-snug text-lilac">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-amber' : 'bg-plum-600'}`}
      >
        <span
          className={`absolute left-1 top-1 h-5 w-5 rounded-full transition-transform ${
            checked ? 'translate-x-5 bg-plum-950' : 'bg-lilac'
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
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="flex gap-1 rounded-full bg-plum-950 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`no-tap min-h-11 min-w-0 flex-1 rounded-full px-2 text-sm font-semibold transition-colors ${
            o.value === value ? 'bg-amber text-plum-950' : 'text-lilac hover:text-cream'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[0.95rem] text-lilac">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-xl bg-plum-700 px-3 text-base font-semibold text-cream"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-plum-900">
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function Modal({
  isOpen,
  onClose,
  title,
  children,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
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
    const focusables = () => Array.from(dialog?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    (focusables()[0] ?? dialog)?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // The sheet underneath listens for Escape too; only one layer closes.
        e.stopImmediatePropagation();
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
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      opener?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="fixed inset-0 bg-plum-950/80" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative z-10 max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-plum-900 p-5 outline-none sm:p-8"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-2xl font-semibold tracking-tight text-cream">{title}</h2>
          <CloseButton onClick={onClose} label="Close dialog" />
        </div>
        {children}
      </div>
    </div>
  );
}

export function CloseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="no-tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-plum-700 text-cream transition-colors hover:bg-plum-600"
    >
      <X className="h-5 w-5" aria-hidden />
    </button>
  );
}

/**
 * A sheet over the terrain: a column on the right on wide screens, the whole
 * screen on a phone. Content stays mounted while closed, because the scanner
 * and the translator both keep working in the background.
 */
export function Sheet({
  isOpen,
  onClose,
  title,
  children,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    const sheet = ref.current;
    sheet?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      // Switching straight to another sheet has already moved focus on purpose.
      const active = document.activeElement;
      if (!active || active === document.body || sheet?.contains(active)) opener?.focus?.();
    };
  }, [isOpen]);

  return (
    <aside
      ref={ref}
      hidden={!isOpen}
      role="dialog"
      aria-labelledby={titleId}
      className="no-print safe-t safe-b fixed inset-y-0 right-0 z-30 w-full overflow-y-auto overscroll-contain bg-plum-900 px-5 [--pad:20px] sm:px-7 lg:w-[460px]"
    >
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-3xl font-semibold tracking-tight text-cream">{title}</h2>
        <CloseButton onClick={onClose} label={`Close ${title.toLowerCase()}`} />
      </div>
      {children}
    </aside>
  );
}
