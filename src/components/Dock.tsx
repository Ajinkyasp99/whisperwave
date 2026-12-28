import { useEffect, useRef, useState } from 'react';
import { ListPlus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { PROFILES } from '../dsp/profiles';
import { stopTransmit, useTransmit } from '../hooks/useTransmit';
import { useStore } from '../store/useStore';
import { ProfilePicker, audibilityOf } from './ProfilePicker';

const QUICK_MESSAGES = [
  { label: 'Hello', text: 'Hello from WhisperWave! 🌊' },
  { label: 'Token', text: 'TOKEN: #9842-WW-SEC' },
  { label: 'Location', text: 'GPS: 37.7749° N, 122.4194° W' },
  { label: 'Beacon', text: 'BEACON PING · AIR LINK OK' },
  { label: 'SOS', text: 'EMERGENCY: Link requested at Sector 4' },
];

const RING = 2 * Math.PI * 23;

function duration(seconds: number) {
  if (seconds < 60) {
    const s = Math.max(1, Math.round(seconds));
    return `${s} second${s === 1 ? '' : 's'}`;
  }
  return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
}

/** Everything needed to send: how far, what, and go. */
export function Dock() {
  const { profileId, draft, setDraft, transmitting, txProgress } = useStore(
    useShallow((s) => ({
      profileId: s.profileId,
      draft: s.draft,
      setDraft: s.setDraft,
      transmitting: s.transmitting,
      txProgress: s.txProgress,
    })),
  );
  const { canSend, excessBytes, seconds, send } = useTransmit();
  const [quickOpen, setQuickOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const quickRef = useRef<HTMLDivElement>(null);
  const profile = PROFILES[profileId];
  const pct = Math.round(txProgress * 100);

  useEffect(() => {
    if (!quickOpen) return;
    const close = (e: PointerEvent) => {
      if (!quickRef.current?.contains(e.target as Node)) setQuickOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [quickOpen]);

  // Grow with the text, up to about four lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 124)}px`;
  }, [draft]);

  return (
    <div className="pointer-events-auto @container relative mx-auto w-full max-w-[860px]">
      <ProfilePicker />

      <div className="mt-2 flex items-end gap-2 rounded-[2.1rem] bg-plum-700 p-2 has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-cream sm:mt-2.5 sm:gap-3">
        <div ref={quickRef} className="relative">
          <button
            type="button"
            aria-label="Quick messages"
            aria-expanded={quickOpen}
            disabled={transmitting}
            onClick={() => setQuickOpen((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuickOpen(false);
            }}
            className="no-tap flex h-[3.25rem] w-11 items-center justify-center rounded-full text-lilac transition-colors hover:text-cream disabled:opacity-50 sm:w-[3.25rem]"
          >
            <ListPlus className="h-6 w-6" aria-hidden />
          </button>
          {quickOpen && (
            <ul className="absolute bottom-full left-0 z-20 mb-3 w-72 rounded-3xl bg-plum-600 p-2">
              {QUICK_MESSAGES.map((q) => (
                <li key={q.label}>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(q.text);
                      setQuickOpen(false);
                      inputRef.current?.focus();
                    }}
                    className="block min-h-12 w-full rounded-2xl px-4 py-2 text-left hover:bg-plum-700"
                  >
                    <span className="block font-semibold text-cream">{q.label}</span>
                    <span className="block truncate text-sm text-lilac">{q.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          disabled={transmitting}
          aria-label="Message"
          aria-describedby="send-hint"
          placeholder="Write a message"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter also confirms a word in Japanese, Chinese and Korean input.
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            send();
          }}
          className="min-w-0 flex-1 resize-none self-center bg-transparent py-2.5 text-[1.05rem] leading-7 text-cream outline-none placeholder:text-lilac sm:text-lg"
        />

        <span className="relative hidden h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center sm:flex" aria-hidden>
          <svg viewBox="0 0 52 52" className="absolute inset-0 -rotate-90">
            <circle cx="26" cy="26" r="23" fill="none" strokeWidth="3" className="stroke-plum-600" />
            {transmitting && (
              <circle
                cx="26"
                cy="26"
                r="23"
                fill="none"
                strokeWidth="3"
                className="stroke-amber"
                strokeDasharray={`${RING * txProgress} ${RING}`}
              />
            )}
          </svg>
          <span className="num text-xs font-semibold text-cream">{transmitting ? `${pct}%` : 'Ready'}</span>
        </span>

        <button
          type="button"
          onClick={transmitting ? stopTransmit : send}
          disabled={!transmitting && !canSend}
          className="no-tap h-[3.25rem] min-w-[5.5rem] shrink-0 rounded-full bg-amber px-5 text-lg font-bold text-plum-950 transition-colors hover:bg-[#ffd68f] disabled:bg-plum-600 disabled:text-lilac sm:min-w-[7.25rem]"
        >
          {transmitting ? 'Stop' : 'Send'}
        </button>
      </div>

      {/* The ring's place on a phone, where there is no room for it. */}
      <div className="mx-6 mt-1.5 h-1 overflow-hidden rounded-full sm:hidden" aria-hidden>
        {transmitting && <div className="h-full bg-amber" style={{ width: `${pct}%` }} />}
      </div>

      <p
        id="send-hint"
        role={excessBytes ? 'alert' : undefined}
        className={`mt-1 text-center text-sm sm:mt-2 sm:text-[0.95rem] ${excessBytes ? 'text-coral' : 'text-lilac'}`}
      >
        {excessBytes
          ? `Too long for one message. Remove ${excessBytes} byte${excessBytes === 1 ? '' : 's'}.`
          : `${audibilityOf(profile.audibility)}.${
              seconds ? ` Takes about ${duration(seconds)}.` : ''
            }`}
      </p>
    </div>
  );
}
