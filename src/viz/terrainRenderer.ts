/**
 * Draws the terrain: pitch across, time running away from the viewer, loudness
 * as height. Plain 2D canvas, painted far to near so nearer rows hide the ones
 * behind them.
 */

import { COLUMNS, ROWS } from './terrainRows';

export interface TerrainView {
  width: number;
  height: number;
  /** The free area between the header and the controls, in canvas pixels. */
  top: number;
  bottom: number;
  yawDeg: number;
  /** Pitch at the right-hand edge. */
  axisHz: number;
  bandLow: number;
  bandHigh: number;
}

/** Quiet to loud. */
const RAMP = [
  '#4A2A78', '#5E2E86', '#7A3390', '#9A3890', '#BC3F86', '#DB4C74',
  '#F0645F', '#FB8450', '#FFA654', '#FFC76E', '#FFE29A', '#FFF6D6',
];
const AMBER = '#FFC76E';

/** Half the slab's width, and the camera's distance from its centre. */
const HALF = 0.95;
const DISTANCE = 2.2;

const xs = new Float32Array(COLUMNS);
const ys = new Float32Array(COLUMNS);

export function drawTerrain(g: CanvasRenderingContext2D, rows: Float32Array[], view: TerrainView): void {
  const { width: w, height: h, top, axisHz } = view;
  const narrow = w < 700;
  const labelPx = narrow ? 13 : 15;
  const near = view.bottom - labelPx - 10;
  const room = Math.max(80, near - top);

  const yaw = (view.yawDeg * Math.PI) / 180;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);

  // Fit the width first, then tilt the camera until the slab fills the height.
  const focal = narrow ? w * 0.6 : Math.min(w, 1500) * 0.55;
  const scaleNear = focal / (DISTANCE - 1);
  const scaleFar = focal / (DISTANCE + 1);
  const camera = Math.max(0.3, Math.min(2.4, (room * 0.66) / (scaleNear - scaleFar)));
  const peak = (room * 0.42) / scaleNear;
  const slab = Math.max(14, Math.min(24, w * 0.02)) / scaleNear;
  // Turning swings one corner towards the viewer; keep that corner in view.
  const scaleCorner = focal / (DISTANCE - cos - HALF * Math.abs(sin));
  const horizon = near - (camera + slab) * scaleCorner;

  const project = (x: number, z: number, y: number): [number, number] => {
    const s = focal / (DISTANCE + x * sin + z * cos);
    return [w / 2 + (x * cos - z * sin) * s, horizon + (camera - y) * s];
  };
  const xOf = (hz: number) => (Math.min(hz, axisHz) / axisHz) * 2 * HALF - HALF;

  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2C1552');
  sky.addColorStop(0.34, '#3B1A60');
  sky.addColorStop(0.44, '#241043');
  sky.addColorStop(1, '#180A31');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  const lo = xOf(view.bandLow);
  const hi = xOf(view.bandHigh);
  g.lineJoin = 'round';

  for (let r = ROWS - 1; r >= 0; r--) {
    const z = (r / ROWS) * 2 - 1;
    const age = r / ROWS;
    // The oldest rows sink and fade out instead of vanishing at the edge.
    const fade = Math.min(1, (ROWS - r) / 9);
    const row = rows[r];
    for (let c = 0; c < COLUMNS; c++) {
      const p = project((c / (COLUMNS - 1)) * 2 * HALF - HALF, z, row[c] * peak * fade);
      xs[c] = p[0];
      ys[c] = p[1];
    }

    const left = project(-HALF, z, -slab);
    const right = project(HALF, z, -slab);
    g.beginPath();
    g.moveTo(left[0], left[1]);
    for (let c = 0; c < COLUMNS; c++) g.lineTo(xs[c], ys[c]);
    g.lineTo(right[0], right[1]);
    g.closePath();
    g.fillStyle = age < 0.35 ? '#1D0D39' : age < 0.7 ? '#22103F' : '#281347';
    g.fill();

    // The tuned band, laid on the ground as a lit lane.
    const a = project(lo, z, 0);
    const b = project(hi, z, 0);
    const c1 = project(hi, z + 2 / ROWS, 0);
    const d = project(lo, z + 2 / ROWS, 0);
    g.globalAlpha = 0.16 * fade;
    g.fillStyle = AMBER;
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.lineTo(c1[0], c1[1]);
    g.lineTo(d[0], d[1]);
    g.fill();

    // One stroke per run of equal colour keeps this to a few hundred paths.
    g.globalAlpha = fade * (1 - age * 0.5);
    g.lineWidth = 0.7 + 1.1 * (1 - age);
    let shade = -1;
    for (let c = 0; c < COLUMNS - 1; c++) {
      const next = Math.min(RAMP.length - 1, Math.floor(Math.max(row[c], row[c + 1]) * RAMP.length));
      if (next !== shade) {
        if (shade >= 0) g.stroke();
        shade = next;
        g.strokeStyle = RAMP[shade];
        g.beginPath();
        g.moveTo(xs[c], ys[c]);
      }
      g.lineTo(xs[c + 1], ys[c + 1]);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  // The cut front face. The loop ended on the nearest row, so xs/ys still hold it.
  const frontLeft = project(-HALF, -1, -slab);
  const frontRight = project(HALF, -1, -slab);
  const face = g.createLinearGradient(0, near - room * 0.5, 0, near);
  face.addColorStop(0, '#6B3590');
  face.addColorStop(1, '#3E1F69');
  g.fillStyle = face;
  g.beginPath();
  g.moveTo(frontLeft[0], frontLeft[1]);
  for (let c = 0; c < COLUMNS; c++) g.lineTo(xs[c], ys[c]);
  g.lineTo(frontRight[0], frontRight[1]);
  g.closePath();
  g.fill();

  const from = project(lo, -1, -slab);
  const to = project(hi, -1, -slab);
  g.strokeStyle = AMBER;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(from[0], from[1]);
  g.lineTo(to[0], to[1]);
  g.stroke();

  g.font = `500 ${labelPx}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.fillStyle = '#DCCBF0';
  const step = narrow ? 6 : 4;
  for (let k = 0; k * 1000 <= axisHz; k += step) {
    const p = project(xOf(k * 1000), -1, -slab);
    const last = (k + step) * 1000 > axisHz;
    g.fillText(last ? `${k} kHz` : `${k}`, Math.max(12, Math.min(w - 28, p[0])), p[1] + labelPx + 5);
  }
}
