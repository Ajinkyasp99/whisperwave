import { useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { LANGUAGES, isRtl, languageOf } from '../i18n/languages';
import { useLiveTranslate } from '../hooks/useLiveTranslate';
import { useStore, type TranslationEntry } from '../store/useStore';
import { Button, Note, Section, Select, Toggle } from './ui';

const LANGUAGE_OPTIONS = LANGUAGES.map((l) => ({
  value: l.code,
  label: l.name === l.native ? l.name : `${l.name} (${l.native})`,
}));

/** Received messages, and optionally the room's own speech, in one language. */
export function TranslatePanel() {
  const {
    translations,
    status,
    downloadPct,
    interim,
    speechError,
    speechSupported,
    speechMode,
    ambientListening,
    startAmbient,
    stopAmbient,
    changeAmbientLang,
    retranslate,
  } = useLiveTranslate();

  // Cloud recognition streams room audio off the device, so it needs an
  // explicit yes once per session before the first start.
  const [cloudConsent, setCloudConsent] = useState(false);
  const [askingConsent, setAskingConsent] = useState(false);
  const toggleAmbient = () => {
    if (ambientListening) return stopAmbient();
    if (speechMode === 'cloud' && !cloudConsent) return setAskingConsent(true);
    startAmbient();
  };

  const targetLang = useStore((s) => s.targetLang);
  const setTargetLang = useStore((s) => s.setTargetLang);
  const ambientLang = useStore((s) => s.ambientLang);
  const autoTranslate = useStore((s) => s.autoTranslate);
  const setAutoTranslate = useStore((s) => s.setAutoTranslate);
  const clearTranslations = useStore((s) => s.clearTranslations);

  return (
    <>
      <Select label="Show everything in" value={targetLang} onChange={setTargetLang} options={LANGUAGE_OPTIONS} />
      <div className="mt-3">
        <Toggle
          label="Translate received messages"
          hint="Works out the language of each message as it arrives."
          checked={autoTranslate}
          onChange={setAutoTranslate}
        />
      </div>
      <div className="mt-2">
        <Note>
          {status?.note ?? 'Checking what this browser can translate…'}
          {downloadPct !== null && <span className="num block">Downloading the language model, {downloadPct}%</span>}
        </Note>
      </div>

      <Section title="Speech in the room">
        <Select label="People here are speaking" value={ambientLang} onChange={changeAmbientLang} options={LANGUAGE_OPTIONS} />
        <Button
          onClick={toggleAmbient}
          disabled={!speechSupported || speechMode === 'checking'}
          className="mt-3 w-full"
        >
          {ambientListening ? 'Stop translating speech' : 'Translate speech'}
        </Button>

        {askingConsent && (
          <div className="mt-3 rounded-2xl bg-plum-700 p-4">
            <p className="text-[0.95rem] leading-relaxed text-cream">
              This browser recognises speech on its maker&apos;s servers. While this is on, sound from your microphone is
              sent over the network. WhisperWave messages are not affected and never leave this device.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="accent"
                onClick={() => {
                  setCloudConsent(true);
                  setAskingConsent(false);
                  startAmbient();
                }}
              >
                Send room audio
              </Button>
              <Button onClick={() => setAskingConsent(false)}>Cancel</Button>
            </div>
          </div>
        )}

        <div className="mt-3">
          {speechMode === 'unsupported' && <Note>This browser cannot recognise speech.</Note>}
          {speechMode === 'local' && <Note>Speech is recognised on this device.</Note>}
          {speechMode === 'cloud' && !askingConsent && (
            <Note tone={ambientListening ? 'warn' : 'plain'}>
              {ambientListening
                ? "Microphone audio is being sent to the browser maker's speech service."
                : "This sends microphone audio to the browser maker's speech service. You are asked first."}
            </Note>
          )}
        </div>
        {speechError && (
          <p role="alert" className="mt-3 text-[0.95rem] text-coral">
            {speechError}
          </p>
        )}
        {ambientListening && (
          <p className="mt-3 text-lg text-cream" aria-live="off">
            {interim || 'Listening for speech…'}
          </p>
        )}
      </Section>

      <Section
        title="Translations"
        aside={translations.length > 0 && <Button onClick={clearTranslations}>Clear</Button>}
      >
        {translations.length === 0 ? (
          <Note>
            Nothing yet. Received messages appear here in {languageOf(targetLang)?.name ?? targetLang}, with the language
            they came from.
          </Note>
        ) : (
          <ul className="space-y-6">
            {translations.map((t) => (
              <TranslationRow key={t.id} entry={t} onRetry={retranslate} />
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function TranslationRow({ entry, onRetry }: { entry: TranslationEntry; onRetry: (e: TranslationEntry) => void }) {
  const pending = entry.engine === 'pending';
  const translated = entry.engine === 'on-device' && entry.translated && entry.translated !== entry.original;
  const time = new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <li>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p dir="auto" className="break-words text-lg font-semibold leading-snug text-cream">
            {entry.translated || entry.original}
          </p>
          {translated && (
            <p dir={isRtl(entry.language.code) ? 'rtl' : 'ltr'} className="mt-1 break-words text-[0.95rem] text-lilac">
              {entry.original}
            </p>
          )}
          <p className="num mt-1 text-sm text-lilac">
            {time}, {entry.origin === 'acoustic' ? 'message' : 'speech'}
            {pending ? ', translating…' : `, ${entry.language.name}`}
            {!pending && entry.language.confidence > 0 && ` (${Math.round(entry.language.confidence * 100)}% sure)`}
          </p>
        </div>
        {!pending && (
          <>
            <IconButton
              label="Copy translation"
              onClick={() => void navigator.clipboard?.writeText(entry.translated || entry.original).catch(() => {})}
            >
              <Copy className="h-5 w-5" aria-hidden />
            </IconButton>
            <IconButton label="Translate again" onClick={() => onRetry(entry)}>
              <RefreshCw className="h-5 w-5" aria-hidden />
            </IconButton>
          </>
        )}
      </div>
      {entry.note && <p className="mt-1 text-sm leading-relaxed text-amber">{entry.note}</p>}
    </li>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="no-tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lilac transition-colors hover:bg-plum-700 hover:text-cream"
    >
      {children}
    </button>
  );
}
