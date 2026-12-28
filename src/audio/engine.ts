/**
 * Owns the AudioContext, the transmit path and the receive path.
 *
 * Deliberately framework-free: React components call into it and subscribe to
 * callbacks, so nothing here re-renders and the audio graph survives every
 * re-render above it.
 */

import { buildDemodTables } from '../dsp/chirp';
import { renderRangePing, renderTransmission, type ModulationOptions } from '../dsp/modulator';
import { deriveParams, deviceSupports, type Profile, type RadioParams } from '../dsp/profiles';
import { resampleBuffer } from '../dsp/resample';
import type { ProfileBand } from '../dsp/emitters';
import { FrameAssembler, type DecodedMessage, type ReceiverPhase } from './frameAssembler';
import { MIC_CONSTRAINTS, describeTrack, type MicReport } from './hardwareConfig';
import { checkReceiveSupport } from './secureContext';
import { spatialAnalyzer } from './directionFinder';
import { spectrumScanner } from './spectrumScanner';

const WORKLET_URL = `${import.meta.env.BASE_URL}ww-demod.worklet.js`;

export interface ReceiveMetrics {
  phase: ReceiverPhase;
  snrDb: number;
  noiseDb: number;
  level: number;
  symbolsSeen: number;
}

export interface FrameProgress {
  stage: 'header' | 'payload';
  have: number;
  need: number;
}

export interface EngineCallbacks {
  onMetrics?: (m: ReceiveMetrics) => void;
  onProgress?: (p: FrameProgress | null) => void;
  onMessage?: (m: DecodedMessage) => void;
  onNotice?: (text: string) => void;
  onTransmitProgress?: (fraction: number) => void;
  /** The device rate, once an AudioContext exists to report it. */
  onSampleRate?: (rate: number) => void;
}

/**
 * How long after a transmission ends a decode of the same bytes is still
 * taken to be this device hearing itself. Covers the worklet's decode latency
 * and a room's reverb tail.
 */
const OWN_ECHO_GRACE_MS = 3000;

/**
 * iOS routes playback to the quiet earpiece receiver while the microphone is
 * open, which silently costs most of the transmit level.
 */
function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export class AcousticEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private worklet: AudioWorkletNode | null = null;
  private sink: GainNode | null = null;
  private micTap: AnalyserNode | null = null;
  private outputTap: AnalyserNode | null = null;
  private moduleLoaded = false;

  private assembler: FrameAssembler | null = null;
  private params: RadioParams | null = null;
  private playing: AudioBufferSourceNode | null = null;
  private txTimer: number | null = null;
  /** The last payload this device sent, and until when hearing it back is an echo. */
  private ownTx: { bytes: Uint8Array; until: number } | null = null;
  private warnedEarpiece = false;

  listening = false;
  scanning = false;
  micReport: MicReport | null = null;

  /** Who currently needs the microphone. The stream closes when this empties. */
  private micUsers = new Set<'decode' | 'scan'>();
  cb: EngineCallbacks = {};

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  /** What the microphone hears, for the terrain. Null while it is closed. */
  get micAnalyser(): AnalyserNode | null {
    return this.micTap;
  }

  /** What this device is playing, for the terrain. Null when it is silent. */
  get outputAnalyser(): AnalyserNode | null {
    return this.outputTap;
  }

  /**
   * Short, unsmoothed windows: a Stealth chirp lasts 27 ms, so a longer FFT
   * would blur the sweep into one flat block across the band.
   */
  private createTap(ctx: AudioContext): AnalyserNode {
    const tap = ctx.createAnalyser();
    tap.fftSize = 512;
    tap.smoothingTimeConstant = 0;
    return tap;
  }

  /**
   * Must be reached from a user gesture: mobile Safari and Chrome both create
   * the context suspended otherwise, and every later call silently no-ops.
   */
  async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.cb.onSampleRate?.(this.ctx.sampleRate);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    return this.ctx;
  }

  /* ------------------------------- transmit ------------------------------ */

  async transmit(payload: Uint8Array, profile: Profile, opts: ModulationOptions): Promise<number> {
    const ctx = await this.ensureContext();
    const params = this.paramsFor(profile, ctx);
    const tx = renderTransmission(payload, params, opts);
    const duration = this.play(tx.samples, params, ctx);
    this.ownTx = { bytes: payload.slice(), until: Date.now() + duration * 1000 + OWN_ECHO_GRACE_MS };
    return duration;
  }

  async rangePing(profile: Profile, opts: ModulationOptions, seconds: number): Promise<number> {
    const ctx = await this.ensureContext();
    const params = this.paramsFor(profile, ctx);
    return this.play(renderRangePing(params, opts, seconds), params, ctx);
  }

  /**
   * Radio parameters are fixed at the link rate on every device; the device
   * rate only decides whether the band fits under its Nyquist at all.
   */
  private paramsFor(profile: Profile, ctx: AudioContext): RadioParams {
    const params = deriveParams(profile);
    if (!deviceSupports(params, ctx.sampleRate)) {
      throw new Error(
        `This device's audio runs at ${(ctx.sampleRate / 1000).toFixed(1)} kHz, which cannot carry the ` +
          `${profile.name} band (up to ${(params.bandHigh / 1000).toFixed(1)} kHz). Pick a lower profile.`,
      );
    }
    return params;
  }

  private play(samples: Float32Array, params: RadioParams, ctx: AudioContext): number {
    this.stopTransmit();
    if (this.stream && isIOS() && !this.warnedEarpiece) {
      this.warnedEarpiece = true;
      this.cb.onNotice?.(
        'iOS plays sound through the quiet earpiece while the microphone is open. Stop listening on this ' +
          'device before transmitting for full speaker volume.',
      );
    }
    // Rendered at the link rate; converted here so a 44.1 kHz device plays
    // exactly the chirps a 48 kHz one would.
    const out = resampleBuffer(samples, params.sampleRate, ctx.sampleRate);
    const buffer = ctx.createBuffer(1, out.length, ctx.sampleRate);
    buffer.getChannelData(0).set(out);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const tap = this.createTap(ctx);
    src.connect(tap);

    const startedAt = ctx.currentTime;
    const duration = buffer.duration;
    src.start();
    this.playing = src;
    this.outputTap = tap;

    const tick = () => {
      if (this.playing !== src) return;
      const f = Math.min(1, (ctx.currentTime - startedAt) / duration);
      this.cb.onTransmitProgress?.(f);
      if (f < 1) this.txTimer = requestAnimationFrame(tick);
    };
    this.txTimer = requestAnimationFrame(tick);

    src.onended = () => {
      if (this.playing === src) {
        this.playing = null;
        this.outputTap = null;
        this.cb.onTransmitProgress?.(1);
      }
    };
    return duration;
  }

  stopTransmit() {
    if (this.txTimer !== null) cancelAnimationFrame(this.txTimer);
    this.txTimer = null;
    this.outputTap = null;
    if (this.playing) {
      try {
        this.playing.stop();
      } catch {
        /* already stopped */
      }
      this.playing = null;
    }
  }

  /* -------------------------------- receive ------------------------------ */

  /**
   * Open the microphone once and share it. The demodulator and the ambient
   * scanner both want the same raw stream, and asking for a second one costs
   * another permission prompt on some browsers - and on others silently
   * returns a stream with the voice processing switched back on.
   */
  private async ensureMic(ctx: AudioContext, user: 'decode' | 'scan'): Promise<MediaStreamAudioSourceNode> {
    const support = checkReceiveSupport();
    if (!support.ok) throw new Error(support.reason ?? 'Microphone access is not supported here.');

    if (!this.stream) {
      this.stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
      const track = this.stream.getAudioTracks()[0];
      if (track) {
        this.micReport = describeTrack(track);
        if (this.micReport.noiseSuppression || this.micReport.echoCancellation || this.micReport.autoGainControl) {
          this.cb.onNotice?.(
            'This browser kept its voice processing on. Range will be reduced - try Chrome, or a different microphone.',
          );
        }
      }
      this.source = ctx.createMediaStreamSource(this.stream);
      spatialAnalyzer.setTrack(track ?? null);
      this.micTap = this.createTap(ctx);
      this.source.connect(this.micTap);
    }
    this.micUsers.add(user);
    return this.source as MediaStreamAudioSourceNode;
  }

  /** Close the stream once nothing is using it any more. */
  private releaseMic(user: 'decode' | 'scan') {
    this.micUsers.delete(user);
    if (this.micUsers.size > 0) return;
    this.source?.disconnect();
    this.source = null;
    this.micTap = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  async startListening(profile: Profile): Promise<void> {
    const ctx = await this.ensureContext();

    if (!this.moduleLoaded) {
      await ctx.audioWorklet.addModule(WORKLET_URL);
      this.moduleLoaded = true;
    }

    const params = this.paramsFor(profile, ctx);
    const source = await this.ensureMic(ctx, 'decode');
    this.warnIfMicTooSlow(params);
    this.attachWorklet(profile, ctx);
    spatialAnalyzer.attach(ctx, source);
    this.listening = true;
  }

  /**
   * The context may run at 48 kHz while the microphone behind it - a Bluetooth
   * headset, typically - captures at 16. The browser upsamples silently and
   * the band simply is not there.
   */
  private warnIfMicTooSlow(params: RadioParams) {
    const micRate = this.micReport?.sampleRate;
    if (micRate && !deviceSupports(params, micRate)) {
      this.cb.onNotice?.(
        `The microphone captures at ${(micRate / 1000).toFixed(0)} kHz, too low for the ${params.profile.name} ` +
          'band. Use the built-in microphone or a lower profile.',
      );
    }
  }

  /** Wideband ambient scan. Independent of decoding - either can run alone. */
  async startScanning(bands: ProfileBand[]): Promise<void> {
    const ctx = await this.ensureContext();
    const source = await this.ensureMic(ctx, 'scan');
    spectrumScanner.setProfileBands(bands);
    spectrumScanner.attach(ctx, source);
    this.scanning = true;
  }

  stopScanning() {
    spectrumScanner.detach();
    this.scanning = false;
    this.releaseMic('scan');
  }

  /** Rebuild the demodulator for a new profile without dropping the mic. */
  retune(profile: Profile) {
    if (!this.listening || !this.ctx) return;
    // Starting the receiver already built this demodulator.
    if (this.worklet && this.params?.profile.id === profile.id) return;
    const params = this.paramsFor(profile, this.ctx);
    this.warnIfMicTooSlow(params);
    this.attachWorklet(profile, this.ctx);
    if (this.source) {
      spatialAnalyzer.attach(this.ctx, this.source);
    }
  }

  private attachWorklet(profile: Profile, ctx: AudioContext) {
    this.detachWorklet();

    const params = deriveParams(profile);
    this.params = params;
    this.assembler = new FrameAssembler(params);
    const tables = buildDemodTables(params);

    const node = new AudioWorkletNode(ctx, 'ww-demod', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      processorOptions: {
        // The link rate. The worklet reads the device rate from its own
        // global scope and resamples the microphone onto this.
        sampleRate: params.sampleRate,
        fc: params.fc,
        decim: params.decim,
        N: params.N,
        sf: params.sf,
        preamble: params.preamble,
        fir: tables.fir,
        upRe: tables.upRe,
        upIm: tables.upIm,
        downRe: tables.downRe,
        downIm: tables.downIm,
        thresholdDb: 11,
        minPreamblePeaks: 3,
        maxSymbols: 700,
      },
    });
    node.port.onmessage = (e) => this.handleWorkletMessage(e.data, node);

    // A worklet only runs while it is pulled by the graph, so route it into a
    // muted gain node rather than leaving its output dangling.
    const sink = ctx.createGain();
    sink.gain.value = 0;
    node.connect(sink).connect(ctx.destination);

    this.source?.connect(node);
    this.worklet = node;
    this.sink = sink;
  }

  private detachWorklet() {
    if (this.worklet) {
      try {
        this.source?.disconnect(this.worklet);
      } catch {
        /* not connected */
      }
      this.worklet.port.onmessage = null;
      this.worklet.disconnect();
      this.worklet = null;
    }
    this.sink?.disconnect();
    this.sink = null;
  }

  private handleWorkletMessage(msg: Record<string, unknown>, node: AudioWorkletNode) {
    if (!this.assembler || !this.params) return;

    switch (msg.type) {
      case 'metrics':
        this.cb.onMetrics?.({
          phase: msg.state as ReceiverPhase,
          snrDb: msg.snrDb as number,
          noiseDb: msg.noiseDb as number,
          level: msg.rms as number,
          symbolsSeen: msg.symbolIndex as number,
        });
        break;

      case 'frameStart':
        this.assembler.reset(msg.snrDb as number);
        this.cb.onProgress?.(this.assembler.progress);
        break;

      case 'symbol': {
        const out = this.assembler.push(msg.index as number, msg.value as number, msg.confDb as number);
        if (out.kind === 'collecting' || out.kind === 'headerLocked') {
          this.cb.onProgress?.(this.assembler.progress);
          break;
        }
        // Either way the frame is finished with; rearm for the next repeat.
        if (out.kind === 'decoded' && !this.isOwnEcho(out.message.bytes)) this.cb.onMessage?.(out.message);
        this.cb.onProgress?.(null);
        node.port.postMessage({ type: 'reset' });
        this.assembler.reset();
        break;
      }
    }
  }

  /** A device listening while it transmits hears itself; that is not a message. */
  private isOwnEcho(bytes: Uint8Array): boolean {
    const own = this.ownTx;
    if (!own) return false;
    if (Date.now() > own.until) {
      this.ownTx = null;
      return false;
    }
    return sameBytes(own.bytes, bytes);
  }

  stopListening() {
    spatialAnalyzer.detach();
    this.detachWorklet();
    this.assembler = null;
    this.listening = false;
    this.releaseMic('decode');
  }

  dispose() {
    this.stopTransmit();
    this.stopListening();
    this.stopScanning();
    this.ctx?.close();
    this.ctx = null;
    this.moduleLoaded = false;
  }
}

export const engine = new AcousticEngine();
