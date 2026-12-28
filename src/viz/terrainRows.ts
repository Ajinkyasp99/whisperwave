/**
 * Turns analyser snapshots into the rows of the terrain.
 *
 * A row is one instant of sound: COLUMNS heights from 0 to 1, low pitch first.
 * Pure functions over plain arrays, so the test suite can drive them headless.
 */

import { estimateNoiseFloor } from '../dsp/spectrumScan';

export const COLUMNS = 132;
export const ROWS = 64;

/** How far above the noise floor, in dB, fills the full height. */
const MIC_SPAN_DB = 44;
/**
 * A muted or digitally silent input has a "floor" of rounding noise. Measuring
 * against that would turn nothing at all into mountains.
 */
const QUIETEST_FLOOR_DB = -108;
/** The output is clean, so it is drawn on a fixed scale instead. */
const OUTPUT_FLOOR_DB = -82;
const OUTPUT_SPAN_DB = 58;

const KNEE = 0.6;

/** Linear up to the knee, then eased, so a very strong signal keeps its shape instead of flattening. */
function height(v: number): number {
  if (!(v > 0)) return 0;
  if (v <= KNEE) return v;
  return 1 - (1 - KNEE) * Math.exp((KNEE - v) / (1 - KNEE));
}

/** Loudest bin in one column, so a narrow tone is never averaged away. */
function columnPeak(bins: Float32Array, column: number, floor: Float32Array | null): number {
  const from = Math.floor((column * bins.length) / COLUMNS);
  const to = Math.max(from + 1, Math.floor(((column + 1) * bins.length) / COLUMNS));
  let best = -Infinity;
  for (let i = from; i < to; i++) {
    const v = floor ? bins[i] - Math.max(QUIETEST_FLOOR_DB, floor[i]) : bins[i];
    if (v > best) best = v;
  }
  return best;
}

/** Microphone spectrum (dB) to heights, measured above the room's own noise. `floor` is updated in place. */
export function fillMicRow(row: Float32Array, spectrum: Float32Array, floor: Float32Array): void {
  estimateNoiseFloor(spectrum, floor, { blockSize: 16, percentile: 0.5, alpha: 0.08 });
  for (let c = 0; c < COLUMNS; c++) row[c] = height(columnPeak(spectrum, c, floor) / MIC_SPAN_DB);
}

/** Lay this device's own output (dB) over a row, keeping whichever is louder. */
export function mergeOutputRow(row: Float32Array, spectrum: Float32Array): void {
  for (let c = 0; c < COLUMNS; c++) {
    const v = height((columnPeak(spectrum, c, null) - OUTPUT_FLOOR_DB) / OUTPUT_SPAN_DB);
    if (v > row[c]) row[c] = v;
  }
}

/** Pitch of the tallest column, or null when nothing stands clear of the noise. */
export function loudestHz(row: Float32Array, axisHz: number): number | null {
  let best = 0;
  for (let c = 1; c < COLUMNS; c++) if (row[c] > row[best]) best = c;
  return row[best] < 0.25 ? null : ((best + 0.5) / COLUMNS) * axisHz;
}
