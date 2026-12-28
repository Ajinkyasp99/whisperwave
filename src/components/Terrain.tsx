import { useEffect, useRef, type RefObject } from 'react';
import { engine } from '../audio/engine';
import { PROFILES, deriveParams, type ProfileId } from '../dsp/profiles';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useStore } from '../store/useStore';
import { drawTerrain } from '../viz/terrainRenderer';
import { COLUMNS, ROWS, fillMicRow, loudestHz, mergeOutputRow } from '../viz/terrainRows';

const FRAME_MS = 32;
/** With reduced motion the picture still updates, but in slow steps. */
const CALM_FRAME_MS = 400;
const PEAK_MS = 250;

/**
 * The live sound around this device, as a landscape.
 *
 * Reads the analysers directly instead of going through the store: thirty
 * frames a second must not re-render React.
 */
export function Terrain({
  profileId,
  live,
  clearing,
  onLoudest,
}: {
  profileId: ProfileId;
  live: boolean;
  /** The empty part of the layout the terrain should sit in. */
  clearing: RefObject<HTMLElement | null>;
  onLoudest: (hz: number | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ x: number; yaw: number } | null>(null);
  const yaw = useStore((s) => s.yaw);
  const setYaw = useStore((s) => s.setYaw);
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');

  // The draw loop runs for the component's life and reads the latest props here.
  const props = useRef({ profileId, live, yaw, calm, onLoudest });
  const dirty = useRef(true);
  useEffect(() => {
    props.current = { profileId, live, yaw, calm, onLoudest };
    dirty.current = true;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const area = clearing.current;
    const g = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !area || !g) return;

    const rows = Array.from({ length: ROWS }, () => new Float32Array(COLUMNS));
    let spectrum = new Float32Array(0);
    let output = new Float32Array(0);
    let floor = new Float32Array(0);
    /** Rows of silence still to scroll through before the loop can rest. */
    let settling = 0;
    let lastFrame = 0;
    let lastPeak = 0;
    let raf = 0;

    const observer = new ResizeObserver(() => {
      dirty.current = true;
    });
    observer.observe(canvas);
    observer.observe(area);

    const pushRow = () => {
      const row = rows.pop();
      if (!row) return;
      rows.unshift(row);
      row.fill(0);
      const mic = engine.micAnalyser;
      if (mic) {
        if (spectrum.length !== mic.frequencyBinCount) {
          spectrum = new Float32Array(mic.frequencyBinCount);
          floor = new Float32Array(mic.frequencyBinCount).fill(NaN);
        }
        mic.getFloatFrequencyData(spectrum);
        fillMicRow(row, spectrum, floor);
      }
      const out = engine.outputAnalyser;
      if (out) {
        if (output.length !== out.frequencyBinCount) output = new Float32Array(out.frequencyBinCount);
        out.getFloatFrequencyData(output);
        mergeOutputRow(row, output);
      }
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const p = props.current;
      if (p.live) settling = ROWS;
      const moving = p.live || settling > 0;
      if (!moving && !dirty.current) return;

      const due = now - lastFrame >= (p.calm ? CALM_FRAME_MS : FRAME_MS);
      if (!due && !dirty.current) return;
      if (moving && due) {
        lastFrame = now;
        pushRow();
        if (!p.live) settling--;
        if (now - lastPeak >= PEAK_MS) {
          lastPeak = now;
          p.onLoudest(p.live ? loudestHz(rows[0], engine.sampleRate / 2) : null);
        }
      }
      dirty.current = false;

      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, box.width < 700 ? 2 : 1.5);
      const w = Math.round(box.width * dpr);
      const h = Math.round(box.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const free = area.getBoundingClientRect();
      const params = deriveParams(PROFILES[p.profileId]);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawTerrain(g, rows, {
        width: box.width,
        height: box.height,
        top: free.top - box.top,
        bottom: free.bottom - box.top,
        yawDeg: p.yaw,
        axisHz: engine.sampleRate / 2,
        bandLow: params.bandLow,
        bandHigh: params.bandHigh,
      });
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [clearing]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Live 3D view of the sound around this device: low pitch on the left, high pitch on the right, newest sound in front."
      className="absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, yaw };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current) setYaw(Math.round(drag.current.yaw + (e.clientX - drag.current.x) / 8));
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    />
  );
}
