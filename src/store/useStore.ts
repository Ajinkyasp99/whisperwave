import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { DecodedMessage, ReceiverPhase } from '../audio/frameAssembler';
import type { FrameProgress } from '../audio/engine';
import { PROFILES, type ProfileId } from '../dsp/profiles';
import type { ScanMode } from '../audio/spectrumScanner';
import { languageOf } from '../i18n/languages';

export interface Received extends DecodedMessage {
  id: string;
  at: number;
  profileId: ProfileId;
}

/** The side sheet open over the terrain, if any. */
export type PanelId = 'messages' | 'scan' | 'translate' | 'settings';

/** The last message this device finished sending. */
export interface Sent {
  id: string;
  text: string;
  at: number;
  profileId: ProfileId;
}

/** One line in the on-the-fly translation feed. */
export interface TranslationEntry {
  id: string;
  at: number;
  /** Where the text came from: a decoded frame, or the room's own speech. */
  origin: 'acoustic' | 'ambient';
  original: string;
  translated: string;
  language: { code: string; name: string; confidence: number };
  engine: 'pending' | 'on-device' | 'passthrough' | 'none';
  note?: string;
  /** Set when this row was produced from a received message. */
  messageId?: string;
}

export type ModalType = 'guide' | 'diagnostics' | null;

interface State {
  profileId: ProfileId;
  volume: number;
  drive: number;
  draft: string;
  panel: PanelId | null;
  /** How far the terrain is turned, in degrees. */
  yaw: number;

  transmitting: boolean;
  txProgress: number;
  txKind: 'message' | 'range test' | null;
  sent: Sent | null;

  listening: boolean;
  phase: ReceiverPhase;
  snrDb: number;
  noiseDb: number;
  level: number;
  progress: FrameProgress | null;

  soundBearing: number;
  soundConfidence: number;
  /** Direction finding needs a stereo track; most microphones are mono. */
  doaAvailable: boolean;
  compassHeading: number | null;

  messages: Received[];
  notice: string | null;
  error: string | null;
  /** The device's audio rate; null until an AudioContext exists to report it. */
  sampleRate: number | null;

  soundAlerts: boolean;
  activeModal: ModalType;
  searchQuery: string;

  scanning: boolean;
  scanMode: ScanMode;
  squelchDb: number;
  autoLock: boolean;
  /** Profile the scanner tuned to on its own, so the UI can say why. */
  lockedBy: string | null;

  autoTranslate: boolean;
  targetLang: string;
  ambientLang: string;
  ambientListening: boolean;
  translations: TranslationEntry[];

  setProfile: (id: ProfileId) => void;
  setVolume: (v: number) => void;
  setDrive: (v: number) => void;
  setDraft: (v: string) => void;
  setPanel: (p: PanelId | null) => void;
  setYaw: (deg: number) => void;
  startTransmit: (kind: 'message' | 'range test') => void;
  /** The transmission ended: played to the end, or stopped part-way. */
  endTransmit: (completed: boolean) => void;
  setTxProgress: (f: number) => void;
  setListening: (on: boolean) => void;
  setMetrics: (m: { phase: ReceiverPhase; snrDb: number; noiseDb: number; level: number }) => void;
  setProgress: (p: FrameProgress | null) => void;
  setSoundDirection: (bearing: number, confidence: number, available: boolean) => void;
  setCompassHeading: (heading: number | null) => void;
  addMessage: (m: DecodedMessage) => void;
  clearMessages: () => void;
  setNotice: (t: string | null) => void;
  setError: (t: string | null) => void;
  setSampleRate: (r: number | null) => void;
  setSoundAlerts: (on: boolean) => void;
  setActiveModal: (m: ModalType) => void;
  setSearchQuery: (q: string) => void;

  setScanning: (on: boolean) => void;
  setScanMode: (m: ScanMode) => void;
  setSquelchDb: (db: number) => void;
  setAutoLock: (on: boolean) => void;
  setLockedBy: (id: string | null) => void;

  setAutoTranslate: (on: boolean) => void;
  setTargetLang: (code: string) => void;
  setAmbientLang: (code: string) => void;
  setAmbientListening: (on: boolean) => void;
  addTranslation: (t: TranslationEntry) => void;
  patchTranslation: (id: string, patch: Partial<TranslationEntry>) => void;
  clearTranslations: () => void;
}

/**
 * Browser storage can be missing or throw (private windows, blocked site data,
 * a full quota). Persistence is a convenience, so every failure is swallowed
 * rather than allowed to break a state update.
 */
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
    } catch {
      /* not persisted this time */
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {
      /* nothing to remove */
    }
  },
};

type StoredMessage = Omit<Received, 'bytes'>;

/** What survives a reload: the message log and the user's settings. */
type Persisted = Pick<
  State,
  | 'profileId'
  | 'volume'
  | 'drive'
  | 'soundAlerts'
  | 'squelchDb'
  | 'autoLock'
  | 'scanMode'
  | 'autoTranslate'
  | 'targetLang'
  | 'ambientLang'
> & { messages: StoredMessage[] };

/** Past this the terrain's near corner swings under the controls. */
export const YAW_LIMIT = 18;

export const useStore = create<State>()(
  persist(
    (set) => ({
      profileId: 'stealth',
      volume: 0.9,
      drive: 2.2,
      draft: '',
      panel: null,
      yaw: -9,

      transmitting: false,
      txProgress: 0,
      txKind: null,
      sent: null,

      listening: false,
      phase: 'searching',
      snrDb: -99,
      noiseDb: -99,
      level: 0,
      progress: null,

      soundBearing: 0,
      soundConfidence: 0,
      doaAvailable: false,
      compassHeading: null,

      messages: [],
      notice: null,
      error: null,
      sampleRate: null,

      soundAlerts: true,
      activeModal: null,
      searchQuery: '',

      scanning: false,
      scanMode: 'wide',
      squelchDb: 9,
      autoLock: true,
      lockedBy: null,

      autoTranslate: true,
      targetLang: 'en',
      ambientLang: defaultAmbientLang(),
      ambientListening: false,
      translations: [],

      setProfile: (profileId) => set({ profileId }),
      setVolume: (volume) => set({ volume }),
      setDrive: (drive) => set({ drive }),
      setDraft: (draft) => set({ draft }),
      setPanel: (panel) => set({ panel }),
      setYaw: (yaw) => set({ yaw: Math.max(-YAW_LIMIT, Math.min(YAW_LIMIT, yaw)) }),
      startTransmit: (txKind) => set({ transmitting: true, txKind, txProgress: 0 }),
      endTransmit: (completed) =>
        set((s) => {
          if (!s.transmitting) return s;
          const idle = { transmitting: false, txKind: null, txProgress: 0 };
          if (!completed || s.txKind !== 'message') return idle;
          // The draft is locked while it plays, so it is still what was sent.
          const at = Date.now();
          return { ...idle, draft: '', sent: { id: `sent-${at}`, text: s.draft, at, profileId: s.profileId } };
        }),
      setTxProgress: (txProgress) => set({ txProgress }),
      setListening: (listening) =>
        set(listening ? { listening } : { listening, phase: 'searching', progress: null, snrDb: -99, soundConfidence: 0 }),
      setMetrics: ({ phase, snrDb, noiseDb, level }) => set({ phase, snrDb, noiseDb, level }),
      setProgress: (progress) => set({ progress }),
      setSoundDirection: (soundBearing, soundConfidence, doaAvailable) =>
        set({ soundBearing, soundConfidence, doaAvailable }),
      setCompassHeading: (compassHeading) => set({ compassHeading }),
      addMessage: (m) =>
        set((s) => {
          // The same frame is sent several times; suppress an identical repeat that
          // lands within a few seconds of the one we already showed.
          const now = Date.now();
          const dupe = s.messages.find((p) => p.text === m.text && now - p.at < 15000);
          if (dupe) return s;
          const entry: Received = {
            ...m,
            id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
            at: now,
            profileId: s.profileId,
          };
          return { messages: [entry, ...s.messages].slice(0, 200) };
        }),
      clearMessages: () => set({ messages: [] }),
      setNotice: (notice) => set({ notice }),
      setError: (error) => set({ error }),
      setSampleRate: (sampleRate) => set({ sampleRate }),
      setSoundAlerts: (soundAlerts) => set({ soundAlerts }),
      setActiveModal: (activeModal) => set({ activeModal }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),

      setScanning: (scanning) => set(scanning ? { scanning } : { scanning, lockedBy: null }),
      setScanMode: (scanMode) => set({ scanMode }),
      setSquelchDb: (squelchDb) => set({ squelchDb }),
      setAutoLock: (autoLock) => set({ autoLock }),
      setLockedBy: (lockedBy) => set({ lockedBy }),

      setAutoTranslate: (autoTranslate) => set({ autoTranslate }),
      setTargetLang: (targetLang) => set({ targetLang }),
      setAmbientLang: (ambientLang) => set({ ambientLang }),
      setAmbientListening: (ambientListening) => set({ ambientListening }),
      addTranslation: (t) => set((s) => ({ translations: [t, ...s.translations].slice(0, 200) })),
      patchTranslation: (id, patch) =>
        set((s) => ({ translations: s.translations.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      clearTranslations: () => set({ translations: [] }),
    }),
    {
      name: 'whisperwave',
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s): Persisted => ({
        profileId: s.profileId,
        volume: s.volume,
        drive: s.drive,
        soundAlerts: s.soundAlerts,
        squelchDb: s.squelchDb,
        autoLock: s.autoLock,
        scanMode: s.scanMode,
        autoTranslate: s.autoTranslate,
        targetLang: s.targetLang,
        ambientLang: s.ambientLang,
        // Raw bytes do not survive JSON; they are the UTF-8 of the text anyway.
        messages: s.messages.map(({ bytes: _bytes, ...rest }) => rest),
      }),
      merge: (stored, current) => {
        const p = (stored ?? {}) as Partial<Persisted>;
        return {
          ...current,
          ...p,
          profileId: p.profileId && PROFILES[p.profileId] ? p.profileId : current.profileId,
          messages: Array.isArray(p.messages)
            ? p.messages.map((m) => ({ ...m, bytes: new TextEncoder().encode(m.text) }))
            : current.messages,
        };
      },
    },
  ),
);

/** Start the ambient recogniser on the browser's own language when we can. */
function defaultAmbientLang(): string {
  if (typeof navigator === 'undefined') return 'en';
  const code = (navigator.language ?? 'en').split('-')[0];
  return languageOf(code) ? code : 'en';
}

export const profileOf = (id: ProfileId) => PROFILES[id];
