import { useMemo } from 'react';
import { spectrumScanner } from '../audio/spectrumScanner';
import type { EmitterTrack } from '../dsp/emitters';
import { fmtHz } from '../dsp/emitters';
import { PROFILES, type ProfileId } from '../dsp/profiles';
import { useSpectrumScanner } from '../hooks/useSpectrumScanner';
import { useStore } from '../store/useStore';
import { BandScope } from './BandScope';
import { Button, Fact, Note, Section, Segmented, Slider, Toggle } from './ui';

/**
 * Everything the microphone can hear, with each lasting sound named. When one
 * turns out to be a WhisperWave signal it is handed straight to the receiver.
 */
export function ScannerPanel() {
  const { frame, scanning, start, stop, tuneTo, bands } = useSpectrumScanner();
  const scanMode = useStore((s) => s.scanMode);
  const setScanMode = useStore((s) => s.setScanMode);
  const squelchDb = useStore((s) => s.squelchDb);
  const setSquelchDb = useStore((s) => s.setSquelchDb);
  const autoLock = useStore((s) => s.autoLock);
  const setAutoLock = useStore((s) => s.setAutoLock);
  const profileId = useStore((s) => s.profileId);
  const sampleRate = useStore((s) => s.sampleRate);
  const listening = useStore((s) => s.listening);

  const summary = scanning ? (frame?.summary ?? null) : null;
  const tracks = useMemo(() => frame?.tracks ?? [], [frame]);
  const carrier = frame?.carrier ?? null;
  const nyquist = (sampleRate ?? 48000) / 2;
  const channel = scanMode === 'wide' ? null : (frame?.channel ?? null);

  // One transmission fragments into many peaks in the FFT, so a band that is
  // carrying WhisperWave is listed once, as its strongest fragment.
  const visible = useMemo(() => {
    const seenProfiles = new Set<string>();
    const rows: EmitterTrack[] = [];
    for (const t of tracks) {
      if (t.snrDb < squelchDb - 2) continue;
      if (t.kind === 'whisperwave' && t.profileId) {
        if (seenProfiles.has(t.profileId)) continue;
        seenProfiles.add(t.profileId);
      }
      rows.push(t);
      if (rows.length >= 12) break;
    }
    return rows;
  }, [tracks, squelchDb]);

  const pickChannel = (index: number) => {
    spectrumScanner.selectChannel(index);
    setScanMode('hold');
  };

  return (
    <>
      <Button
        variant={scanning ? 'plain' : 'accent'}
        onClick={() => (scanning ? stop() : void start())}
        className="w-full"
      >
        {scanning ? 'Stop scanning' : 'Scan the room'}
      </Button>

      {!scanning && (
        <div className="mt-4">
          <Note>
            Scanning names the lasting sounds around you: hum, beeps, voices, or another device sending with
            WhisperWave. It hears sound from 0 to {(nyquist / 1000).toFixed(0)} kHz, not radio.
          </Note>
        </div>
      )}

      {carrier && (
        <div className="mt-5 flex items-center gap-4 rounded-2xl bg-amber p-4 text-plum-950">
          <div className="min-w-0 flex-1">
            <p className="font-bold">Someone is sending on {carrier.profileName}</p>
            <p className="num mt-0.5 text-sm">
              {fmtHz(carrier.freq)}, {carrier.snrDb.toFixed(0)} dB over the noise
            </p>
          </div>
          {profileId === carrier.profileId && listening ? (
            <span className="font-semibold">Receiving</span>
          ) : (
            <Button onClick={() => void tuneTo(carrier.profileId as ProfileId)}>Receive it</Button>
          )}
        </div>
      )}

      {scanning && (
        <div className="mt-5">
          <BandScope bands={bands} active={scanning} onPickChannel={pickChannel} />
          <p className="num mt-2 text-sm text-lilac">
            {channel
              ? `${channel.name}, ${fmtHz(channel.low)} to ${fmtHz(channel.high)}${frame?.holding ? '. Paused on a sound' : ''}`
              : 'The whole range. Tap the picture to stay on one band.'}
          </p>
        </div>
      )}

      <Section title="What to watch">
        <Segmented
          ariaLabel="What to watch"
          value={scanMode}
          onChange={setScanMode}
          options={[
            { value: 'wide', label: 'Everything' },
            { value: 'sweep', label: 'Each band' },
            { value: 'hold', label: 'One band' },
          ]}
        />
        <div className="mt-4">
          <Slider
            label="Ignore sounds below"
            value={squelchDb}
            min={4}
            max={26}
            step={1}
            onChange={setSquelchDb}
            format={(v) => `${v} dB`}
          />
        </div>
        <Toggle
          label="Receive automatically"
          hint="Switches to the right range and starts receiving when another device sends."
          checked={autoLock}
          onChange={setAutoLock}
        />
      </Section>

      {scanning && (
        <Section
          title="Sounds found"
          aside={<span className="num text-[0.95rem] text-lilac">{visible.length}</span>}
        >
          {visible.length === 0 ? (
            <Note>Nothing stands out from the noise. Lower the limit above to hear quieter sounds.</Note>
          ) : (
            <ul className="space-y-5">
              {visible.map((t) => (
                <EmitterRow key={t.id} track={t} squelchDb={squelchDb} onTune={tuneTo} />
              ))}
            </ul>
          )}
        </Section>
      )}

      {summary && (
        <Section title="The room">
          <dl>
            <Fact label="Voices" value={summary.voiceSnrDb > 4 ? 'Heard' : 'Quiet'} />
            <Fact label="Above human hearing" value={summary.ultrasonicSnrDb > 3 ? 'Active' : 'Clear'} />
            <Fact
              label="Range in use"
              value={`${(summary.occupancy * 100).toFixed(1)}%${summary.occupancy > 0.12 ? ', busy' : ''}`}
            />
            <Fact label="Noise floor" value={`${summary.noiseFloorDb.toFixed(0).replace('-', '−')} dBFS`} />
            <Fact label="Loudest pitch" value={`${(summary.peakFreq / 1000).toFixed(2)} kHz`} />
          </dl>
        </Section>
      )}

      <Section title="Using a radio">
        <Note>
          To scan radio signals, play a radio receiver into this device&apos;s audio input. Its sounds are then named
          here like any others.
        </Note>
      </Section>
    </>
  );
}

function EmitterRow({
  track,
  squelchDb,
  onTune,
}: {
  track: EmitterTrack;
  squelchDb: number;
  onTune: (id: ProfileId) => void;
}) {
  const strength = Math.max(0, Math.min(1, (track.snrDb - squelchDb) / 34));
  const age = Math.max(0, (track.lastSeen - track.firstSeen) / 1000);
  const profile = track.profileId ? PROFILES[track.profileId as ProfileId] : undefined;
  const drifting = Math.abs(track.driftHzPerSec) > 40;

  return (
    <li className={track.present ? '' : 'opacity-65'}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold text-cream">{track.label}</span>
        <span className="num shrink-0 font-semibold text-amber">{fmtHz(track.freq)}</span>
      </div>
      <div className="my-2 h-1.5 overflow-hidden rounded-full bg-plum-700">
        <div
          className="h-full rounded-full bg-amber transition-[width] duration-200"
          style={{ width: `${Math.max(4, strength * 100)}%` }}
        />
      </div>
      <p className="text-sm leading-relaxed text-lilac">{track.detail}</p>
      <p className="num mt-1 text-sm text-lilac">
        {track.snrDb.toFixed(0)} dB over the noise, {fmtHz(track.bandwidth)} wide, on{' '}
        {Math.round(track.dutyCycle * 100)}% of the time, {age < 1 ? 'just appeared' : `for ${age.toFixed(0)} s`}
        {drifting &&
          `, ${track.driftHzPerSec > 0 ? 'rising' : 'falling'} ${Math.abs(Math.round(track.driftHzPerSec))} Hz/s`}
      </p>
      {profile && (
        <Button onClick={() => onTune(profile.id)} className="mt-3">
          Receive on {profile.name}
        </Button>
      )}
    </li>
  );
}
