import { describe, expect, it } from "vitest";

import {
  EDGE_MARGIN_CM,
  FOOT_BAND_CM,
  HAND_BAND_CM,
  MAX_SAME_LIMB_IN_ROW,
  SETTLE_MS,
  DEFAULT_SIDE_CM,
  SIZES_CM,
  FIELD_MS,
  DURATION_S,
  clampDurationS,
  clampFieldMs,
  confirmPosition,
  coordinationWallSurface,
  pauseFor,
  createRun,
  DEFAULT_PLACEMENT,
  defaultSettings,
  directionsOf,
  emptyCustomer,
  handBandFor,
  heightRange,
  resolvePlacement,
  skipField,
  withPlacement,
  formatResult,
  markInPlace,
  nextDigit,
  nextLimb,
  registerHit,
  sideRange,
  sideZones,
  stopRun,
  tick,
  toFrame,
  validateSetup,
  type Limb,
  type RunSettings,
  type RunState,
} from "./coordination";
import {
  BLANK_SOURCE,
  upgradeCamera,
  upgradeCoordination,
  type CameraConfig,
  type CoordinationSetup,
  type Surface,
} from "./types";

/** A small fixed-seed generator, so every run of the tests sees the same "chance". */
const seeded = (seed = 1) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
};

const setup = (patch: Partial<CoordinationSetup> = {}): CoordinationSetup => ({
  wallSurfaceId: "wall",
  widthCm: 300,
  heightCm: 200,
  bottomAboveFloorCm: 0,
  personWidthCm: 56,
  personHeightCm: 175,
  ...patch,
});

const settings = (patch: Partial<RunSettings> = {}): RunSettings => ({
  ...defaultSettings(),
  ...patch,
});

const wall = (patch: Partial<Surface> = {}): Surface => ({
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
  ...patch,
});

const calibrated = (patch: Partial<CameraConfig> = {}): CameraConfig => ({
  ...upgradeCamera(undefined),
  corners: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ],
  ...patch,
});

/** A run whose customer is in place at `now`. */
const begin = (runSettings: RunSettings, now: number, rng: () => number) =>
  confirmPosition(createRun(runSettings, now, rng).state, now).state;

/** Runs `tick` until a field is up, and returns that state. Confirms the position first. */
const untilField = (state: RunState, now: number, rng: () => number, wallSetup = setup()) => {
  let current = state.phase === "positioning" ? confirmPosition(state, now).state : state;
  let t = now;
  while (!current.field && current.phase === "running") {
    t += 50;
    current = tick(current, wallSetup, t, rng).state;
  }
  return { state: current, now: t };
};

describe("createRun", () => {
  it("waits for the customer to stand on the figure before anything starts", () => {
    const rng = seeded();
    const { state, events } = createRun(settings({ durationS: 60 }), 1000, rng);
    expect(events).toEqual([]);
    expect(state.phase).toBe("positioning");
    expect(state.field).toBeNull();
    expect(state.tally.digitsShown).toBe(0);
    expect(state.digit).toBeNull();
    // no fields and no end while waiting, however long it takes
    expect(tick(state, setup(), 500_000, rng)).toEqual({ state, events: [] });
  });

  it("plays the start sound and runs for the chosen time once the customer is in place", () => {
    const { state } = createRun(settings({ durationS: 60 }), 1000, seeded());
    const { state: started, events } = confirmPosition(state, 5000);
    expect(events).toEqual(["start"]);
    expect(started.phase).toBe("running");
    expect(started.startedAt).toBe(5000);
    expect(started.endsAt).toBe(65_000);
    expect(started.nextFieldAt).toBe(5000 + started.pauseMs);
    expect(confirmPosition(started, 9000)).toEqual({ state: started, events: [] });
  });

  it("keeps the figure up when the customer is in place, until the PO starts", () => {
    const rng = seeded();
    const { state } = createRun(settings(), 0, rng);
    const placed = markInPlace(state);
    expect(placed.events).toEqual([]);
    expect(placed.state.phase).toBe("positioning");
    const person = { kind: "person", widthCm: 56, heightCm: 175 };
    expect(toFrame(state, setup(), wall()).center).toEqual(person);
    expect(toFrame(placed.state, setup(), wall()).center).toEqual(person);
    expect(placed.state.personInPlace).toBe(true);
    expect(tick(placed.state, setup(), 500_000, rng).state).toBe(placed.state);
    expect(confirmPosition(placed.state, 100).state.phase).toBe("running");
  });

  it("takes the speed and length from the sliders, with the pause following the speed", () => {
    const { state } = createRun(settings({ fieldMs: 1800, durationS: 270 }), 0, seeded());
    expect(state.visibleMs).toBe(1800);
    expect(state.pauseMs).toBe(720);
    expect(state.endsAt).toBe(270_000);
  });

  it("keeps slider values within their range and on their steps", () => {
    expect(clampFieldMs(200)).toBe(FIELD_MS.min);
    expect(clampFieldMs(9000)).toBe(FIELD_MS.max);
    expect(clampFieldMs(2449)).toBe(2400);
    expect(clampFieldMs(Number.NaN)).toBe(FIELD_MS.min);
    expect(clampDurationS(0)).toBe(DURATION_S.min);
    expect(clampDurationS(10_000)).toBe(DURATION_S.max);
    expect(clampDurationS(100)).toBe(90);
    expect(pauseFor(2500)).toBe(1000);
  });

  it("shows a number from the start with dual task", () => {
    const { state } = createRun(settings({ dualTask: true }), 0, seeded());
    expect(state.digit).toBeGreaterThanOrEqual(1);
    expect(state.digit).toBeLessThanOrEqual(9);
    expect(state.tally.digitsShown).toBe(1);
  });
});

describe("tick", () => {
  it("shows the first field only after the pause", () => {
    const rng = seeded();
    const state = begin(settings({ fieldMs: 2500 }), 0, rng);
    const visibleMs = 2500;
    const pauseMs = pauseFor(visibleMs);
    expect(tick(state, setup(), pauseMs - 1, rng).state.field).toBeNull();
    const shown = tick(state, setup(), pauseMs, rng).state;
    expect(shown.field).not.toBeNull();
    expect(shown.field?.shownAt).toBe(pauseMs);
    expect(shown.field?.expiresAt).toBe(pauseMs + visibleMs);
    expect(shown.fieldCount).toBe(1);
  });

  it("puts hand fields high and foot fields low, out to the side, inside the wall area", () => {
    const rng = seeded(7);
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      let { state } = createRun(settings({ difficulty, durationS: 180 }), 0, rng);
      let now = 0;
      for (let i = 0; i < 40; i++) {
        ({ state, now } = untilField(state, now, rng));
        const field = state.field!;
        const radius = SIZES_CM[difficulty] / 2;
        expect(field.radiusCm).toBe(radius);
        const band = field.limb === "hand" ? HAND_BAND_CM : FOOT_BAND_CM;
        expect(field.yCm).toBeGreaterThanOrEqual(Math.max(band.min, radius + EDGE_MARGIN_CM));
        expect(field.yCm).toBeLessThanOrEqual(band.max);
        const offset = Math.abs(field.xCm - 150);
        expect(offset).toBeGreaterThanOrEqual(DEFAULT_SIDE_CM.min);
        expect(offset).toBeLessThanOrEqual(DEFAULT_SIDE_CM.max);
        expect(field.xCm - radius).toBeGreaterThanOrEqual(EDGE_MARGIN_CM);
        expect(field.xCm + radius).toBeLessThanOrEqual(300 - EDGE_MARGIN_CM);
        expect(field.side).toBe(field.xCm < 150 ? "left" : "right");
        // let it run out and go on
        ({ state } = tick(state, setup(), field.expiresAt, rng));
        now = field.expiresAt;
      }
    }
  });

  it("counts a field that runs out as shown, not hit, with the wrong sound", () => {
    const rng = seeded();
    const start = createRun(settings({ limbs: "hands" }), 0, rng).state;
    const { state } = untilField(start, 0, rng);
    const field = state.field!;
    const out = tick(state, setup(), field.expiresAt, rng);
    expect(out.events).toEqual(["miss"]);
    expect(out.state.field).toBeNull();
    expect(out.state.tally).toMatchObject({ handsShown: 1, handsHit: 0 });
    expect(out.state.nextFieldAt).toBe(field.expiresAt + pauseFor(2500));
  });

  it("ends the run when the time is over and does not count a field still up", () => {
    const rng = seeded();
    const start = createRun(settings({ durationS: 60, fieldMs: 4000 }), 0, rng).state;
    const { state } = untilField(start, 0, rng);
    const end = tick(state, setup(), 60_000, rng);
    expect(end.events).toEqual(["end"]);
    expect(end.state.phase).toBe("finished");
    expect(end.state.field).toBeNull();
    expect(end.state.tally.handsShown + end.state.tally.feetShown).toBe(0);
    // nothing more happens once finished
    expect(tick(end.state, setup(), 70_000, rng)).toEqual({ state: end.state, events: [] });
  });

  it("does not start a field that cannot run its full time before the end", () => {
    const rng = seeded();
    const state = begin(settings({ durationS: 60, fieldMs: 4000 }), 0, rng);
    const late = { ...state, nextFieldAt: 57_000 };
    // slow fields stay up 4 s, so one starting at 57 s would end after the 60 s
    expect(tick(late, setup(), 57_000, rng).state.field).toBeNull();
    const inTime = { ...state, nextFieldAt: 56_000 };
    expect(tick(inTime, setup(), 56_000, rng).state.field).not.toBeNull();
  });

  it("shows a new number with every field but the first, never the same twice in a row", () => {
    const rng = seeded(3);
    let { state } = createRun(settings({ dualTask: true, durationS: 180 }), 0, rng);
    const first = state.digit;
    let now = 0;
    ({ state, now } = untilField(state, now, rng));
    expect(state.digit).toBe(first);
    expect(state.tally.digitsShown).toBe(1);
    let previous = state.digit;
    for (let i = 0; i < 20; i++) {
      ({ state } = tick(state, setup(), state.field!.expiresAt, rng));
      ({ state, now } = untilField(state, state.nextFieldAt - 50, rng));
      expect(state.digit).not.toBe(previous);
      previous = state.digit;
    }
    expect(state.tally.digitsShown).toBe(state.fieldCount);
  });
});

describe("registerHit", () => {
  const ready = () => {
    const rng = seeded();
    const start = createRun(settings({ limbs: "feet" }), 0, rng).state;
    return untilField(start, 0, rng).state;
  };

  it("ignores movement right after the field appears, which is its own light", () => {
    const state = ready();
    const early = registerHit(state, state.field!.shownAt + SETTLE_MS - 1);
    expect(early.events).toEqual([]);
    expect(early.state).toBe(state);
  });

  it("counts a hit between settling and running out, with the right sound", () => {
    const state = ready();
    const at = state.field!.shownAt + SETTLE_MS;
    const hit = registerHit(state, at);
    expect(hit.events).toEqual(["hit"]);
    expect(hit.state.field).toBeNull();
    expect(hit.state.tally).toMatchObject({ feetShown: 1, feetHit: 1 });
    expect(hit.state.nextFieldAt).toBe(at + pauseFor(2500));
  });

  it("counts a hand or foot that stays on the field once", () => {
    const state = ready();
    const at = state.field!.shownAt + SETTLE_MS + 100;
    const first = registerHit(state, at);
    const second = registerHit(first.state, at + 40);
    expect(second.events).toEqual([]);
    expect(second.state.tally).toEqual(first.state.tally);
  });

  it("ignores movement once the field has run out", () => {
    const state = ready();
    expect(registerHit(state, state.field!.expiresAt).events).toEqual([]);
  });
});

describe("stopRun", () => {
  it("keeps the result so far, drops the field still up and plays no sound", () => {
    const rng = seeded();
    const start = createRun(settings({ limbs: "hands" }), 0, rng).state;
    let { state } = untilField(start, 0, rng);
    state = registerHit(state, state.field!.shownAt + SETTLE_MS).state;
    ({ state } = untilField(state, state.nextFieldAt - 50, rng));
    const stopped = stopRun(state);
    expect(stopped.events).toEqual([]);
    expect(stopped.state.phase).toBe("finished");
    expect(stopped.state.field).toBeNull();
    expect(stopped.state.tally).toMatchObject({ handsHit: 1, handsShown: 1 });
  });
});

describe("nextLimb", () => {
  it("gives only the chosen limb", () => {
    const rng = seeded();
    for (let i = 0; i < 20; i++) {
      expect(nextLimb("hands", [], rng)).toBe("hand");
      expect(nextLimb("feet", [], rng)).toBe("foot");
    }
  });

  it("never gives the same limb three times in a row with both", () => {
    const rng = seeded(11);
    const limbs: Limb[] = [];
    for (let i = 0; i < 500; i++) {
      limbs.push(nextLimb("both", limbs.slice(-MAX_SAME_LIMB_IN_ROW), rng));
    }
    for (let i = MAX_SAME_LIMB_IN_ROW; i < limbs.length; i++) {
      const run = limbs.slice(i - MAX_SAME_LIMB_IN_ROW, i + 1);
      expect(run.every((limb) => limb === run[0])).toBe(false);
    }
    expect(limbs).toContain("hand");
    expect(limbs).toContain("foot");
  });
});

describe("nextDigit", () => {
  it("gives 1-9 and never the previous number", () => {
    const rng = seeded(5);
    let previous: number | null = null;
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const digit = nextDigit(previous, rng);
      expect(Number.isInteger(digit)).toBe(true);
      expect(digit).toBeGreaterThanOrEqual(1);
      expect(digit).toBeLessThanOrEqual(9);
      expect(digit).not.toBe(previous);
      seen.add(digit);
      previous = digit;
    }
    expect(seen.size).toBe(9);
  });
});

describe("sideways distance", () => {
  it("puts fields only as far out as the PO chose", () => {
    const rng = seeded(4);
    let state = begin(settings({ sideMinCm: 60, sideMaxCm: 70, durationS: 600 }), 0, rng);
    let now = 0;
    for (let i = 0; i < 40; i++) {
      ({ state, now } = untilField(state, now, rng));
      const offset = Math.abs(state.field!.xCm - 150);
      expect(offset).toBeGreaterThanOrEqual(60);
      expect(offset).toBeLessThanOrEqual(70);
      ({ state } = tick(state, setup(), state.field!.expiresAt, rng));
    }
  });

  it("cuts the range off where the wall area ends", () => {
    // 300 cm wide, 9 cm radius, 3 cm margin: at most 138 cm from the middle
    expect(sideRange(setup(), 9, { sideMinCm: 40, sideMaxCm: 250 })).toEqual({ min: 40, max: 138 });
    expect(sideRange(setup(), 9, { sideMinCm: 200, sideMaxCm: 250 })).toBeNull();
    expect(
      validateSetup(setup(), settings({ sideMinCm: 200, sideMaxCm: 250 }), [wall()], calibrated()),
    ).toEqual([
      "The wall area is too narrow for fields this far out to the side. Bring them closer in Settings.",
    ]);
  });

  it("marks a stretch on each side of the middle, whole circles included", () => {
    expect(sideZones(setup(), 10, { sideMinCm: 40, sideMaxCm: 100 })).toEqual([
      { left: 40, right: 120 },
      { left: 180, right: 260 },
    ]);
  });
});

describe("validateSetup", () => {
  it("accepts a calibrated camera and a wall area that fits", () => {
    expect(validateSetup(setup(), settings(), [wall()], calibrated())).toEqual([]);
  });

  it("asks for the wall surface", () => {
    expect(
      validateSetup(setup({ wallSurfaceId: null }), settings(), [wall()], calibrated()),
    ).toEqual(["Choose the surface that covers the measured wall area."]);
    expect(
      validateSetup(setup({ wallSurfaceId: "gone" }), settings(), [wall()], calibrated()),
    ).toEqual(["Choose the surface that covers the measured wall area."]);
  });

  it("wants the wall area on the projector the camera watches", () => {
    expect(validateSetup(setup(), settings(), [wall({ outputId: "out2" })], calibrated())).toEqual([
      "The wall area must be on the projector the camera watches.",
    ]);
  });

  it("asks for a calibration", () => {
    expect(validateSetup(setup(), settings(), [wall()], calibrated({ corners: null }))).toEqual([
      "Calibrate the camera first.",
    ]);
  });

  it("wants hand height when hands are used", () => {
    const low = setup({ heightCm: 100 });
    expect(validateSetup(low, settings({ limbs: "hands" }), [wall()], calibrated())).toEqual([
      "The wall area does not reach hand height (120-170 cm).",
    ]);
    expect(validateSetup(low, settings({ limbs: "feet" }), [wall()], calibrated())).toEqual([]);
  });

  it("wants the floor when feet are used", () => {
    const high = setup({ bottomAboveFloorCm: 60 });
    expect(validateSetup(high, settings({ limbs: "feet" }), [wall()], calibrated())).toEqual([
      "The wall area does not reach the floor for foot fields.",
    ]);
    expect(validateSetup(high, settings({ limbs: "hands" }), [wall()], calibrated())).toEqual([]);
  });

  it("wants room out to the side", () => {
    expect(validateSetup(setup({ widthCm: 100 }), settings(), [wall()], calibrated())).toEqual([
      "The wall area is too narrow for fields this far out to the side. Bring them closer in Settings.",
    ]);
  });
});

describe("toFrame", () => {
  it("shows the person figure, then the number with dual task, and the current field", () => {
    const rng = seeded();
    const start = createRun(settings(), 0, rng).state;
    expect(toFrame(start, setup({ personWidthCm: 40 }), wall()).center).toEqual({
      kind: "person",
      widthCm: 40,
      heightCm: 175,
    });
    const { state } = untilField(start, 0, rng);
    expect(toFrame(state, setup(), wall()).center).toBeNull();
    const frame = toFrame(state, setup(), wall());
    expect(frame.outputId).toBe("out1");
    expect(frame.widthCm).toBe(300);
    expect(frame.field).toEqual({
      xCm: state.field!.xCm,
      yCm: state.field!.yCm,
      radiusCm: state.field!.radiusCm,
      limb: state.field!.limb,
    });
    const dual = begin(settings({ dualTask: true }), 0, rng);
    expect(toFrame(dual, setup(), wall()).center).toEqual({ kind: "digit", value: dual.digit });
    expect(toFrame(stopRun(dual).state, setup(), wall()).center).toBeNull();
  });
});

describe("formatResult", () => {
  it("reads like the example: easy, hands and feet, dual task", () => {
    const { state } = createRun(
      settings({ difficulty: "easy", limbs: "both", dualTask: true }),
      0,
      seeded(),
    );
    const tally = { handsHit: 5, handsShown: 5, feetHit: 2, feetShown: 5, digitsShown: 10 };
    expect(formatResult(tally, state)).toBe("Hands 5/5 · Feet 2/5 · Numbers shown 10");
  });

  it("leaves out what was not used", () => {
    const { state } = createRun(settings({ limbs: "feet" }), 0, seeded());
    const tally = { handsHit: 0, handsShown: 0, feetHit: 3, feetShown: 4, digitsShown: 0 };
    expect(formatResult(tally, state)).toBe("Feet 3/4");
  });
});

describe("upgradeCoordination", () => {
  it("gives the defaults to shows saved before the program existed", () => {
    expect(upgradeCoordination(undefined)).toEqual({
      wallSurfaceId: null,
      widthCm: 300,
      heightCm: 200,
      bottomAboveFloorCm: 0,
      personWidthCm: 56,
      personHeightCm: 175,
    });
    expect(upgradeCoordination({ personWidthCm: 5, personHeightCm: 900 })).toMatchObject({
      personWidthCm: 20,
      personHeightCm: 250,
    });
  });

  it("keeps sizes within limits and replaces broken values", () => {
    expect(
      upgradeCoordination({
        wallSurfaceId: "a",
        widthCm: 20,
        heightCm: 5000,
        bottomAboveFloorCm: Number.NaN,
      }),
    ).toEqual({
      wallSurfaceId: "a",
      widthCm: 50,
      heightCm: 1000,
      bottomAboveFloorCm: 0,
      personWidthCm: 56,
      personHeightCm: 175,
    });
    expect(
      upgradeCoordination({ wallSurfaceId: 4 as unknown as string, bottomAboveFloorCm: 400 }),
    ).toMatchObject({ wallSurfaceId: null, bottomAboveFloorCm: 300 });
  });
});

describe("customer profile", () => {
  it("scales the hand heights with the customer's height, to 5 cm", () => {
    expect(handBandFor(175)).toEqual(HAND_BAND_CM);
    expect(handBandFor(140)).toEqual({ min: 95, max: 135 });
    expect(handBandFor(200)).toEqual({ min: 135, max: 195 });
  });

  it("follows the show's standard person until a height is typed in", () => {
    expect(resolvePlacement(emptyCustomer(), setup())).toEqual(DEFAULT_PLACEMENT);
    const standard = setup({ personWidthCm: 50, personHeightCm: 160 });
    expect(resolvePlacement(emptyCustomer(), standard)).toEqual({
      heightCm: 160,
      widthCm: 50,
      handCm: handBandFor(160),
      footCm: FOOT_BAND_CM,
      shoulderCm: 130,
    });
  });

  it("grows the figure's width with the height and keeps the PO's own heights", () => {
    const placement = resolvePlacement(
      { heightCm: 200, handCm: { min: 100, max: 150 }, footCm: null, shoulderCm: null },
      setup(),
    );
    expect(placement).toEqual({
      heightCm: 200,
      widthCm: 64,
      handCm: { min: 100, max: 150 },
      footCm: FOOT_BAND_CM,
      shoulderCm: 165,
    });
  });

  it("puts the customer's size on the figure without touching the saved setup", () => {
    const saved = setup();
    const placement = resolvePlacement({ ...emptyCustomer(), heightCm: 150 }, saved);
    const run = withPlacement(saved, placement);
    expect(run).toMatchObject({ personHeightCm: 150, personWidthCm: 48 });
    expect(saved.personHeightCm).toBe(175);
    expect(withPlacement(saved, DEFAULT_PLACEMENT)).toBe(saved);
    // the figure in the run follows the customer
    const state = createRun(settings(), 0, seeded(), placement).state;
    expect(toFrame(state, run, wall()).center).toEqual({
      kind: "person",
      widthCm: 48,
      heightCm: 150,
    });
  });

  it("puts fields within the PO's own hand heights", () => {
    const placement = resolvePlacement(
      { heightCm: null, handCm: { min: 90, max: 100 }, footCm: null, shoulderCm: null },
      setup(),
    );
    const rng = seeded(5);
    let state = begin(settings({ limbs: "hands", durationS: 180 }), 0, rng);
    state = { ...state, handCm: placement.handCm };
    for (let now = 0; now < 120_000; now += 100) {
      const step = tick(state, setup(), now, rng);
      state = step.state;
      if (state.field) {
        expect(state.field.yCm).toBeGreaterThanOrEqual(90);
        expect(state.field.yCm).toBeLessThanOrEqual(100);
      }
    }
    expect(heightRange("hand", setup(), 9, placement)).toEqual({ min: 90, max: 100 });
  });

  it("names the PO's own hand heights when the wall does not reach them", () => {
    const placement = resolvePlacement(
      { heightCm: null, handCm: { min: 190, max: 220 }, footCm: null, shoulderCm: null },
      setup(),
    );
    expect(
      validateSetup(setup(), settings({ limbs: "hands" }), [wall()], calibrated(), placement),
    ).toEqual(["The wall area does not reach hand height (190-220 cm)."]);
  });
});

describe("skipField", () => {
  it("counts the field as not reached and moves on after the pause", () => {
    const rng = seeded(2);
    let state = begin(settings({ limbs: "hands" }), 0, rng);
    state = tick(state, setup(), state.nextFieldAt, rng).state;
    const skipped = skipField(state, 2000);
    expect(skipped.events).toEqual(["miss"]);
    expect(skipped.state.field).toBeNull();
    expect(skipped.state.nextFieldAt).toBe(2000 + state.pauseMs);
    expect(skipped.state.tally).toMatchObject({ handsHit: 0, handsShown: 1 });
    // nothing to skip
    expect(skipField(skipped.state, 2100)).toEqual({ state: skipped.state, events: [] });
  });
});

describe("directionsOf", () => {
  it("gives left and right, or all three", () => {
    expect(directionsOf("two")).toEqual(["left", "right"]);
    expect(directionsOf("three")).toEqual(["left", "middle", "right"]);
  });
});

describe("coordinationWallSurface", () => {
  it("covers the projector's whole picture on that projector", () => {
    const surface = coordinationWallSurface("w1", "out2", { x: 0.5, y: 0, w: 0.5, h: 1 });
    expect(surface).toMatchObject({ id: "w1", outputId: "out2", visible: true });
    expect(surface.corners).toEqual([
      { x: 0.5, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0.5, y: 1 },
    ]);
    // a fresh wall surface is accepted as the wall area of a calibrated camera on it
    expect(
      validateSetup(
        setup({ wallSurfaceId: "w1" }),
        settings(),
        [surface],
        calibrated({ outputId: "out2" }),
      ),
    ).toEqual([]);
  });
});
