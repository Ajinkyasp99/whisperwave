/**
 * Experimental left/right direction finder.
 *
 * Direction of arrival needs at least two microphones: the angle comes from
 * the time and level difference between them. A single microphone carries no
 * directional information at all, so on a mono track this reports
 * `available: false` and runs nothing - an earlier version animated a bearing
 * out of a sine wave, which looked like data and was not.
 *
 * With a genuine stereo track it combines inter-channel delay (ITD) and level
 * (ILD) into a relative angle, fused with the compass when there is one. The
 * mapping from lag to angle assumes an unknown microphone spacing, so treat it
 * as "left of / right of", not as a calibrated bearing.
 */

export interface DirectionOfArrivalResult {
  /** False when the track is mono and no direction can be measured. */
  available: boolean;
  /** Azimuth angle in degrees [0, 360) relative to device top or magnetic north */
  bearing: number;
  /** Relative acoustic angle [-90, +90] relative to device axis */
  relativeAngle: number;
  /** Confidence score between 0.0 (uncertain) and 1.0 (firm spatial lock) */
  confidence: number;
  /** Whether multi-channel stereo phase correlation was used */
  isStereo: boolean;
  /** Whether active acoustic/voice energy is currently detected */
  voiceActivity: boolean;
  /** Signal intensity ratio */
  intensity: number;
}

const EMIT_INTERVAL_MS = 100;

const UNAVAILABLE: DirectionOfArrivalResult = {
  available: false,
  bearing: 0,
  relativeAngle: 0,
  confidence: 0,
  isStereo: false,
  voiceActivity: false,
  intensity: 0,
};

export class SpatialDirectionAnalyzer {
  private ctx: AudioContext | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private leftAnalyser: AnalyserNode | null = null;
  private rightAnalyser: AnalyserNode | null = null;

  private leftBuf: Float32Array<ArrayBuffer> | null = null;
  private rightBuf: Float32Array<ArrayBuffer> | null = null;

  private smoothedBearing = 0;
  private smoothedConfidence = 0;
  private isStereo = false;
  private compassHeading: number | null = null;

  private rafId = 0;
  private running = false;
  private trackChannels = 1;
  private lastEmit = 0;
  private callbacks: Array<(res: DirectionOfArrivalResult) => void> = [];

  constructor(ctx?: AudioContext) {
    if (ctx) this.ctx = ctx;
  }

  get audioContext(): AudioContext | null {
    return this.ctx;
  }

  /**
   * What the browser actually granted. `AudioNode.channelCount` is a mixing
   * setting that defaults to 2 whatever the source, so it cannot tell a stereo
   * microphone from a mono one; the track settings can.
   */
  setTrack(track: MediaStreamTrack | null) {
    const settings = track?.getSettings() as (MediaTrackSettings & { channelCount?: number }) | undefined;
    this.trackChannels = settings?.channelCount ?? 1;
  }

  setCompassHeading(heading: number | null) {
    this.compassHeading = heading;
  }

  attach(ctx: AudioContext, sourceNode: MediaStreamAudioSourceNode) {
    this.detach();
    this.ctx = ctx;

    this.isStereo = this.trackChannels >= 2;
    if (!this.isStereo) {
      this.publish(UNAVAILABLE);
      return;
    }

    try {
      this.splitter = ctx.createChannelSplitter(2);
      this.leftAnalyser = ctx.createAnalyser();
      this.rightAnalyser = ctx.createAnalyser();

      this.leftAnalyser.fftSize = 1024;
      this.rightAnalyser.fftSize = 1024;
      this.leftAnalyser.smoothingTimeConstant = 0.3;
      this.rightAnalyser.smoothingTimeConstant = 0.3;

      sourceNode.connect(this.splitter);
      this.splitter.connect(this.leftAnalyser, 0);
      this.splitter.connect(this.rightAnalyser, 1);

      this.leftBuf = new Float32Array(new ArrayBuffer(this.leftAnalyser.fftSize * 4));
      this.rightBuf = new Float32Array(new ArrayBuffer(this.rightAnalyser.fftSize * 4));
    } catch {
      this.isStereo = false;
      this.publish(UNAVAILABLE);
      return;
    }

    this.startLoop();
  }

  detach() {
    this.stopLoop();
    if (this.splitter) {
      try {
        this.splitter.disconnect();
      } catch {
        /* noop */
      }
      this.splitter = null;
    }
    this.leftAnalyser = null;
    this.rightAnalyser = null;
    this.leftBuf = null;
    this.rightBuf = null;
    this.smoothedConfidence = 0;
    this.publish(UNAVAILABLE);
  }

  private publish(res: DirectionOfArrivalResult) {
    for (const cb of this.callbacks) cb(res);
  }

  onDirection(cb: (res: DirectionOfArrivalResult) => void) {
    this.callbacks.push(cb);
    return () => {
      this.callbacks = this.callbacks.filter((c) => c !== cb);
    };
  }

  private startLoop() {
    if (this.running) return;
    this.running = true;

    const analyze = () => {
      if (!this.running) return;

      let relativeAngle = 0;
      let rawConfidence = 0;
      let voiceActivity = false;
      let intensity = 0;

      if (this.isStereo && this.leftAnalyser && this.rightAnalyser && this.leftBuf && this.rightBuf) {
        this.leftAnalyser.getFloatTimeDomainData(this.leftBuf);
        this.rightAnalyser.getFloatTimeDomainData(this.rightBuf);

        // Compute RMS Energy of Left and Right
        let leftEnergy = 0;
        let rightEnergy = 0;
        const len = this.leftBuf.length;

        for (let i = 0; i < len; i++) {
          leftEnergy += this.leftBuf[i] * this.leftBuf[i];
          rightEnergy += this.rightBuf[i] * this.rightBuf[i];
        }

        const leftRms = Math.sqrt(leftEnergy / len);
        const rightRms = Math.sqrt(rightEnergy / len);
        const totalRms = leftRms + rightRms;
        intensity = Math.min(1, totalRms * 10);
        voiceActivity = totalRms > 0.015;

        if (voiceActivity) {
          // Interaural Level Difference (ILD)
          const ildRatio = (leftRms - rightRms) / (totalRms + 1e-6); // -1 (Right) to +1 (Left)

          // Interaural Time Difference (ITD) via Cross-Correlation over max 24 samples lag
          const maxLag = 24;
          let bestCorr = -Infinity;
          let bestLag = 0;

          for (let lag = -maxLag; lag <= maxLag; lag++) {
            let sum = 0;
            const start = Math.max(0, -lag);
            const end = Math.min(len, len - lag);
            for (let i = start; i < end; i += 2) {
              sum += this.leftBuf[i] * this.rightBuf[i + lag];
            }
            if (sum > bestCorr) {
              bestCorr = sum;
              bestLag = lag;
            }
          }

          // Combined spatial estimate [-90, +90]
          const itdAngle = (bestLag / maxLag) * 90;
          const ildAngle = ildRatio * 90;
          relativeAngle = Math.max(-90, Math.min(90, itdAngle * 0.6 + ildAngle * 0.4));
          rawConfidence = Math.min(1, Math.max(0.2, (Math.abs(ildRatio) + Math.abs(bestLag / maxLag)) * 0.8));
        }
      }

      // Smooth confidence
      this.smoothedConfidence = this.smoothedConfidence * 0.85 + (voiceActivity ? rawConfidence : 0) * 0.15;

      // Compute bearing: combine relative angle with device compass heading if available
      let targetBearing = relativeAngle >= 0 ? relativeAngle : 360 + relativeAngle;
      if (this.compassHeading !== null) {
        targetBearing = (this.compassHeading + relativeAngle + 360) % 360;
      }

      if (voiceActivity || this.smoothedConfidence > 0.1) {
        // Circular angle smoothing
        const radTarget = (targetBearing * Math.PI) / 180;
        const radCurrent = (this.smoothedBearing * Math.PI) / 180;
        const sinAvg = 0.88 * Math.sin(radCurrent) + 0.12 * Math.sin(radTarget);
        const cosAvg = 0.88 * Math.cos(radCurrent) + 0.12 * Math.cos(radTarget);
        let newBearing = (Math.atan2(sinAvg, cosAvg) * 180) / Math.PI;
        if (newBearing < 0) newBearing += 360;
        this.smoothedBearing = newBearing;
      }

      // The analysis runs every frame for smoothing; subscribers - which
      // write to the store and re-render - only need a few updates a second.
      const now = performance.now();
      if (now - this.lastEmit < EMIT_INTERVAL_MS) {
        this.rafId = requestAnimationFrame(analyze);
        return;
      }
      this.lastEmit = now;

      const result: DirectionOfArrivalResult = {
        available: true,
        bearing: Math.round(this.smoothedBearing),
        relativeAngle: Math.round(relativeAngle),
        confidence: Number(this.smoothedConfidence.toFixed(2)),
        isStereo: this.isStereo,
        voiceActivity,
        intensity: Number(intensity.toFixed(2)),
      };

      this.publish(result);

      this.rafId = requestAnimationFrame(analyze);
    };

    this.rafId = requestAnimationFrame(analyze);
  }

  private stopLoop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }
}

export const spatialAnalyzer = new SpatialDirectionAnalyzer();
