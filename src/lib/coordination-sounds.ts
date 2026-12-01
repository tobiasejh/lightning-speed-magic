import type { RunEvent } from "./coordination";

type Tone = { hz: number; ms: number; type: OscillatorType; fade: "short" | "long" };

/**
 * The four cues of the coordination program. Made here with oscillators, so there are no
 * sound files and nothing to license. Played on the computer's default output in a context
 * of their own, apart from the room sound of the show.
 */
const CUES: Record<RunEvent, Tone[]> = {
  start: [
    { hz: 660, ms: 120, type: "sine", fade: "long" },
    { hz: 880, ms: 120, type: "sine", fade: "long" },
  ],
  hit: [{ hz: 1046, ms: 150, type: "sine", fade: "short" }],
  miss: [{ hz: 180, ms: 300, type: "sawtooth", fade: "long" }],
  end: [
    { hz: 880, ms: 160, type: "sine", fade: "long" },
    { hz: 660, ms: 160, type: "sine", fade: "long" },
    { hz: 523, ms: 160, type: "sine", fade: "long" },
  ],
};

const VOLUME = 0.3;

export class CueSounds {
  ctx: AudioContext | null = null;

  /** Creates or wakes the audio context. Call it from a click, or the browser keeps it silent. */
  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  play(event: RunEvent) {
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

  close() {
    void this.ctx?.close();
    this.ctx = null;
  }
}
