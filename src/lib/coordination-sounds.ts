import type { Direction, RunEvent } from "./coordination";

type Tone = { hz: number; ms: number; type: OscillatorType; fade: "short" | "long" };

/** The events that have a cue of their own; "cue" is the sound test's sound from a direction. */
type CueEvent = Exclude<RunEvent, "cue">;

/**
 * The cues of the coordination programs. Made here with oscillators, so there are no
 * sound files and nothing to license. Played on the computer's default output in a context
 * of their own, apart from the room sound of the show.
 */
const CUES: Record<CueEvent, Tone[]> = {
  start: [
    { hz: 660, ms: 120, type: "sine", fade: "long" },
    { hz: 880, ms: 120, type: "sine", fade: "long" },
  ],
  hit: [{ hz: 1046, ms: 150, type: "sine", fade: "short" }],
  // the sound test saw the arm: the same for right and wrong, so it says nothing about the
  // answer, only that the arm can come down. A pure tone, unlike the test's bursts of noise.
  answered: [
    { hz: 784, ms: 90, type: "sine", fade: "short" },
    { hz: 1175, ms: 140, type: "sine", fade: "short" },
  ],
  miss: [{ hz: 180, ms: 300, type: "sawtooth", fade: "long" }],
  end: [
    { hz: 880, ms: 160, type: "sine", fade: "long" },
    { hz: 660, ms: 160, type: "sine", fade: "long" },
    { hz: 523, ms: 160, type: "sine", fade: "long" },
  ],
};

const VOLUME = 0.3;

/**
 * The sound test's sound: short bursts of noise. Noise covers many frequencies, which makes
 * it easier to tell where it comes from than a pure tone.
 */
const BURSTS = 3;
const BURST_MS = 60;
const BURST_GAP_MS = 90;
/** Band-pass around the frequencies the ear places best between two speakers. */
const BURST_HZ = 2000;
const BURST_Q = 0.7;

/** Stereo position of each direction: the left speaker, both alike, the right speaker. */
const PAN: Record<Direction, number> = { left: -1, middle: 0, right: 1 };

export class CueSounds {
  ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;

  /** Creates or wakes the audio context. Call it from a click, or the browser keeps it silent. */
  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.noise = null;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  play(event: CueEvent) {
    const ctx = this.ctx;
    if (!ctx) return;
    let at = ctx.currentTime;
    for (const tone of CUES[event]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tone.type;
      osc.frequency.value = tone.hz;
      const length = tone.ms / 1000;
      gain.gain.setValueAtTime(VOLUME, at);
      // a short fade sounds like a ding; a long one holds the tone and only softens its end
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        at + (tone.fade === "short" ? length : length * 0.95),
      );
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + length);
      at += length;
    }
  }

  /** The sound test's sound from one direction: left speaker, right speaker or both alike. */
  playFrom(direction: Direction) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.noise) {
      // one short buffer of white noise, made once per context
      const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.1), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = BURST_HZ;
    filter.Q.value = BURST_Q;
    const pan = ctx.createStereoPanner();
    pan.pan.value = PAN[direction];
    filter.connect(pan).connect(ctx.destination);

    let at = ctx.currentTime;
    for (let i = 0; i < BURSTS; i++) {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      const gain = ctx.createGain();
      const length = BURST_MS / 1000;
      // a quick rise and fall, so each burst is a clear knock without a click
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(VOLUME, at + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, at + length);
      source.connect(gain).connect(filter);
      source.start(at);
      source.stop(at + length);
      at += (BURST_MS + BURST_GAP_MS) / 1000;
    }
  }

  close() {
    void this.ctx?.close();
    this.ctx = null;
    this.noise = null;
  }
}
