import { useShallow } from 'zustand/react/shallow';
import { PROFILES, PROFILE_ORDER } from '../dsp/profiles';
import { useStore } from '../store/useStore';

/** Low pitch to high, the same way the terrain above it runs. */
const BY_PITCH = [...PROFILE_ORDER].reverse();

export const rangeOf = (label: string) => label.replace('-', '–');

/** "Audible hiss (8-14 kHz)" to "Audible hiss", where the pitch is shown elsewhere. */
export const audibilityOf = (text: string) => text.replace(/ \(.*/, '');

export function ProfilePicker() {
  const { profileId, setProfile, transmitting } = useStore(
    useShallow((s) => ({ profileId: s.profileId, setProfile: s.setProfile, transmitting: s.transmitting })),
  );

  return (
    <div
      role="radiogroup"
      aria-label="How far to send"
      className="grid grid-cols-4 gap-1.5 sm:gap-2"
      onKeyDown={(e) => {
        // A radio group is one tab stop; arrows move the selection.
        const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!delta || transmitting) return;
        e.preventDefault();
        const next = BY_PITCH[(BY_PITCH.indexOf(profileId) + delta + BY_PITCH.length) % BY_PITCH.length];
        setProfile(next);
        e.currentTarget.querySelector<HTMLElement>(`[data-profile="${next}"]`)?.focus();
      }}
    >
      {BY_PITCH.map((id) => {
        const active = id === profileId;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            data-profile={id}
            disabled={transmitting}
            onClick={() => setProfile(id)}
            className={`no-tap flex h-[3.25rem] min-w-0 flex-col items-center justify-center rounded-2xl leading-tight transition-colors disabled:cursor-not-allowed @3xl:h-[2.9rem] @3xl:flex-row @3xl:justify-between @3xl:rounded-full @3xl:px-4 ${
              active ? 'bg-amber text-plum-950' : 'bg-plum-800 text-cream hover:bg-plum-700 disabled:opacity-60'
            }`}
          >
            <span className="whitespace-nowrap text-[0.78rem] font-semibold tracking-tight min-[380px]:text-[0.82rem] @3xl:text-base @3xl:tracking-normal">{PROFILES[id].name}</span>
            <span className="num whitespace-nowrap text-[0.8rem] @3xl:text-[0.95rem]">{rangeOf(PROFILES[id].rangeLabel)}</span>
          </button>
        );
      })}
    </div>
  );
}
