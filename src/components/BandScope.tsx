import { useEffect, useRef } from 'react';
import { spectrumScanner } from '../audio/spectrumScanner';
import type { ProfileBand } from '../dsp/emitters';

/** Quiet to loud, the terrain's colours over the ground. */
const WATERFALL = [
  [24, 10, 49],
  [94, 46, 134],
  [188, 63, 134],
  [251, 132, 80],
  [255, 199, 110],
  [255, 246, 214],
];

/**
 * Panoramic scope for the ambient scanner.
 *
 * Unlike the terrain, which is there to be read at a glance, this one has a
 * precise scale, and its window moves when the sweep steps between bands. Everything is drawn against the
 * measured noise floor rather than full scale, because a 12 dB carrier at
 * -70 dBFS is invisible on an absolute scale and is exactly what the scanner
 * is looking for.
 */
export function BandScope({
  bands,
  active,
  onPickChannel,
}: {
  bands: ProfileBand[];
  active: boolean;
  onPickChannel?: (index: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The draw loop reads the latest bands without restarting on every change.
  const bandsRef = useRef(bands);
  useEffect(() => {
    bandsRef.current = bands;
  }, [bands]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let raf = 0;
    let topDb = -30;
    let botDb = -110;

    const dpr = () => Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const r = dpr();
      const w = Math.max(1, Math.floor(canvas.clientWidth * r));
      const h = Math.max(1, Math.floor(canvas.clientHeight * r));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        ctx.fillStyle = '#180a31';
        ctx.fillRect(0, 0, w, h);
      }
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      // The scan sheet is closed: nothing to paint.
      if (!canvas.clientWidth) return;
      resize();

      const w = canvas.width;
      const h = canvas.height;
      const px = dpr();
      // Trace, then a strip for the scale, then the history. The scale needs its
      // own strip: drawn on the history it would be scrolled down with it.
      const specH = Math.round(h * 0.55);
      const fallTop = specH + Math.round(20 * px);
      const fallH = h - fallTop;

      ctx.fillStyle = '#180a31';
      ctx.fillRect(0, 0, w, fallTop);

      const spec = spectrumScanner.spectrumDb;
      const floor = spectrumScanner.floorDb;
      const binHz = spectrumScanner.binHz;

      if (!active || !spec || !floor || !binHz) {
        ctx.fillRect(0, fallTop, w, fallH);
        return;
      }

      const { lo, hi } = spectrumScanner.view;
      const span = Math.max(1, hi - lo);
      const xOf = (f: number) => ((f - lo) / span) * w;
      const binOf = (f: number) => Math.max(0, Math.min(spec.length - 1, Math.round(f / binHz)));

      // Vertical scale follows the floor and the loudest thing on screen, so
      // the trace fills the box whether the room is silent or a siren.
      let peak = -160;
      let floorSum = 0;
      let counted = 0;
      for (let x = 0; x < w; x += 2) {
        const b = binOf(lo + (span * x) / w);
        const v = spec[b];
        if (Number.isFinite(v) && v > peak) peak = v;
        floorSum += floor[b];
        counted++;
      }
      const floorAvg = counted ? floorSum / counted : -120;
      topDb += (Math.max(peak + 6 + (peak - floorAvg) * 0.35, floorAvg + 24) - topDb) * 0.08;
      botDb += (floorAvg - 10 - botDb) * 0.08;
      const yOf = (db: number) => specH - ((db - botDb) / Math.max(6, topDb - botDb)) * (specH - 2);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, specH);
      ctx.clip();

      // WhisperWave profile bands, so their occupancy is readable at a glance.
      // Ghost sits inside Stealth, so the names are staggered over two rows -
      // side by side they collide into an unreadable smear.
      ctx.font = `600 ${Math.round(11 * px)}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      let bandRow = 0;
      for (const b of bandsRef.current) {
        const x0 = xOf(b.low);
        const x1 = xOf(b.high);
        if (x1 < 0 || x0 > w) continue;
        ctx.fillStyle = 'rgba(255,199,110,0.1)';
        ctx.fillRect(x0, 0, Math.max(1, x1 - x0), specH);
        ctx.strokeStyle = 'rgba(255,199,110,0.35)';
        ctx.setLineDash([3 * px, 3 * px]);
        ctx.beginPath();
        ctx.moveTo(Math.round(x0) + 0.5, 0);
        ctx.lineTo(Math.round(x0) + 0.5, specH);
        ctx.moveTo(Math.round(x1) + 0.5, 0);
        ctx.lineTo(Math.round(x1) + 0.5, specH);
        ctx.stroke();
        ctx.setLineDash([]);
        if (x1 - x0 > 34 * px) {
          ctx.fillStyle = '#dccbf0';
          ctx.fillText(b.name, x0 + 4 * px, (bandRow % 2 === 0 ? 14 : 28) * px);
          bandRow++;
        }
      }

      // Squelch line: everything above it is a detection.
      const squelch = spectrumScanner.squelch;
      ctx.strokeStyle = 'rgba(255, 160, 140, 0.7)';
      ctx.setLineDash([5 * px, 4 * px]);
      ctx.lineWidth = px;
      ctx.beginPath();
      for (let x = 0; x < w; x += 3) {
        const y = yOf(floor[binOf(lo + (span * x) / w)] + squelch);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Noise floor.
      ctx.strokeStyle = 'rgba(220,203,240,0.4)';
      ctx.beginPath();
      for (let x = 0; x < w; x += 3) {
        const y = yOf(floor[binOf(lo + (span * x) / w)]);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Live trace.
      ctx.beginPath();
      ctx.moveTo(0, specH);
      for (let x = 0; x < w; x++) {
        const v = spec[binOf(lo + (span * x) / w)];
        ctx.lineTo(x, yOf(Number.isFinite(v) ? v : botDb));
      }
      ctx.lineTo(w, specH);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 0, 0, specH);
      grad.addColorStop(0, '#fb8450');
      grad.addColorStop(0.75, 'rgba(154,56,144,0.45)');
      grad.addColorStop(1, 'rgba(74,42,120,0.1)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fb8450';
      ctx.lineWidth = Math.max(1.1, px * 0.85);
      ctx.stroke();

      // Emitter markers, strongest first. Labels are dropped rather than
      // overprinted when two emitters land within a label's width of each
      // other - a pile of unreadable digits is worse than no number.
      const tracks = spectrumScanner.tracks.slice(0, 7);
      const labelled: Array<{ from: number; to: number }> = [];
      ctx.font = `700 ${Math.round(11 * px)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      for (const t of tracks) {
        const x = xOf(t.freq);
        if (x < 0 || x > w) continue;
        const isWave = t.kind === 'whisperwave';
        const color = isWave ? '#ffc76e' : t.present ? '#fff4ea' : 'rgba(255,244,234,0.45)';
        const y = yOf(t.levelDb);
        ctx.strokeStyle = color;
        ctx.lineWidth = px;
        ctx.beginPath();
        ctx.moveTo(x, Math.max(0, y - 12 * px));
        ctx.lineTo(x, Math.min(specH, y + 4 * px));
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 2.2 * px, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        const label = t.freq >= 1000 ? `${(t.freq / 1000).toFixed(2)}k` : `${Math.round(t.freq)}`;
        const half = ctx.measureText(label).width / 2 + 3 * px;
        const box = { from: x - half, to: x + half };
        if (labelled.some((l) => box.from < l.to && box.to > l.from)) continue;
        labelled.push(box);
        ctx.fillStyle = color;
        ctx.fillText(label, x, Math.max(11 * px, y - 15 * px));
      }
      ctx.restore();

      /* --------------------------- waterfall --------------------------- */
      if (fallH > 2) {
        ctx.drawImage(canvas, 0, fallTop, w, fallH - 1, 0, fallTop + 1, w, fallH - 1);
        const row = ctx.createImageData(w, 1);
        for (let x = 0; x < w; x++) {
          const b = binOf(lo + (span * x) / w);
          const excess = (Number.isFinite(spec[b]) ? spec[b] : -160) - floor[b];
          const t = Math.max(0, Math.min(1, excess / 42)) ** 1.35;
          const i = x * 4;
          const pos = t * (WATERFALL.length - 1);
          const from = WATERFALL[Math.min(WATERFALL.length - 2, Math.floor(pos))];
          const to = WATERFALL[Math.min(WATERFALL.length - 1, Math.floor(pos) + 1)];
          const u = Math.min(1, pos - Math.min(WATERFALL.length - 2, Math.floor(pos)));
          for (let k = 0; k < 3; k++) row.data[i + k] = from[k] + (to[k] - from[k]) * u;
          row.data[i + 3] = 255;
        }
        ctx.putImageData(row, 0, fallTop);
      }

      /* ------------------------- frequency axis ------------------------- */
      const steps = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
      const step = steps.find((s) => span / s <= 8) ?? 10000;
      ctx.font = `600 ${Math.round(11 * px)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      for (let f = Math.ceil(lo / step) * step; f <= hi; f += step) {
        const x = xOf(f);
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = px;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, specH);
        ctx.lineTo(Math.round(x) + 0.5, specH + 4 * px);
        ctx.stroke();
        ctx.fillStyle = '#fff4ea';
        const label = f >= 1000 ? `${(f / 1000).toFixed(f % 1000 === 0 ? 0 : 1)}k` : `${f}`;
        const half = ctx.measureText(label).width / 2 + 2 * px;
        ctx.fillText(label, Math.max(half, Math.min(w - half, x)), specH + 15 * px);
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  const pick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onPickChannel || !spectrumScanner.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const { lo, hi } = spectrumScanner.view;
    const freq = lo + ((e.clientX - rect.left) / rect.width) * (hi - lo);
    const index = spectrumScanner.channelList.findIndex((c) => freq >= c.low && freq < c.high);
    if (index >= 0) onPickChannel(index);
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={pick}
      role="img"
      aria-label="Live spectrum of the room, with recent history below it"
      className="block h-64 w-full cursor-crosshair rounded-2xl bg-plum-950"
    />
  );
}
