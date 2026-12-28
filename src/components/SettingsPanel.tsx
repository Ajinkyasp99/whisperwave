import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { driveGainDb } from '../dsp/modulator';
import { PROFILES, deriveParams } from '../dsp/profiles';
import { startRangeTest, stopTransmit } from '../hooks/useTransmit';
import { useStore } from '../store/useStore';
import { DirectionReadout } from './DirectionReadout';
import { Button, Fact, Note, Section, Slider, Toggle } from './ui';

export function SettingsPanel() {
  const { profileId, volume, setVolume, drive, setDrive, transmitting, txKind, txProgress, listening, level, soundAlerts, setSoundAlerts, setActiveModal } =
    useStore(
      useShallow((s) => ({
        profileId: s.profileId,
        volume: s.volume,
        setVolume: s.setVolume,
        drive: s.drive,
        setDrive: s.setDrive,
        transmitting: s.transmitting,
        txKind: s.txKind,
        txProgress: s.txProgress,
        listening: s.listening,
        level: s.level,
        soundAlerts: s.soundAlerts,
        setSoundAlerts: s.setSoundAlerts,
        setActiveModal: s.setActiveModal,
      })),
    );
  const profile = PROFILES[profileId];
  const params = useMemo(() => deriveParams(profile), [profile]);
  const testing = transmitting && txKind === 'range test';

  return (
    <>
      <Section title="Sending">
        <Slider
          label="Volume"
          value={volume}
          min={0.1}
          max={1}
          step={0.01}
          onChange={setVolume}
          format={(v) => `${Math.round(v * 100)}%`}
        />
        {profile.inaudible ? (
          <Note>Boost is off on {profile.name}, because it would make the silent signal audible.</Note>
        ) : (
          <Slider
            label="Boost"
            value={drive}
            min={1}
            max={5}
            step={0.1}
            onChange={setDrive}
            format={(v) => (v <= 1.05 ? 'Off' : `+${driveGainDb(v).toFixed(1)} dB`)}
          />
        )}
        <div className="mt-2">
          <Note>Turn this device&apos;s own volume up to 80–100% as well, and point its speaker at the other device.</Note>
        </div>
      </Section>

      <Section title="Range test">
        <Note>
          Plays a steady signal for 12 seconds. Carry the listening device away and watch its signal reading to see how
          far {profile.name} reaches.
        </Note>
        <Button
          onClick={testing ? stopTransmit : () => void startRangeTest()}
          disabled={transmitting && !testing}
          className="mt-3 w-full"
        >
          {testing ? `Stop range test, ${Math.round(txProgress * 100)}%` : 'Start range test'}
        </Button>
      </Section>

      <Section title="Receiving">
        <dl>
          <Fact
            label="Microphone level"
            value={listening ? `${(20 * Math.log10(Math.max(level, 1e-6))).toFixed(0).replace('-', '−')} dBFS` : 'Off'}
          />
        </dl>
        <Toggle label="Play a sound when a message arrives" checked={soundAlerts} onChange={setSoundAlerts} />
        <DirectionReadout />
      </Section>

      <Section title={`${profile.name} in detail`}>
        <dl>
          <Fact label="Pitch" value={`${(params.bandLow / 1000).toFixed(1)}–${(params.bandHigh / 1000).toFixed(1)} kHz`} />
          <Fact label="Speed" value={`${params.bitsPerSecond.toFixed(0)} bits per second`} />
          <Fact label="Longest message" value={`${params.maxPayloadBytes} bytes`} />
          <Fact label="Each message is sent" value={params.repeats === 1 ? 'Once' : `${params.repeats} times`} />
          <Fact label="Can repair" value={`${params.parity / 2} damaged bytes`} />
          <Fact label="Chirp length" value={`${(params.symbolSeconds * 1000).toFixed(1)} ms`} />
          <Fact label="Spreading factor" value={params.sf} />
        </dl>
      </Section>

      <Section title="Help">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setActiveModal('guide')}>How it works</Button>
          <Button onClick={() => setActiveModal('diagnostics')}>Check this device</Button>
        </div>
      </Section>
    </>
  );
}
