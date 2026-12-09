import {
  BLANK_SOURCE,
  type CameraConfig,
  type CoordinationSetup,
  type OutputRegion,
  type Surface,
} from "./types";
import type { Pt } from "./warp";

/*
 * The coordination program: one field at a time out to the side of the wall, which the
 * customer hits with a hand or a foot while looking at the middle.
 *
 * Plain functions only. Time (`now`) and chance (`rng`) come in as arguments, so every rule
 * can be tested without a camera, a projector or a clock.
 */

// ----- Defaults the clinic still has to confirm -----

/** Field diameter in cm for each difficulty. "normal" is roughly a hand. */
export const SIZES_CM: Record<Difficulty, number> = { easy: 30, normal: 18, hard: 10 };

/** How long a field stays up, in ms: the speed. Shorter is faster. */
export const FIELD_MS = { min: 1000, max: 5000, step: 100 };

/** The pause before the next field, as a share of how long a field stays up. */
export const PAUSE_SHARE = 0.4;

/** Run lengths the PO can choose from, in seconds. */
export const DURATION_S = { min: 30, max: 600, step: 30 };

const clampStep = (value: number, range: { min: number; max: number; step: number }) => {
  if (!Number.isFinite(value)) return range.min;
  const stepped = range.min + Math.round((value - range.min) / range.step) * range.step;
  return Math.max(range.min, Math.min(range.max, stepped));
};

/** A field time within FIELD_MS, on its steps. */
export const clampFieldMs = (ms: number) => clampStep(ms, FIELD_MS);

/** A run length within DURATION_S, on its steps. */
export const clampDurationS = (s: number) => clampStep(s, DURATION_S);

/** The pause before the next field for this field time. */
export const pauseFor = (fieldMs: number) => Math.round(fieldMs * PAUSE_SHARE);

/** Where the middle of a hand field may be, in cm above the floor. */
export const HAND_BAND_CM = { min: 120, max: 170 };

/** Where the middle of a foot field may be, in cm above the floor. */
export const FOOT_BAND_CM = { min: 10, max: 35 };

/**
 * How far the middle of a field may be from the middle of the wall area, sideways, in cm:
 * the range the PO can choose from, and the default.
 */
export const SIDE_OFFSET_CM = { min: 10, max: 250, step: 5 };
export const DEFAULT_SIDE_CM = { min: 40, max: 110 };

/** Space kept between a field and the edge of the wall area (or the floor), in cm. */
export const EDGE_MARGIN_CM = 3;

/** Movement this soon after a field appears is the field's own light, not the customer. */
export const SETTLE_MS = 300;

/** With both hands and feet, the same limb comes at most this many times in a row. */
export const MAX_SAME_LIMB_IN_ROW = 2;

/** Height of PERSON_OUTLINE as drawn, in cm from the floor. */
export const PERSON_HEIGHT_CM = 175;
/** Width of PERSON_OUTLINE as drawn, in cm: the widest point is the arms. */
export const PERSON_WIDTH_CM = 56;

/**
 * Outline of a standing person in cm: x from the middle of the body, y up from the floor.
 * The head is drawn on its own as a circle (PERSON_HEAD). Scale it with `personScale` to
 * the size set up for the show.
 */
export const PERSON_OUTLINE = [
  "M-5,152 L-20,147 Q-24,145 -24,140 L-28,96 Q-28,90 -23,90 Q-20,90 -20,95",
  "L-17,128 L-15,96 L-13,4 Q-13,0 -9,0 L-4,0 Q-2,0 -2,4 L-1,86 L1,86 L2,4 Q2,0 4,0",
  "L9,0 Q13,0 13,4 L15,96 L17,128 L20,95 Q20,90 23,90 Q28,90 28,96 L24,140",
  "Q24,145 20,147 L5,152 Z",
].join(" ");

/** The head of the person figure, in the same cm as PERSON_OUTLINE. */
export const PERSON_HEAD = { cy: PERSON_HEIGHT_CM - 11, r: 10 };

/** Height of the dual-task number on the wall, in cm. */
export const DIGIT_CM = 25;
/** Space between the top of the wall area and the number, in cm. */
export const DIGIT_TOP_MARGIN_CM = 5;
/**
 * Where the middle of the number is, in cm down from the top of the wall area: at the top,
 * above the customer's head, so their body does not hide it.
 */
export const DIGIT_CENTER_FROM_TOP_CM = DIGIT_TOP_MARGIN_CM + DIGIT_CM / 2;

/** SVG scale that draws PERSON_OUTLINE at this size, upright with y going down. */
export const personScale = (widthCm: number, heightCm: number) =>
  `scale(${widthCm / PERSON_WIDTH_CM} ${-heightCm / PERSON_HEIGHT_CM})`;

// ----- Types -----

export type Limbs = "hands" | "feet" | "both";
export type Limb = "hand" | "foot";
export type Side = "left" | "right";
export type Difficulty = "easy" | "normal" | "hard";
/** positioning: the person figure is up until the PO starts the run */
export type RunPhase = "positioning" | "running" | "finished";
export type RunEvent = "start" | "hit" | "miss" | "end";

export type RunSettings = {
  limbs: Limbs;
  difficulty: Difficulty;
  /** how long a field stays up, in ms: the speed; the pause follows from it */
  fieldMs: number;
  /** a number at the top of the wall that the customer says out loud */
  dualTask: boolean;
  /** length of the run in seconds */
  durationS: number;
  /** closest the middle of a field comes to the middle of the wall, sideways, in cm */
  sideMinCm: number;
  /** farthest the middle of a field goes from the middle of the wall, sideways, in cm */
  sideMaxCm: number;
};

/** A field on the wall. x from the left edge of the wall area, y from the floor, in cm. */
export type Field = {
  id: number;
  limb: Limb;
  side: Side;
  xCm: number;
  yCm: number;
  radiusCm: number;
  shownAt: number;
  expiresAt: number;
};

export type Tally = {
  handsHit: number;
  handsShown: number;
  feetHit: number;
  feetShown: number;
  digitsShown: number;
};

export type RunState = {
  phase: RunPhase;
  limbs: Limbs;
  dualTask: boolean;
  radiusCm: number;
  /** sideways distances of the fields, as chosen in the settings */
  sideMinCm: number;
  sideMaxCm: number;
  visibleMs: number;
  pauseMs: number;
  /** length of the run; it starts counting when the PO starts the run */
  durationMs: number;
  /** while positioning: the camera has seen the customer on the figure */
  personInPlace: boolean;
  /** fields shown so far, also the id of the latest one */
  fieldCount: number;
  startedAt: number;
  endsAt: number;
  field: Field | null;
  nextFieldAt: number;
  digit: number | null;
  /** the latest limbs, newest last, at most MAX_SAME_LIMB_IN_ROW */
  recentLimbs: Limb[];
  tally: Tally;
};

export type Step = { state: RunState; events: RunEvent[] };

/** What the middle shows: where to stand before the run, the number with dual task. */
export type CenterMark =
  { kind: "person"; widthCm: number; heightCm: number } | { kind: "digit"; value: number } | null;

export type FrameField = { xCm: number; yCm: number; radiusCm: number; limb: Limb };

/** What the projector shows during a run. Positions and sizes only, nothing about the customer. */
export type CoordinationFrame = {
  outputId: string;
  wallCorners: Pt[];
  widthCm: number;
  heightCm: number;
  bottomAboveFloorCm: number;
  center: CenterMark;
  field: FrameField | null;
};

// ----- Helpers -----

const between = (rng: () => number, min: number, max: number) => min + rng() * (max - min);

type Range = { min: number; max: number };

/** Heights (cm above the floor) the middle of a field of this limb may have, or null. */
export const heightRange = (
  limb: Limb,
  setup: CoordinationSetup,
  radiusCm: number,
): Range | null => {
  const band = limb === "hand" ? HAND_BAND_CM : FOOT_BAND_CM;
  const lowest = setup.bottomAboveFloorCm + radiusCm + EDGE_MARGIN_CM;
  const highest = setup.bottomAboveFloorCm + setup.heightCm - radiusCm - EDGE_MARGIN_CM;
  const min = Math.max(band.min, lowest, limb === "foot" ? radiusCm + EDGE_MARGIN_CM : 0);
  const max = Math.min(band.max, highest);
  return min <= max ? { min, max } : null;
};

/**
 * Sideways distances (cm from the middle) a field may have: the PO's choice, cut off where
 * the wall area ends. null when even the closest one does not fit on the wall.
 */
export const sideRange = (
  setup: CoordinationSetup,
  radiusCm: number,
  side: { sideMinCm: number; sideMaxCm: number } = {
    sideMinCm: DEFAULT_SIDE_CM.min,
    sideMaxCm: DEFAULT_SIDE_CM.max,
  },
): Range | null => {
  const min = Math.min(side.sideMinCm, side.sideMaxCm);
  const max = Math.min(
    Math.max(side.sideMinCm, side.sideMaxCm),
    setup.widthCm / 2 - radiusCm - EDGE_MARGIN_CM,
  );
  return max >= min ? { min, max } : null;
};

/** A stretch of the wall area sideways, in cm from its left edge. */
export type SideZone = { left: number; right: number };

/**
 * Where fields can reach sideways, whole circles included: one stretch on each side of the
 * middle. The whole width when the fields do not fit.
 */
export const sideZones = (
  setup: CoordinationSetup,
  radiusCm: number,
  side: { sideMinCm: number; sideMaxCm: number },
): SideZone[] => {
  const range = sideRange(setup, radiusCm, side);
  if (!range) return [{ left: 0, right: setup.widthCm }];
  const mid = setup.widthCm / 2;
  const inner = Math.max(0, range.min - radiusCm);
  const outer = range.max + radiusCm;
  return [
    { left: Math.max(0, mid - outer), right: mid - inner },
    { left: mid + inner, right: Math.min(setup.widthCm, mid + outer) },
  ];
};

const limbsUsed = (limbs: Limbs): Limb[] =>
  limbs === "hands" ? ["hand"] : limbs === "feet" ? ["foot"] : ["hand", "foot"];

const emptyTally = (): Tally => ({
  handsHit: 0,
  handsShown: 0,
  feetHit: 0,
  feetShown: 0,
  digitsShown: 0,
});

/** Counts the current field as shown, and as hit when `hit`. */
const settle = (tally: Tally, limb: Limb, hit: boolean): Tally =>
  limb === "hand"
    ? { ...tally, handsShown: tally.handsShown + 1, handsHit: tally.handsHit + (hit ? 1 : 0) }
    : { ...tally, feetShown: tally.feetShown + 1, feetHit: tally.feetHit + (hit ? 1 : 0) };

// ----- Rules -----

export const defaultSettings = (): RunSettings => ({
  limbs: "both",
  difficulty: "normal",
  fieldMs: 2500,
  dualTask: false,
  durationS: 120,
  sideMinCm: DEFAULT_SIDE_CM.min,
  sideMaxCm: DEFAULT_SIDE_CM.max,
});

/** A number 1-9, never the one shown just before. */
export const nextDigit = (previous: number | null, rng: () => number): number => {
  if (previous === null || previous < 1 || previous > 9) return 1 + Math.floor(rng() * 9);
  const digit = 1 + Math.floor(rng() * 8);
  return digit >= previous ? digit + 1 : digit;
};

/** The limb for the next field. With both, never more than MAX_SAME_LIMB_IN_ROW alike in a row. */
export const nextLimb = (limbs: Limbs, recent: Limb[], rng: () => number): Limb => {
  if (limbs === "hands") return "hand";
  if (limbs === "feet") return "foot";
  const last = recent.slice(-MAX_SAME_LIMB_IN_ROW);
  if (last.length === MAX_SAME_LIMB_IN_ROW && last.every((limb) => limb === last[0])) {
    return last[0] === "hand" ? "foot" : "hand";
  }
  return rng() < 0.5 ? "hand" : "foot";
};

/**
 * Where the next field goes. Its times are set by `tick`, which shows it. Assumes a setup
 * that `validateSetup` accepted; otherwise the field is kept inside the wall area as well
 * as it can be.
 */
export const nextField = (
  state: RunState,
  setup: CoordinationSetup,
  rng: () => number,
  id: number,
): Field => {
  const limb = nextLimb(state.limbs, state.recentLimbs, rng);
  const side: Side = rng() < 0.5 ? "left" : "right";
  const radiusCm = state.radiusCm;
  const sideways = sideRange(setup, radiusCm, state) ?? { min: 0, max: 0 };
  const offset = between(rng, sideways.min, sideways.max);
  const heights = heightRange(limb, setup, radiusCm) ?? {
    min: setup.bottomAboveFloorCm + setup.heightCm / 2,
    max: setup.bottomAboveFloorCm + setup.heightCm / 2,
  };
  return {
    id,
    limb,
    side,
    xCm: setup.widthCm / 2 + (side === "left" ? -offset : offset),
    yCm: between(rng, heights.min, heights.max),
    radiusCm,
    shownAt: 0,
    expiresAt: 0,
  };
};

/**
 * A new run, showing the person figure where the customer should stand. The clock starts
 * with `confirmPosition`, when the PO starts the run.
 */
export const createRun = (settings: RunSettings, now: number, rng: () => number): Step => {
  const visibleMs = clampFieldMs(settings.fieldMs);
  const pauseMs = pauseFor(visibleMs);
  const digit = settings.dualTask ? nextDigit(null, rng) : null;
  const durationMs = clampDurationS(settings.durationS) * 1000;
  return {
    state: {
      phase: "positioning",
      limbs: settings.limbs,
      dualTask: settings.dualTask,
      radiusCm: SIZES_CM[settings.difficulty] / 2,
      sideMinCm: settings.sideMinCm,
      sideMaxCm: settings.sideMaxCm,
      visibleMs,
      pauseMs,
      durationMs,
      personInPlace: false,
      fieldCount: 0,
      startedAt: now,
      endsAt: now + durationMs,
      field: null,
      nextFieldAt: now + pauseMs,
      digit,
      recentLimbs: [],
      tally: { ...emptyTally(), digitsShown: digit === null ? 0 : 1 },
    },
    events: [],
  };
};

/** The camera sees the customer on the figure. Only tells the PO; the run still waits. */
export const markInPlace = (state: RunState): Step =>
  state.phase !== "positioning" || state.personInPlace
    ? { state, events: [] }
    : { state: { ...state, personInPlace: true }, events: [] };

/** The PO starts the run: the figure goes and the clock starts now. */
export const confirmPosition = (state: RunState, now: number): Step =>
  state.phase !== "positioning"
    ? { state, events: [] }
    : {
        state: {
          ...state,
          phase: "running",
          startedAt: now,
          endsAt: now + state.durationMs,
          nextFieldAt: now + state.pauseMs,
        },
        events: ["start"],
      };

/** Moves the run on to `now`: ends it, lets a field run out, or shows the next field. */
export const tick = (
  state: RunState,
  setup: CoordinationSetup,
  now: number,
  rng: () => number,
): Step => {
  if (state.phase !== "running") return { state, events: [] };

  // a field still up when the time is over is not counted: the customer had no fair chance
  if (now >= state.endsAt) {
    return { state: { ...state, phase: "finished", field: null }, events: ["end"] };
  }

  const { field } = state;
  if (field && now >= field.expiresAt) {
    return {
      state: {
        ...state,
        field: null,
        nextFieldAt: now + state.pauseMs,
        tally: settle(state.tally, field.limb, false),
      },
      events: ["miss"],
    };
  }

  // only start a field that can run its full time before the end
  if (!field && now >= state.nextFieldAt && now + state.visibleMs <= state.endsAt) {
    const fieldCount = state.fieldCount + 1;
    const next = {
      ...nextField(state, setup, rng, fieldCount),
      shownAt: now,
      expiresAt: now + state.visibleMs,
    };
    // the first field keeps the number shown at the start, so numbers shown = fields shown
    const newDigit = state.dualTask && fieldCount > 1;
    return {
      state: {
        ...state,
        fieldCount,
        field: next,
        recentLimbs: [...state.recentLimbs, next.limb].slice(-MAX_SAME_LIMB_IN_ROW),
        digit: newDigit ? nextDigit(state.digit, rng) : state.digit,
        tally: newDigit
          ? { ...state.tally, digitsShown: state.tally.digitsShown + 1 }
          : state.tally,
      },
      events: [],
    };
  }

  return { state, events: [] };
};

/**
 * The camera saw something in the current field. The first registration decides the field,
 * so a hand that stays on the wall counts once.
 */
export const registerHit = (state: RunState, now: number): Step => {
  const { field } = state;
  if (
    state.phase !== "running" ||
    !field ||
    now < field.shownAt + SETTLE_MS ||
    now >= field.expiresAt
  ) {
    return { state, events: [] };
  }
  return {
    state: {
      ...state,
      field: null,
      nextFieldAt: now + state.pauseMs,
      tally: settle(state.tally, field.limb, true),
    },
    events: ["hit"],
  };
};

/** The PO stops early. A field still up is not counted, and no end sound plays. */
export const stopRun = (state: RunState): Step => ({
  state: { ...state, phase: "finished", field: null },
  events: [],
});

/** Reasons the program cannot start with this setup; empty when it can. */
export const validateSetup = (
  setup: CoordinationSetup,
  settings: RunSettings,
  surfaces: Surface[],
  camera: CameraConfig,
): string[] => {
  const problems: string[] = [];
  const wall = surfaces.find((surface) => surface.id === setup.wallSurfaceId);
  if (!wall) {
    problems.push("Choose the surface that covers the measured wall area.");
  } else if ((wall.outputId || "out1") !== camera.outputId) {
    problems.push("The wall area must be on the projector the camera watches.");
  }
  if (!camera.corners) problems.push("Calibrate the camera first.");
  const radiusCm = SIZES_CM[settings.difficulty] / 2;
  const used = limbsUsed(settings.limbs);
  if (used.includes("hand") && !heightRange("hand", setup, radiusCm)) {
    problems.push(
      `The wall area does not reach hand height (${HAND_BAND_CM.min}-${HAND_BAND_CM.max} cm).`,
    );
  }
  if (used.includes("foot") && !heightRange("foot", setup, radiusCm)) {
    problems.push("The wall area does not reach the floor for foot fields.");
  }
  if (!sideRange(setup, radiusCm, settings)) {
    problems.push(
      "The wall area is too narrow for fields this far out to the side. Bring them closer in Settings.",
    );
  }
  return problems;
};

/** The middle mark for this state: the person figure until the PO starts the run. */
export const centerFor = (state: RunState | null, setup: CoordinationSetup): CenterMark => {
  if (!state || state.phase === "positioning") {
    return { kind: "person", widthCm: setup.personWidthCm, heightCm: setup.personHeightCm };
  }
  if (state.phase === "finished") return null;
  return state.dualTask && state.digit !== null ? { kind: "digit", value: state.digit } : null;
};

/** What the projector should show for this state. */
export const toFrame = (
  state: RunState,
  setup: CoordinationSetup,
  wall: Surface,
): CoordinationFrame => {
  const { field } = state;
  return {
    outputId: wall.outputId || "out1",
    wallCorners: wall.corners,
    widthCm: setup.widthCm,
    heightCm: setup.heightCm,
    bottomAboveFloorCm: setup.bottomAboveFloorCm,
    center: centerFor(state, setup),
    field: field
      ? { xCm: field.xCm, yCm: field.yCm, radiusCm: field.radiusCm, limb: field.limb }
      : null,
  };
};

/** The result as the PO reads it, such as "Hands 5/5 · Feet 2/5 · Numbers shown 10". */
export const formatResult = (tally: Tally, state: RunState): string => {
  const used = limbsUsed(state.limbs);
  const parts: string[] = [];
  if (used.includes("hand")) parts.push(`Hands ${tally.handsHit}/${tally.handsShown}`);
  if (used.includes("foot")) parts.push(`Feet ${tally.feetHit}/${tally.feetShown}`);
  if (state.dualTask) parts.push(`Numbers shown ${tally.digitsShown}`);
  return parts.join(" · ");
};

/**
 * A surface over a projector's whole picture, to use as the wall area. Black, since the
 * program draws over it while it runs; its corners can be moved in Stage like any other.
 */
export const coordinationWallSurface = (
  id: string,
  outputId: string,
  region: OutputRegion,
): Surface => ({
  id,
  name: "Coordination wall",
  source: BLANK_SOURCE,
  corners: [
    { x: region.x, y: region.y },
    { x: region.x + region.w, y: region.y },
    { x: region.x + region.w, y: region.y + region.h },
    { x: region.x, y: region.y + region.h },
  ],
  opacity: 1,
  hueShift: 0,
  visible: true,
  fit: "stretch",
  flipH: false,
  flipV: false,
  rotate: 0,
  audioSource: "master",
  outputId,
  renderW: 1280,
  renderH: 720,
  lockAspect: false,
});
