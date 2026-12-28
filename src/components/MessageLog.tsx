import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { PROFILES } from '../dsp/profiles';
import { useStore, type Received } from '../store/useStore';
import { Button, Note } from './ui';

const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

function save(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function timeOf(ms: number) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const today = d.toDateString() === new Date().toDateString();
  return today ? time : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}

function RowAction({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="no-tap min-h-11 text-[0.95rem] font-semibold text-cream underline decoration-plum-400 underline-offset-4 hover:decoration-cream"
    >
      {children}
    </button>
  );
}

function Row({ m }: { m: Received }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(m.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <li>
      <p dir="auto" className="whitespace-pre-wrap break-words text-xl font-semibold leading-snug text-cream">
        {m.text}
      </p>
      <p className="num mt-1 text-sm leading-relaxed text-lilac">
        {timeOf(m.at)}, {PROFILES[m.profileId].name}, {m.payloadBytes} bytes
        {m.snrDb > -50 && `, ${m.snrDb.toFixed(1)} dB over the noise`}.{' '}
        <span className="text-amber">
          {m.correctedBytes > 0
            ? `Repaired ${m.correctedBytes} damaged byte${m.correctedBytes === 1 ? '' : 's'}`
            : 'Arrived clean'}
        </span>
      </p>
      <div className="flex gap-5">
        <RowAction onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</RowAction>
        {canShare && (
          <RowAction onClick={() => void navigator.share({ text: m.text }).catch(() => {})}>Share</RowAction>
        )}
        <RowAction onClick={() => save(`whisperwave-message-${m.id}.txt`, 'text/plain;charset=utf-8', m.text)}>
          Save as text
        </RowAction>
      </div>
    </li>
  );
}

export function MessageLog() {
  const { messages, clearMessages, searchQuery, setSearchQuery } = useStore(
    useShallow((s) => ({
      messages: s.messages,
      clearMessages: s.clearMessages,
      searchQuery: s.searchQuery,
      setSearchQuery: s.setSearchQuery,
    })),
  );

  if (messages.length === 0) {
    return <Note>No messages yet. Start listening, then send a message from another device.</Note>;
  }

  const query = searchQuery.trim().toLowerCase();
  const shown = query ? messages.filter((m) => m.text.toLowerCase().includes(query)) : messages;

  return (
    <>
      <input
        type="search"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        aria-label="Search messages"
        placeholder="Search messages"
        className="mb-6 h-12 w-full rounded-full bg-plum-700 px-5 text-base text-cream placeholder:text-lilac"
      />

      {shown.length === 0 ? (
        <Note>No messages contain “{searchQuery.trim()}”.</Note>
      ) : (
        <ul className="space-y-5">
          {shown.map((m) => (
            <Row key={m.id} m={m} />
          ))}
        </ul>
      )}

      <div className="mt-8 flex flex-wrap gap-2">
        <Button onClick={() => window.print()}>Print all</Button>
        <Button
          onClick={() =>
            save(`whisperwave-log-${Date.now()}.json`, 'application/json', JSON.stringify(messages, null, 2))
          }
        >
          Export all
        </Button>
        <Button variant="danger" onClick={clearMessages}>
          Delete all
        </Button>
      </div>
    </>
  );
}
