/**
 * Dropout ("xrun") detection for a Web Audio context, done from the page, never on the
 * audio thread.
 *
 * The audio clock (`contextTime`) only moves forward when the audio thread delivers a
 * buffer. When it is too slow, the sound card plays silence and the audio clock falls
 * behind the wall clock (`performanceTime`). Comparing the two a few times a second shows
 * every gap, and how long it was.
 */

/** A gap shorter than this is timing noise, not something you can hear, ms. */
const MIN_GAP_MS = 4;
/** How fast the baseline follows slow clock drift between the sound card and the PC (0..1). */
const DRIFT_FOLLOW = 0.05;
/** Readings this soon after the clock starts are skipped: start-up is always a little late. */
const WARMUP_MS = 1000;

export type DropoutReading = { contextTime: number; performanceTime: number };

export class DropoutDetector {
  /** gaps heard so far */
  dropouts = 0;
  /** total sound lost to gaps, ms */
  lostMs = 0;
  /** wall clock time of the last gap, ms (performance.now() time base), or 0 */
  lastAt = 0;
  private startedAt = -1;
  private prev: DropoutReading | null = null;
  /** how far the audio clock is behind the wall clock, after slow drift is taken out */
  private lag = 0;
  private baseline = 0;

  /** Feed one reading. Returns the sound lost since the last one, ms (0 when none). */
  push(r: DropoutReading): number {
    // the clock has not started yet (suspended context, or no buffer delivered)
    if (r.performanceTime <= 0) return 0;
    if (this.startedAt < 0) this.startedAt = r.performanceTime;
    const prev = this.prev;
    this.prev = r;
    if (!prev) return 0;
    const wall = r.performanceTime - prev.performanceTime;
    const audio = (r.contextTime - prev.contextTime) * 1000;
    // the clock went backwards or jumped: a new output device or a restarted stream
    if (wall < 0 || audio < 0) {
      this.restartClock();
      return 0;
    }
    this.lag += wall - audio;
    if (r.performanceTime - this.startedAt < WARMUP_MS) {
      this.baseline = this.lag;
      return 0;
    }
    const gap = this.lag - this.baseline;
    if (gap >= MIN_GAP_MS) {
      this.dropouts++;
      this.lostMs += gap;
      this.lastAt = r.performanceTime;
      this.baseline = this.lag;
      return gap;
    }
    // follow slow drift in either direction so it never adds up to a false gap
    this.baseline += (this.lag - this.baseline) * DRIFT_FOLLOW;
    return 0;
  }

  /** Start comparing afresh, keeping the counts. */
  restartClock() {
    this.prev = null;
    this.startedAt = -1;
    this.lag = 0;
    this.baseline = 0;
  }

  reset() {
    this.restartClock();
    this.dropouts = 0;
    this.lostMs = 0;
    this.lastAt = 0;
  }
}

/** Buffer sizes offered in the settings, in samples, as in a DAW. */
export const BUFFER_SIZES = [128, 256, 512, 1024, 2048] as const;
export type BufferSize = (typeof BUFFER_SIZES)[number];

/**
 * 512 asks for about 11 ms, which Windows rounds up to 20 ms: the same buffer the app
 * ran with before this setting existed (latencyHint "playback").
 */
export const DEFAULT_BUFFER_SIZE: BufferSize = 512;

const BUFFER_KEY = "prism.audio.bufferSize";

/** The buffer size chosen on this computer. Not part of a show: it depends on the machine. */
export function loadBufferSize(): BufferSize {
  try {
    const stored = Number(localStorage.getItem(BUFFER_KEY));
    return (BUFFER_SIZES as readonly number[]).includes(stored)
      ? (stored as BufferSize)
      : DEFAULT_BUFFER_SIZE;
  } catch {
    return DEFAULT_BUFFER_SIZE;
  }
}

export function saveBufferSize(size: BufferSize) {
  try {
    localStorage.setItem(BUFFER_KEY, String(size));
  } catch {
    /* storage unavailable: the choice lasts until the app closes */
  }
}

/**
 * The latency to ask the browser for, seconds. The sample rate is not known before the
 * context exists, so this assumes 48 kHz. The browser rounds up to what the device allows
 * (10 ms steps on Windows: 128 and 256 both get 10 ms), and the settings show what was
 * really granted.
 */
export function latencyHintFor(size: BufferSize): number {
  return size / 48000;
}

/** What the settings show about the running audio engine. */
export type AudioStats = {
  state: AudioContextState;
  sampleRate: number;
  /** the buffer size this engine was started with, samples */
  requested: BufferSize;
  /** the buffer the browser really runs, ms and samples */
  bufferMs: number;
  bufferSamples: number;
  /** extra delay added by the device and driver, ms */
  outputLatencyMs: number;
  dropouts: number;
  lostMs: number;
  /** ms since the last dropout, or null when there has been none */
  sinceLastMs: number | null;
  /** audio nodes in the graph: a rough measure of how much work each buffer is */
  nodes: number;
};
