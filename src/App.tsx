import { useCallback, useRef, useState } from 'react';
import { HelpCircle, Languages, MessageSquare, Radar, SlidersHorizontal, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { Dock } from './components/Dock';
import { GuideModal } from './components/GuideModal';
import { MessageLog } from './components/MessageLog';
import { Bar, Readouts, SignalStrip } from './components/Readouts';
import { Receipt } from './components/Receipt';
import { RecentMessages } from './components/RecentMessages';
import { ScannerPanel } from './components/ScannerPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { Terrain } from './components/Terrain';
import { TranslatePanel } from './components/TranslatePanel';
import { Sheet } from './components/ui';
import { PROFILES } from './dsp/profiles';
import { useEngineBridge } from './hooks/useEngineBridge';
import { DESKTOP_QUERY, useMediaQuery } from './hooks/useMediaQuery';
import { useReceiver } from './hooks/useReceiver';
import { useWakeLock } from './hooks/useWakeLock';
import { useStore, type PanelId } from './store/useStore';

const PANELS: Array<{ id: PanelId; label: string; icon: typeof Radar }> = [
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'scan', label: 'Scan', icon: Radar },
  { id: 'translate', label: 'Translate', icon: Languages },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
];

function Banner({ tone, text, onDismiss }: { tone: 'error' | 'notice'; text: string; onDismiss: () => void }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`pointer-events-auto mx-auto mt-2 flex w-full max-w-2xl items-center gap-3 rounded-2xl py-1.5 pl-5 pr-1.5 text-[0.95rem] font-medium leading-snug text-plum-950 ${
        tone === 'error' ? 'bg-coral' : 'bg-lilac'
      }`}
    >
      <p className="flex-1 py-1.5">{text}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="no-tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-plum-950/10"
      >
        <X className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}

/** `stacked` is the phone's bottom bar; `compact` drops the words when a sheet takes the room. */
function PanelNav({ stacked = false, compact = false }: { stacked?: boolean; compact?: boolean }) {
  const { panel, setPanel, scanning, count } = useStore(
    useShallow((s) => ({ panel: s.panel, setPanel: s.setPanel, scanning: s.scanning, count: s.messages.length })),
  );
  return (
    <nav aria-label="Tools" className={`pointer-events-auto flex ${stacked ? 'mt-1.5' : compact ? '' : 'gap-1'}`}>
      {PANELS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-expanded={panel === id}
          title={compact ? label : undefined}
          onClick={() => setPanel(panel === id ? null : id)}
          className={`no-tap flex items-center justify-center rounded-full font-semibold transition-colors hover:text-cream ${
            stacked ? 'h-12 flex-1 flex-col gap-0.5 text-[0.8rem]' : `h-11 gap-2 text-[0.95rem] ${compact ? 'w-11' : 'px-4'}`
          } ${panel === id ? 'bg-plum-700 text-cream' : 'text-lilac'}`}
        >
          <span className="relative">
            <Icon className="h-5 w-5" aria-hidden />
            {id === 'scan' && scanning && (
              <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-amber" aria-hidden />
            )}
          </span>
          <span className={compact ? 'sr-only' : 'num whitespace-nowrap'}>
            {label}
            {id === 'messages' && count > 0 ? ` ${count}` : ''}
            {id === 'scan' && scanning ? <span className="sr-only"> (running)</span> : null}
          </span>
        </button>
      ))}
    </nav>
  );
}

/** How much of the arriving message has been heard so far. */
function Arriving() {
  // While sending, the microphone mostly hears this device itself.
  const progress = useStore((s) => (s.transmitting ? null : s.progress));
  if (!progress) return null;
  const pct = Math.min(100, Math.round((progress.have / Math.max(1, progress.need)) * 100));
  return (
    <div className="mt-3 flex items-center gap-3">
      <Bar pct={pct} />
      <span className="num shrink-0 text-[0.95rem] font-semibold">
        {progress.stage === 'header' ? 'Starting' : `${pct}%`}
      </span>
    </div>
  );
}

function useStatus() {
  const { profileId, transmitting, txKind, listening, phase, progress, scanning } = useStore(
    useShallow((s) => ({
      profileId: s.profileId,
      transmitting: s.transmitting,
      txKind: s.txKind,
      listening: s.listening,
      phase: s.phase,
      progress: s.progress,
      scanning: s.scanning,
    })),
  );
  const name = PROFILES[profileId].name;
  if (transmitting) return txKind === 'range test' ? 'Testing the range' : `Sending on ${name}`;
  if (listening) {
    if (progress || phase === 'decoding') return 'Receiving';
    return phase === 'syncing' ? 'Signal found' : `Listening on ${name}`;
  }
  return scanning ? 'Scanning the room' : 'Ready to send';
}

export default function App() {
  useEngineBridge();

  const { profileId, listening, transmitting, scanning, phase, error, notice, setError, setNotice, activeModal, setActiveModal, panel, setPanel } =
    useStore(
      useShallow((s) => ({
        profileId: s.profileId,
        listening: s.listening,
        transmitting: s.transmitting,
        scanning: s.scanning,
        phase: s.phase,
        error: s.error,
        notice: s.notice,
        setError: s.setError,
        setNotice: s.setNotice,
        activeModal: s.activeModal,
        setActiveModal: s.setActiveModal,
        panel: s.panel,
        setPanel: s.setPanel,
      })),
    );
  const receiver = useReceiver();
  const status = useStatus();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [loudest, setLoudest] = useState<number | null>(null);
  const clearing = useRef<HTMLDivElement>(null);
  const closePanel = useCallback(() => setPanel(null), [setPanel]);

  // On a wide screen an open sheet sits beside the terrain, not over it.
  const beside = isDesktop && panel !== null;

  const live = listening || transmitting || scanning;
  useWakeLock(live);

  return (
    <>
      <main
        // A phone's sheet covers everything, so nothing under it may take focus.
        inert={panel !== null && !isDesktop}
        data-phase={listening ? phase : 'stopped'}
        className={`no-print relative isolate flex h-dvh min-h-[35rem] flex-col overflow-hidden ${beside ? 'mr-[460px]' : ''}`}
      >
        <Terrain profileId={profileId} live={live} clearing={clearing} onLoudest={setLoudest} />

        {/* Everything above the canvas lets drags through, except real controls. */}
        <div className="safe-t safe-b pointer-events-none relative flex min-h-0 flex-1 flex-col px-3.5 [--pad:12px] sm:px-8 lg:[--pad:22px]">
          <header className="flex items-center justify-between gap-3">
            <span className="text-xl font-semibold tracking-tight lg:text-[1.4rem]">WhisperWave</span>
            <div className="pointer-events-auto flex items-center gap-2">
              {isDesktop && <PanelNav compact={beside} />}
              {isDesktop && !beside && (
                <button
                  type="button"
                  aria-label="How it works"
                  onClick={() => setActiveModal('guide')}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-lilac transition-colors hover:text-cream"
                >
                  <HelpCircle className="h-5 w-5" aria-hidden />
                </button>
              )}
              <button
                type="button"
                onClick={() => void receiver.toggle()}
                className={`no-tap min-h-11 whitespace-nowrap rounded-full px-5 text-[0.95rem] font-semibold transition-colors ${
                  listening
                    ? 'bg-plum-800 text-cream ring-[1.5px] ring-inset ring-plum-400 hover:bg-plum-700'
                    : 'bg-cream text-plum-950 hover:bg-white'
                }`}
              >
                {listening ? 'Stop listening' : 'Start listening'}
              </button>
            </div>
          </header>

          {error && <Banner tone="error" text={error} onDismiss={() => setError(null)} />}
          {notice && <Banner tone="notice" text={notice} onDismiss={() => setNotice(null)} />}

          <div className="mt-4 flex items-start justify-between gap-8 lg:mt-6 lg:h-0 lg:overflow-visible">
            <div className="w-full lg:w-72">
              <h1 aria-live="polite" className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-tight lg:text-[2.6rem]">
                {status}
              </h1>
              <Arriving />
              <RecentMessages />
            </div>
            {isDesktop && !beside && <Readouts loudest={loudest} />}
          </div>

          <div ref={clearing} className="min-h-0 flex-1" />

          <div className="pointer-events-auto">
            {(!isDesktop || beside) && <SignalStrip />}
            <Dock />
            {!isDesktop && <PanelNav stacked />}
          </div>
        </div>
      </main>

      {/*
        Scan and Translate are mounted once and hidden, never unmounted: the
        scanner's auto-lock and the translation of each arriving message keep
        running while their sheets are closed.
      */}
      <Sheet title="Messages" isOpen={panel === 'messages'} onClose={closePanel}>
        <MessageLog />
      </Sheet>
      <Sheet title="Scan" isOpen={panel === 'scan'} onClose={closePanel}>
        <ScannerPanel />
      </Sheet>
      <Sheet title="Translate" isOpen={panel === 'translate'} onClose={closePanel}>
        <TranslatePanel />
      </Sheet>
      <Sheet title="Settings" isOpen={panel === 'settings'} onClose={closePanel}>
        {panel === 'settings' && <SettingsPanel />}
      </Sheet>

      <GuideModal isOpen={activeModal === 'guide'} onClose={() => setActiveModal(null)} />
      <DiagnosticsModal isOpen={activeModal === 'diagnostics'} onClose={() => setActiveModal(null)} />
      <Receipt />
    </>
  );
}
