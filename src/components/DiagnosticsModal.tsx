import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { engine } from '../audio/engine';
import { LINK_SAMPLE_RATE } from '../dsp/profiles';
import { useStore } from '../store/useStore';
import { Fact, Modal, Section } from './ui';

const kHz = (hz: number) => `${(hz / 1000).toFixed(1)} kHz`;
const db = (v: number, unit: string) => `${v.toFixed(1).replace('-', '−')} ${unit}`;

function Verdict({ ok, yes, no }: { ok: boolean; yes: string; no: string }): ReactNode {
  return <span className={ok ? 'text-mint' : 'text-coral'}>{ok ? yes : no}</span>;
}

export function DiagnosticsModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { sampleRate, listening, phase, snrDb, noiseDb, level, doaAvailable } = useStore(
    useShallow((s) => ({
      sampleRate: s.sampleRate,
      listening: s.listening,
      phase: s.phase,
      snrDb: s.snrDb,
      noiseDb: s.noiseDb,
      level: s.level,
      doaAvailable: s.doaAvailable,
    })),
  );
  const isSecure = typeof window !== 'undefined' && window.isSecureContext;
  const hasWorklet = typeof AudioWorklet !== 'undefined';
  const hasMedia = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const mic = engine.micReport;
  const filtered = !!mic && (mic.echoCancellation || mic.noiseSuppression || mic.autoGainControl);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Check this device">
      <Section title="Browser">
        <dl>
          <Fact label="Secure page (needed for the microphone)" value={<Verdict ok={isSecure} yes="Yes" no="No" />} />
          <Fact label="Microphone access" value={<Verdict ok={hasMedia} yes="Available" no="Blocked" />} />
          <Fact label="Audio processing (AudioWorklet)" value={<Verdict ok={hasWorklet} yes="Supported" no="Missing" />} />
          <Fact label="Device sample rate" value={sampleRate ? kHz(sampleRate) : 'Known once audio starts'} />
          <Fact
            label="Rate used by the link"
            value={`${kHz(LINK_SAMPLE_RATE)}${sampleRate && sampleRate !== LINK_SAMPLE_RATE ? ', converted' : ''}`}
          />
        </dl>
      </Section>

      <Section title="Microphone">
        {listening ? (
          <dl>
            <Fact label="Name" value={mic?.label || 'Unnamed'} />
            <Fact
              label="Voice filters"
              value={mic ? <Verdict ok={!filtered} yes="Off, as needed" no="On, may block messages" /> : '–'}
            />
            <Fact label="Direction finding" value={doaAvailable ? 'Experimental (stereo)' : 'Not possible (mono)'} />
            <Fact label="Level" value={db(20 * Math.log10(Math.max(level, 1e-6)), 'dBFS')} />
            <Fact label="Noise floor" value={Number.isFinite(noiseDb) && noiseDb > -150 ? db(noiseDb, 'dBFS') : '–'} />
            <Fact label="Signal over noise" value={Number.isFinite(snrDb) && snrDb > -50 ? db(snrDb, 'dB') : '–'} />
            <Fact
              label="Receiver"
              value={{ searching: 'Waiting for a signal', syncing: 'Signal found', decoding: 'Receiving' }[phase]}
            />
          </dl>
        ) : (
          <p className="text-[0.95rem] text-lilac">Start listening to check the microphone.</p>
        )}
      </Section>
    </Modal>
  );
}
