import {
  DEFAULT_PLACEMENT,
  EDGE_MARGIN_CM,
  MAX_SAME_LIMB_IN_ROW,
  SIZES_CM,
  createRun,
  nextDigit,
  validateWallAndCamera,
  type FrameField,
  type Placement,
  type RunSettings,
  type RunState,
  type Side,
  type SquatLevel,
  type SquatLevels,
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
/** The ends of the shoulder height slider, in cm above the floor. */
export const SHOULDER_LIMITS_CM = { min: 80, max: 200, step: 5 };

/**
 * The level of the next squat field. With both, chance decides, so the customer cannot
 * know whether to go down or reach up, but never more than MAX_SAME_LIMB_IN_ROW alike.
 */
export const nextLevel = (
  levels: SquatLevels,
  recent: SquatLevel[],
  rng: () => number,
): SquatLevel => {
  if (levels === "feet") return "feet";
  const last = recent.slice(-MAX_SAME_LIMB_IN_ROW);
  if (last.length === MAX_SAME_LIMB_IN_ROW && last.every((level) => level === last[0])) {
    return last[0] === "feet" ? "shoulders" : "feet";
  }
  return rng() < 0.5 ? "feet" : "shoulders";
};

const LEVELS_USED: Record<SquatLevels, SquatLevel[]> = {
  feet: ["feet"],
  both: ["feet", "shoulders"],
};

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
  const level = nextLevel(state.squatLevels, state.recentLevels, rng);
  const spot = squatPosition(
    setup,
    {
      heightCm: level === "feet" ? state.squatHeightCm : state.shoulderCm,
      sideCm: state.squatSideCm,
    },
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
        level,
      },
      recentLevels: [...state.recentLevels, level].slice(-MAX_SAME_LIMB_IN_ROW),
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
  placement: Placement = DEFAULT_PLACEMENT,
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
  if (
    settings.squat.levels === "both" &&
    placement.shoulderCm + radiusCm + EDGE_MARGIN_CM > setup.bottomAboveFloorCm + setup.heightCm
  ) {
    problems.push(
      `The wall area does not reach up to shoulder height (${placement.shoulderCm} cm).`,
    );
  }
  return problems;
};

/**
 * The squat fields as they will come: left and right of the feet, or one between them, and
 * the same at shoulder height when both levels are used.
 */
export const squatExamples = (
  setup: CoordinationSetup,
  settings: RunSettings,
  placement: Placement = DEFAULT_PLACEMENT,
): FrameField[] => {
  const radiusCm = SIZES_CM[settings.difficulty] / 2;
  const ids = settings.squat.sideCm > 0 ? [1, 2] : [1];
  return LEVELS_USED[settings.squat.levels].flatMap((level) =>
    ids.map((id) => {
      const heightCm = level === "feet" ? settings.squat.heightCm : placement.shoulderCm;
      const spot = squatPosition(setup, { heightCm, sideCm: settings.squat.sideCm }, radiusCm, id);
      return { xCm: spot.xCm, yCm: spot.yCm, radiusCm, limb: "hand" as const };
    }),
  );
};

/**
 * The result as the PO reads it, such as "Squats reached 8/10 · Numbers shown 10", with the
 * levels when both are used: "Squats reached 8/10 (Feet 5/6 · Shoulders 3/4)". No times.
 */
export const formatSquatResult = (state: RunState): string => {
  const { tally } = state;
  let reached = `Squats reached ${tally.handsHit}/${tally.handsShown}`;
  if (state.squatLevels === "both") {
    const { feet, shoulders } = tally.levels;
    reached += ` (Feet ${feet.hit}/${feet.shown} · Shoulders ${shoulders.hit}/${shoulders.shown})`;
  }
  const parts = [reached];
  if (state.dualTask) parts.push(`Numbers shown ${state.tally.digitsShown}`);
  return parts.join(" · ");
};

/** Where the run is, such as "Squat 3 of 10". */
export const squatProgress = (state: RunState): string =>
  `Squat ${Math.max(1, state.fieldCount)} of ${state.targetCount}`;
