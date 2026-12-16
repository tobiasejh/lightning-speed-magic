import { describe, expect, it } from "vitest";

import {
  DEFAULT_PLACEMENT,
  confirmPosition,
  defaultSettings,
  toFrame,
  type Direction,
  type RunSettings,
  type RunState,
} from "./coordination";
import {
  MAX_SAME_DIRECTION_IN_ROW,
  SOUND_ANSWER_MS,
  SOUND_PAUSE_MS,
  answerCue,
  createSound,
  formatSoundResult,
  nextDirection,
  soundProgress,
  tickSound,
  validateSound,
} from "./sound-test";
import { BLANK_SOURCE, upgradeCamera, type CoordinationSetup, type Surface } from "./types";

/** A small fixed-seed generator, so every run of the tests sees the same "chance". */
const seeded = (seed = 1) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
};

const setup: CoordinationSetup = {
  wallSurfaceId: "wall",
  widthCm: 300,
  heightCm: 200,
  bottomAboveFloorCm: 0,
  personWidthCm: 56,
  personHeightCm: 175,
};

const wall: Surface = {
  id: "wall",
  name: "Wall",
  source: BLANK_SOURCE,
  corners: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ],
  opacity: 1,
  hueShift: 0,
  visible: true,
  fit: "stretch",
  flipH: false,
  flipV: false,
  rotate: 0,
  audioSource: "master",
  outputId: "out1",
  renderW: 1280,
  renderH: 720,
  lockAspect: false,
};

const settings = (sound: Partial<RunSettings["sound"]> = {}, patch: Partial<RunSettings> = {}) => {
  const base = defaultSettings();
  return { ...base, program: "sound", ...patch, sound: { ...base.sound, ...sound } } as RunSettings;
};

/** A sound test that the PO started at `now`. */
const started = (runSettings: RunSettings, rng: () => number, now = 0): RunState =>
  confirmPosition(createSound(runSettings, DEFAULT_PLACEMENT, now, rng).state, now).state;

describe("tickSound", () => {
  it("plays the first sound after the pause (L1)", () => {
    const rng = seeded();
    const state = started(settings(), rng);
    expect(tickSound(state, setup, SOUND_PAUSE_MS - 1, rng).events).toEqual([]);
    const step = tickSound(state, setup, SOUND_PAUSE_MS, rng);
    expect(step.events).toEqual(["cue"]);
    expect(step.state.cue).toMatchObject({ id: 1, playedAt: SOUND_PAUSE_MS });
    expect(["left", "right"]).toContain(step.state.cue?.direction);
    expect(soundProgress(step.state)).toBe("Sound 1 of 10");
  });

  it("waits for the answer, or the time limit, before the next sound (L2)", () => {
    const rng = seeded();
    const first = tickSound(started(settings(), rng), setup, SOUND_PAUSE_MS, rng).state;
    // within the time limit the sound waits for the answer
    const before = first.cue!.playedAt + SOUND_ANSWER_MS - 1;
    expect(tickSound(first, setup, before, rng)).toEqual({ state: first, events: [] });
    const answered = answerCue(first, "left", 3000).state;
    expect(answered.cue).toBeNull();
    expect(tickSound(answered, setup, 3000 + SOUND_PAUSE_MS - 1, rng).events).toEqual([]);
    expect(tickSound(answered, setup, 3000 + SOUND_PAUSE_MS, rng).events).toEqual(["cue"]);
  });

  it("uses only the chosen directions, never three alike in a row (L1)", () => {
    for (const set of ["two", "three"] as const) {
      const rng = seeded(7);
      let state = started(settings({ directions: set, count: 30 }), rng);
      const heard: Direction[] = [];
      let now = 0;
      while (state.phase === "running") {
        now += 100;
        const step = tickSound(state, setup, now, rng);
        state = step.state;
        if (state.cue) {
          heard.push(state.cue.direction);
          state = answerCue(state, state.cue.direction, now).state;
        }
      }
      expect(heard).toHaveLength(30);
      const allowed = set === "two" ? ["left", "right"] : ["left", "middle", "right"];
      expect(heard.every((d) => allowed.includes(d))).toBe(true);
      if (set === "three") expect(new Set(heard).size).toBe(3);
      for (let i = MAX_SAME_DIRECTION_IN_ROW; i < heard.length; i++) {
        const run = heard.slice(i - MAX_SAME_DIRECTION_IN_ROW, i + 1);
        expect(run.every((d) => d === run[0])).toBe(false);
      }
    }
  });

  it("ends after the last answer and its pause", () => {
    const rng = seeded();
    let state = started(settings({ count: 3 }), rng);
    let now = 0;
    const events: string[] = [];
    while (state.phase === "running" && now < 60_000) {
      now += 100;
      const step = tickSound(state, setup, now, rng);
      state = step.state;
      events.push(...step.events);
      if (state.cue) state = answerCue(state, "left", now).state;
    }
    expect(events).toEqual(["cue", "cue", "cue", "end"]);
    expect(state.phase).toBe("finished");
  });

  it("shows a new number with every sound after the first with dual task (L3)", () => {
    const rng = seeded(3);
    let state = started(settings({}, { dualTask: true }), rng);
    expect(state.tally.digitsShown).toBe(1);
    state = tickSound(state, setup, SOUND_PAUSE_MS, rng).state;
    const first = state.digit;
    expect(toFrame(state, setup, wall).center).toEqual({ kind: "digit", value: first });
    state = answerCue(state, "left", 2000).state;
    state = tickSound(state, setup, 2000 + SOUND_PAUSE_MS, rng).state;
    expect(state.tally.digitsShown).toBe(2);
    expect(state.digit).not.toBe(first);
  });
});

describe("answerCue", () => {
  it("counts right and wrong per direction the sound came from (L2, L4)", () => {
    const rng = seeded();
    const base = started(settings({ directions: "three" }), rng);
    const at = (direction: Direction): RunState => ({
      ...base,
      cue: { id: 1, direction, playedAt: 0 },
    });
    let state = answerCue(at("left"), "left", 0).state;
    state = answerCue(
      { ...state, cue: { id: 2, direction: "right", playedAt: 0 } },
      "left",
      0,
    ).state;
    state = answerCue(
      { ...state, cue: { id: 3, direction: "middle", playedAt: 0 } },
      "middle",
      0,
    ).state;
    expect(state.tally.answers).toEqual({
      left: { right: 1, played: 1 },
      middle: { right: 1, played: 1 },
      right: { right: 0, played: 1 },
    });
    expect(formatSoundResult(state)).toBe("Correct 2/3 (Left 1/1 · Middle 1/1 · Right 0/1)");
  });

  it("plays the same answered cue for right and wrong, so the arm can come down", () => {
    const rng = seeded();
    const base = started(settings(), rng);
    const waiting: RunState = { ...base, cue: { id: 1, direction: "left", playedAt: 0 } };
    expect(answerCue(waiting, "left", 500).events).toEqual(["answered"]);
    expect(answerCue(waiting, "right", 500).events).toEqual(["answered"]);
    // nothing waiting, nothing to confirm
    expect(answerCue(base, "left", 500).events).toEqual([]);
  });

  it("ignores an answer when no sound is waiting", () => {
    const rng = seeded();
    const state = started(settings(), rng);
    expect(answerCue(state, "left", 100)).toEqual({ state, events: [] });
  });

  it("gives no sound for right or wrong: both get the same answered cue", () => {
    const rng = seeded();
    const state = tickSound(started(settings(), rng), setup, SOUND_PAUSE_MS, rng).state;
    expect(answerCue(state, "right", 2000).events).toEqual(["answered"]);
    expect(answerCue(state, "left", 2000).events).toEqual(["answered"]);
  });
});

describe("formatSoundResult", () => {
  it("leaves out the middle with two directions and adds the numbers with dual task (L4)", () => {
    const rng = seeded();
    const state = started(settings({}, { dualTask: true }), rng);
    const result = formatSoundResult({
      ...state,
      tally: {
        ...state.tally,
        digitsShown: 10,
        answers: {
          left: { right: 4, played: 5 },
          middle: { right: 0, played: 0 },
          right: { right: 4, played: 5 },
        },
      },
    });
    expect(result).toBe("Correct 8/10 (Left 4/5 · Right 4/5) · Numbers shown 10");
  });
});

const camera = {
  ...upgradeCamera(undefined),
  corners: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ],
};

describe("validateSound", () => {
  it("needs the wall area and a calibrated camera to see the arm (L5)", () => {
    expect(validateSound(setup, settings(), [wall], camera)).toEqual([]);
    expect(validateSound({ ...setup, wallSurfaceId: null }, settings(), [wall], camera)).toEqual([
      "Choose the surface that covers the measured wall area.",
    ]);
    expect(validateSound(setup, settings(), [wall], { ...camera, corners: null })).toEqual([
      "Calibrate the camera first.",
    ]);
  });

  it("needs room above the head for the middle", () => {
    // standing, a 175 cm figure on a 200 cm wall: the area above the head starts at 180 cm
    const standing = { directions: "three", sitting: false } as const;
    expect(validateSound(setup, settings(standing), [wall], camera)).toEqual([]);
    const low = { ...setup, heightCm: 185 };
    expect(validateSound(low, settings(standing), [wall], camera)).toEqual([
      "The wall area does not reach above the customer's head, so the camera cannot see Middle. Use left and right, or a taller wall area.",
    ]);
    expect(
      validateSound(low, settings({ directions: "two", sitting: false }), [wall], camera),
    ).toEqual([]);
    // seated, the head is much lower, so the same low wall has room above it
    expect(validateSound(low, settings({ directions: "three" }), [wall], camera)).toEqual([]);
  });
});

describe("no answer in time (L6)", () => {
  it("counts the sound as not right and goes on by itself", () => {
    const rng = seeded();
    const waiting = tickSound(
      started(settings({ count: 3 }), rng),
      setup,
      SOUND_PAUSE_MS,
      rng,
    ).state;
    const cue = waiting.cue!;
    expect(tickSound(waiting, setup, cue.playedAt + SOUND_ANSWER_MS - 1, rng).state.cue).toBe(cue);
    const late = tickSound(waiting, setup, cue.playedAt + SOUND_ANSWER_MS, rng);
    expect(late.events).toEqual([]);
    expect(late.state.cue).toBeNull();
    expect(late.state.tally.noAnswer).toBe(1);
    expect(late.state.tally.answers[cue.direction]).toEqual({ right: 0, played: 1 });
    expect(late.state.nextFieldAt).toBe(cue.playedAt + SOUND_ANSWER_MS + SOUND_PAUSE_MS);
    expect(formatSoundResult(late.state)).toContain("Correct 0/1 (");
    expect(formatSoundResult(late.state)).toContain(") · No answer 1");
  });
});

describe("nextDirection", () => {
  it("picks another direction after two alike", () => {
    expect(nextDirection(["left", "right"], ["left", "left"], () => 0)).toBe("right");
    expect(nextDirection(["left", "right"], ["right", "left"], () => 0)).toBe("left");
  });
});
