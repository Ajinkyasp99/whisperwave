import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { PROFILES } from '../dsp/profiles';
import { useStore } from '../store/useStore';

const DAY = 86_400_000;

function when(at: number) {
  const time = new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const today = new Date().setHours(0, 0, 0, 0);
  if (at >= today) return time;
  if (at >= today - DAY) return `Yesterday ${time}`;
  return new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/** The last few messages in and out, readable without leaving the terrain. */
export function RecentMessages() {
  const { messages, sent, translations, setDraft, setPanel, transmitting } = useStore(
    useShallow((s) => ({
      messages: s.messages,
      sent: s.sent,
      translations: s.translations,
      setDraft: s.setDraft,
      setPanel: s.setPanel,
      transmitting: s.transmitting,
    })),
  );

  const items = useMemo(() => {
    const heard = messages.slice(0, 3).map((m) => {
      const t = translations.find((x) => x.messageId === m.id && x.engine === 'on-device');
      return {
        id: m.id,
        at: m.at,
        profile: PROFILES[m.profileId].name,
        text: t ? t.translated : m.text,
        original: t ? m.text : null,
        note: t
          ? `Translated from ${t.language.name}`
          : m.correctedBytes > 0
            ? `Repaired ${m.correctedBytes} damaged byte${m.correctedBytes === 1 ? '' : 's'}`
            : 'Arrived clean',
        mine: false,
      };
    });
    const mine = sent
      ? [{ id: sent.id, at: sent.at, profile: PROFILES[sent.profileId].name, text: sent.text, original: null, note: 'Sent', mine: true }]
      : [];
    return [...heard, ...mine].sort((a, b) => b.at - a.at).slice(0, 3);
  }, [messages, sent, translations]);

  if (items.length === 0) return null;

  return (
    <div className="mt-3 lg:mt-4">
      <ul aria-live="polite">
        {items.map((m, i) => (
          <li
            key={m.id}
            className={`mb-3 lg:mb-4 ${i === 2 ? 'hidden lg:block' : ''} ${i === 1 ? '[@media(max-height:740px)]:hidden' : ''}`}
          >
            <p dir="auto" className="line-clamp-2 break-words text-lg font-semibold leading-snug lg:line-clamp-3 lg:text-xl">
              {m.text}
            </p>
            {m.original && <p dir="auto" className="line-clamp-1 break-words text-sm text-lilac">{m.original}</p>}
            <p className="num text-sm leading-relaxed text-lilac">
              {when(m.at)}, {m.profile}. <span className="text-amber">{m.note}</span>
              {m.mine && !transmitting && (
                <button
                  type="button"
                  onClick={() => setDraft(m.text)}
                  className="pointer-events-auto -my-2 ml-2 py-2 font-semibold text-cream underline underline-offset-4"
                >
                  Edit and resend
                </button>
              )}
            </p>
          </li>
        ))}
      </ul>
      {messages.length > 3 && (
        <button
          type="button"
          onClick={() => setPanel('messages')}
          className="pointer-events-auto hidden min-h-11 text-[0.95rem] font-semibold underline underline-offset-4 lg:block"
        >
          All {messages.length} messages
        </button>
      )}
    </div>
  );
}
