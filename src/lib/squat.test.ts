import { describe, expect, it } from "vitest";

import {
  DEFAULT_PLACEMENT,
  EDGE_MARGIN_CM,
  SETTLE_MS,
  SIZES_CM,
  confirmPosition,
  defaultSettings,
  registerHit,
  shoulderFor,
  skipField,
  toFrame,
  type RunSettings,
  type RunState,
} from "./coordination";
import {
  createSquat,
  formatSquatResult,
  nextLevel,
  squatExamples,
  squatPosition,
  squatProgress,
  tickSquat,
  validateSquat,
} from "./squat";
import { BLANK_SOURCE, upgradeCamera, type CoordinationSetup, type Surface } from "./types";

const rng = () => 0.42;

const setup = (patch: Partial<CoordinationSetup> = {}): CoordinationSetup => ({
  wallSurfaceId: "wall",
  widthCm: 300,
  heightCm: 200,
  bottomAboveFloorCm: 0,
  personWidthCm: 56,
  personHeightCm: 175,
  ...patch,
});

const settings = (squat: Partial<RunSettings["squat"]> = {}, patch: Partial<RunSettings> = {}) => {
  const base = defaultSettings();
  return { ...base, program: "squat", ...patch, squat: { ...base.squat, ...squat } } as RunSettings;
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

const camera = {
  ...upgradeCamera(undefined),
  corners: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ],
};

/** A squat run that the PO started at `now`. */
const started = (runSettings: RunSettings, now = 0): RunState =>
  confirmPosition(createSquat(runSettings, DEFAULT_PLACEMENT, now, rng).state, now).state;

/** Runs the clock until a field is up. */
const untilField = (state: RunState, from: number) => {
  for (let now = from; now < from + 60_000; now += 50) {
    const step = tickSquat(state, setup(), now, rng);
    if (step.state.field) return { state: step.state, now };
  }
  throw new Error("no field came");
};

describe("createSquat", () => {
  it("starts with the person figure and no time limit", () => {
    const { state, events } = createSquat(settings({ reps: 5 }), DEFAULT_PLACEMENT, 0, rng);
    expect(events).toEqual([]);
    expect(state).toMatchObject({ program: "squat", phase: "positioning", targetCount: 5 });
    expect(state.endsAt).toBe(Infinity);
    const run = confirmPosition(state, 1000);
    expect(run.events).toEqual(["start"]);
    expect(run.state.endsAt).toBe(Infinity);
  });

  it("keeps the number of squats and the rest within limits", () => {
    const { state } = createSquat(settings({ reps: 99, restMs: 50 }), DEFAULT_PLACEMENT, 0, rng);
    expect(state.targetCount).toBe(30);
    expect(state.pauseMs).toBe(1000);
  });
});

describe("tickSquat", () => {
  it("shows the first field down by the feet after the rest (S1)", () => {
    const state = started(settings({ restMs: 3000, heightCm: 20, sideCm: 30 }));
    expect(tickSquat(state, setup(), 2999, rng).state.field).toBeNull();
    const { field } = tickSquat(state, setup(), 3000, rng).state;
    expect(field).toMatchObject({ limb: "hand", side: "left", xCm: 120, yCm: 20 });
  });

  it("puts the squats left and right of the feet in turn, or between them at 0 cm (S1)", () => {
    const radius = SIZES_CM.normal / 2;
    expect(squatPosition(setup(), { heightCm: 20, sideCm: 30 }, radius, 1)).toMatchObject({
      side: "left",
      xCm: 120,
    });
    expect(squatPosition(setup(), { heightCm: 20, sideCm: 30 }, radius, 2)).toMatchObject({
      side: "right",
      xCm: 180,
    });
    expect(squatPosition(setup(), { heightCm: 20, sideCm: 0 }, radius, 2).xCm).toBe(150);
    // never below the floor or the wall area
    expect(squatPosition(setup(), { heightCm: 0, sideCm: 0 }, radius, 1).yCm).toBe(
      radius + EDGE_MARGIN_CM,
    );
  });

  it("leaves a field up however long it takes (S2)", () => {
    const first = untilField(started(settings()), 0);
    const later = tickSquat(first.state, setup(), first.now + 10 * 60_000, rng);
    expect(later).toEqual({ state: first.state, events: [] });
  });

  it("counts a reached squat and ends after the last one and its rest (S3)", () => {
    let { state, now } = untilField(started(settings({ reps: 2, restMs: 2000 })), 0);
    const hit = registerHit(state, now + SETTLE_MS);
    expect(hit.events).toEqual(["hit"]);
    ({ state, now } = untilField(hit.state, now + SETTLE_MS));
    expect(state.field?.side).toBe("right");
    const skipped = skipField(state, now + 5000);
    expect(skipped.events).toEqual(["miss"]);
    expect(tickSquat(skipped.state, setup(), now + 6999, rng).events).toEqual([]);
    const end = tickSquat(skipped.state, setup(), now + 7000, rng);
    expect(end.events).toEqual(["end"]);
    expect(end.state.phase).toBe("finished");
    expect(formatSquatResult(end.state)).toBe("Squats reached 1/2");
  });

  it("shows a new number with every squat after the first with dual task", () => {
    let { state, now } = untilField(started(settings({}, { dualTask: true })), 0);
    expect(state.tally.digitsShown).toBe(1);
    const first = state.digit;
    state = registerHit(state, now + SETTLE_MS).state;
    ({ state, now } = untilField(state, now + SETTLE_MS));
    expect(state.tally.digitsShown).toBe(2);
    expect(state.digit).not.toBe(first);
    expect(toFrame(state, setup(), wall).center).toEqual({ kind: "digit", value: state.digit });
  });
});

describe("formatSquatResult", () => {
  it("has no times in it (S4)", () => {
    const state = started(settings({}, { dualTask: true }));
    const result = formatSquatResult({
      ...state,
      tally: { ...state.tally, handsHit: 8, handsShown: 10, digitsShown: 10 },
    });
    expect(result).toBe("Squats reached 8/10 · Numbers shown 10");
    expect(result).not.toMatch(/\d:\d\d|ms|\bs\b/);
  });

  it("tells where the run is", () => {
    const state = started(settings({ reps: 10 }));
    expect(squatProgress(state)).toBe("Squat 1 of 10");
    expect(squatProgress({ ...state, fieldCount: 3 })).toBe("Squat 3 of 10");
  });
});

describe("validateSquat", () => {
  it("accepts the default setup", () => {
    expect(validateSquat(setup(), settings(), [wall], camera)).toEqual([]);
  });

  it("needs the wall area down at the field and wide enough", () => {
    expect(validateSquat(setup({ bottomAboveFloorCm: 30 }), settings(), [wall], camera)).toEqual([
      "The wall area does not reach down to the squat field.",
    ]);
    expect(
      validateSquat(setup({ widthCm: 100 }), settings({ sideCm: 60 }), [wall], camera),
    ).toEqual(["The wall area is too narrow for the squat field this far from the middle."]);
  });

  it("needs the camera, like the reach program", () => {
    expect(validateSquat(setup(), settings(), [wall], { ...camera, corners: null })).toEqual([
      "Calibrate the camera first.",
    ]);
  });
});

describe("squatExamples", () => {
  it("draws both sides, or one field between the feet", () => {
    expect(squatExamples(setup(), settings({ sideCm: 30 })).map((f) => f.xCm)).toEqual([120, 180]);
    expect(squatExamples(setup(), settings({ sideCm: 0 })).map((f) => f.xCm)).toEqual([150]);
  });
});

describe("squat fields at shoulder height (task 11)", () => {
  it("puts the shoulders at 82 % of the height, to 5 cm", () => {
    expect(shoulderFor(175)).toBe(145);
    expect(shoulderFor(160)).toBe(130);
    expect(DEFAULT_PLACEMENT.shoulderCm).toBe(145);
  });

  it("stays by the feet unless both levels are chosen, and never three alike", () => {
    expect(nextLevel("feet", ["feet", "feet"], () => 0.9)).toBe("feet");
    expect(nextLevel("both", ["feet", "feet"], () => 0.1)).toBe("shoulders");
    expect(nextLevel("both", ["shoulders", "shoulders"], () => 0.9)).toBe("feet");
    expect(nextLevel("both", ["feet", "shoulders"], () => 0.9)).toBe("shoulders");
  });

  it("mixes fields by the feet and at shoulder height and counts each", () => {
    let chance = 7;
    const mixed = () => {
      chance = (chance * 9301 + 49297) % 233280;
      return chance / 233280;
    };
    let state = confirmPosition(
      createSquat(settings({ reps: 20, levels: "both" }), DEFAULT_PLACEMENT, 0, mixed).state,
      0,
    ).state;
    const heights = new Set<number>();
    const seen: string[] = [];
    for (let now = 0; state.phase === "running" && now < 600_000; now += 100) {
      state = tickSquat(state, setup(), now, mixed).state;
      if (state.field) {
        heights.add(state.field.yCm);
        seen.push(state.field.level ?? "none");
        // reach the shoulder fields, skip the ones by the feet
        state =
          state.field.level === "shoulders"
            ? registerHit(state, now + SETTLE_MS).state
            : skipField(state, now).state;
      }
    }
    expect(heights).toEqual(new Set([20, 145]));
    for (let i = 2; i < seen.length; i++) {
      expect(seen[i] === seen[i - 1] && seen[i] === seen[i - 2]).toBe(false);
    }
    const { feet, shoulders } = state.tally.levels;
    expect(feet.shown + shoulders.shown).toBe(20);
    expect(feet.hit).toBe(0);
    expect(shoulders.hit).toBe(shoulders.shown);
    expect(formatSquatResult(state)).toBe(
      `Squats reached ${shoulders.shown}/20 (Feet 0/${feet.shown} · Shoulders ${shoulders.shown}/${shoulders.shown})`,
    );
  });

  it("only says the levels in the result when both are used", () => {
    const state = started(settings({ reps: 10 }));
    expect(formatSquatResult(state)).toBe("Squats reached 0/0");
  });

  it("needs the wall area up to shoulder height when both are used", () => {
    const low = setup({ heightCm: 150 });
    expect(validateSquat(low, settings({ levels: "feet" }), [wall], camera)).toEqual([]);
    expect(validateSquat(low, settings({ levels: "both" }), [wall], camera)).toEqual([
      "The wall area does not reach up to shoulder height (145 cm).",
    ]);
  });

  it("draws the shoulder fields too", () => {
    const fields = squatExamples(setup(), settings({ levels: "both" }), DEFAULT_PLACEMENT);
    expect(fields.map((f) => [f.xCm, f.yCm])).toEqual([
      [120, 20],
      [180, 20],
      [120, 145],
      [180, 145],
    ]);
  });
});
