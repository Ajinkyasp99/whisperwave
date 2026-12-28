import { useShallow } from 'zustand/react/shallow';
import { YAW_LIMIT, useStore } from '../store/useStore';
import { Fact, Slider } from './ui';

const minus = (v: number, digits = 0) => v.toFixed(digits).replace('-', '−');

/** Signal strength, shared by the wide and narrow layouts. */
function useSignal() {
  const { listening, snrDb, noiseDb } = useStore(
    useShallow((s) => ({ listening: s.listening, snrDb: s.snrDb, noiseDb: s.noiseDb })),
  );
  const heard = listening && Number.isFinite(snrDb) && snrDb > -50;
  return {
    snr: heard ? `${minus(snrDb, 1)} dB` : '–',
    // 38 dB is as strong as a link in the same room gets.
    pct: heard ? Math.max(2, Math.min(100, (snrDb / 38) * 100)) : 0,
    floor: listening && Number.isFinite(noiseDb) && noiseDb > -150 ? `${minus(noiseDb)} dBFS` : '–',
  };
}

export function Bar({ pct }: { pct: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-plum-600">
      <div className="h-full rounded-full bg-amber transition-[width] duration-200" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Readouts({ loudest }: { loudest: number | null }) {
  const { snr, pct, floor } = useSignal();
  const yaw = useStore((s) => s.yaw);
  const setYaw = useStore((s) => s.setYaw);

  return (
    <section aria-label="Signal" className="pointer-events-auto w-60">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-[0.95rem] text-lilac">Signal over noise</span>
        <span className="num whitespace-nowrap text-3xl font-semibold tracking-tight">{snr}</span>
      </div>
      <Bar pct={pct} />
      <dl className="my-4">
        <Fact label="Noise floor" value={floor} />
        <Fact label="Loudest pitch" value={loudest === null ? '–' : `${(loudest / 1000).toFixed(1)} kHz`} />
      </dl>
      <Slider label="Turn the view" value={yaw} min={-YAW_LIMIT} max={YAW_LIMIT} step={1} onChange={setYaw} />
    </section>
  );
}

export function SignalStrip() {
  const { snr, pct } = useSignal();
  return (
    <div className="mb-2.5 flex items-center gap-3 px-2">
      <span className="text-sm text-lilac">Signal</span>
      <Bar pct={pct} />
      <span className="num w-16 shrink-0 whitespace-nowrap text-right text-base font-semibold">{snr}</span>
    </div>
  );
}
