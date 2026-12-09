import {
  EDGE_MARGIN_CM,
  SIZES_CM,
  createRun,
  nextDigit,
  validateWallAndCamera,
  type FrameField,
  type Placement,
  type RunSettings,
  type RunState,
  type Side,
  type Step,
} from "./coordination";
import type { CameraConfig, CoordinationSetup, Surface } from "./types";

/*
 * The squat program: a functional test, not a reaction test. One field for the hands down by
 * the feet; it stays until the customer reaches it or the PO skips it. The run is a number of
 * squats with time to stand up in between, not a length of time.
 */

// ----- Defaults the clinic still has to confirm -----

/** How many squats the PO can choose. */
export const SQUAT_REPS = { min: 1, max: 30, step: 1 };
/** Middle of the field above the floor, in cm: how far down the customer has to go. */
export const SQUAT_HEIGHT_CM = { min: 10, max: 120, step: 5 };
/** Middle of the field from the middle of the wall, sideways, in cm. 0 is between the feet. */
export const SQUAT_SIDE_CM = { min: 0, max: 100, step: 5 };
/** Time to stand up again before the next field, in ms. */
export const SQUAT_REST_MS = { min: 1000, max: 10000, step: 500 };

const clamp = (value: number, range: { min: number; max: number }) =>
  Math.max(range.min, Math.min(range.max, Number.isFinite(value) ? value : range.min));

/**
 * Where squat field number `id` goes. Odd numbers to the left of the feet, even to the right,
 * so both sides are tested; at 0 cm it stays between the feet. The height is kept on the wall.
 */
export const squatPosition = (
  setup: CoordinationSetup,
  squat: { heightCm: number; sideCm: number },
  radiusCm: number,
  id: number,
): { xCm: number; yCm: number; side: Side } => {
  const side: Side = id % 2 === 1 ? "left" : "right";
  const offset = Math.max(0, squat.sideCm);
  const lowest = Math.max(
    setup.bottomAboveFloorCm + radiusCm + EDGE_MARGIN_CM,
    radiusCm + EDGE_MARGIN_CM,
  );
  const highest = setup.bottomAboveFloorCm + setup.heightCm - radiusCm - EDGE_MARGIN_CM;
  return {
    side,
    xCm: setup.widthCm / 2 + (side === "left" ? -offset : offset),
    yCm: Math.max(lowest, Math.min(highest, squat.heightCm)),
  };
};

/** A new squat run, showing the person figure until the PO starts it. */
export const createSquat = (
  settings: RunSettings,
  placement: Placement,
  now: number,
  rng: () => number,
): Step => {
  const base = createRun(settings, now, rng, placement).state;
  const restMs = clamp(settings.squat.restMs, SQUAT_REST_MS);
  return {
    state: {
      ...base,
      program: "squat",
      limbs: "hands",
      // no time limits: a squat is done when it is reached or skipped
      durationMs: Infinity,
      endsAt: Infinity,
      visibleMs: Infinity,
      pauseMs: restMs,
      nextFieldAt: now + restMs,
      targetCount: Math.round(clamp(settings.squat.reps, SQUAT_REPS)),
    },
    events: [],
  };
};

/** Moves a squat run on: shows the next field after the rest, or ends after the last squat. */
export const tickSquat = (
  state: RunState,
  setup: CoordinationSetup,
  now: number,
  rng: () => number,
): Step => {
  if (state.phase !== "running" || state.field || now < state.nextFieldAt) {
    return { state, events: [] };
  }
  if (state.fieldCount >= state.targetCount) {
    return { state: { ...state, phase: "finished" }, events: ["end"] };
  }
  const fieldCount = state.fieldCount + 1;
  const spot = squatPosition(
    setup,
    { heightCm: state.squatHeightCm, sideCm: state.squatSideCm },
    state.radiusCm,
    fieldCount,
  );
  // the first squat keeps the number shown at the start, as the fields of the reach program do
  const newDigit = state.dualTask && fieldCount > 1;
  return {
    state: {
      ...state,
      fieldCount,
      field: {
        id: fieldCount,
        limb: "hand",
        side: spot.side,
        xCm: spot.xCm,
        yCm: spot.yCm,
        radiusCm: state.radiusCm,
        shownAt: now,
        expiresAt: Infinity,
      },
      digit: newDigit ? nextDigit(state.digit, rng) : state.digit,
      tally: newDigit ? { ...state.tally, digitsShown: state.tally.digitsShown + 1 } : state.tally,
    },
    events: [],
  };
};

/** Reasons the squat program cannot start; empty when it can. */
export const validateSquat = (
  setup: CoordinationSetup,
  settings: RunSettings,
  surfaces: Surface[],
  camera: CameraConfig,
): string[] => {
  const problems = validateWallAndCamera(setup, surfaces, camera);
  const radiusCm = SIZES_CM[settings.difficulty] / 2;
  const { heightCm, sideCm } = settings.squat;
  // a field cannot go below the floor, so a big field sits a little higher instead
  const lowestEdge = Math.max(heightCm, radiusCm + EDGE_MARGIN_CM) - radiusCm - EDGE_MARGIN_CM;
  if (lowestEdge < setup.bottomAboveFloorCm) {
    problems.push("The wall area does not reach down to the squat field.");
  }
  if (sideCm + radiusCm + EDGE_MARGIN_CM > setup.widthCm / 2) {
    problems.push("The wall area is too narrow for the squat field this far from the middle.");
  }
  return problems;
};

/** The squat fields as they will come: left and right of the feet, or one between them. */
export const squatExamples = (setup: CoordinationSetup, settings: RunSettings): FrameField[] => {
  const radiusCm = SIZES_CM[settings.difficulty] / 2;
  const ids = settings.squat.sideCm > 0 ? [1, 2] : [1];
  return ids.map((id) => {
    const spot = squatPosition(setup, settings.squat, radiusCm, id);
    return { xCm: spot.xCm, yCm: spot.yCm, radiusCm, limb: "hand" };
  });
};

/** The result as the PO reads it, such as "Squats reached 8/10 · Numbers shown 10". No times. */
export const formatSquatResult = (state: RunState): string => {
  const parts = [`Squats reached ${state.tally.handsHit}/${state.tally.handsShown}`];
  if (state.dualTask) parts.push(`Numbers shown ${state.tally.digitsShown}`);
  return parts.join(" · ");
};

/** Where the run is, such as "Squat 3 of 10". */
export const squatProgress = (state: RunState): string =>
  `Squat ${Math.max(1, state.fieldCount)} of ${state.targetCount}`;
