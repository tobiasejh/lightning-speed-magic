import {
  BLANK_SOURCE,
  PERSON_SIZE_CM,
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

/** Customer heights the PO can type in, in cm. */
export const CUSTOMER_HEIGHT_CM = { min: 90, max: 220, step: 1 };

/** The ends of the sliders the PO moves the hand and foot heights with, in cm above the floor. */
export const HAND_LIMITS_CM = { min: 50, max: 230, step: 5 };
export const FOOT_LIMITS_CM = { min: 5, max: 100, step: 5 };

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

/** The programs: reach is the coordination program out to the sides. */
export type Program = "reach" | "squat" | "sound";
export type Limbs = "hands" | "feet" | "both";
export type Limb = "hand" | "foot";
export type Side = "left" | "right";
/** Where a sound in the sound test comes from. */
export type Direction = "left" | "middle" | "right";
/** The directions the sound test uses: left and right, or all three. */
export type DirectionSet = "two" | "three";
export type Difficulty = "easy" | "normal" | "hard";
/** positioning: the person figure is up until the PO starts the run */
export type RunPhase = "positioning" | "running" | "finished";
/** cue: play the sound test's sound from `state.cue.direction` */
/** "answered": the sound test saw an answer, right or wrong alike */
export type RunEvent = "start" | "hit" | "miss" | "end" | "cue" | "answered";

export type Range = { min: number; max: number };

/** A height band for the drawings: where fields of this limb may come, in cm above the floor. */
export type Band = { limb: Limb; min: number; max: number };

export type Answers = { right: number; played: number };

/**
 * This customer, for this visit only: never saved. null means the standard: the height of the
 * show's standard person, the hand heights from the height and the default foot heights.
 */
export type CustomerProfile = {
  heightCm: number | null;
  handCm: Range | null;
  footCm: Range | null;
  /** squat fields up high: the middle of the field above the floor, in cm */
  shoulderCm: number | null;
};

/** The customer profile worked out: the person figure's size and where fields may come. */
export type Placement = {
  heightCm: number;
  widthCm: number;
  handCm: Range;
  footCm: Range;
  shoulderCm: number;
};

/** Where a squat field is: down by the feet, or up at shoulder height. */
export type SquatLevel = "feet" | "shoulders";
/** Squat fields only by the feet, or by the feet and at shoulder height in a mix. */
export type SquatLevels = "feet" | "both";

export type SquatSettings = {
  /** how many squats */
  reps: number;
  /** middle of the field above the floor, in cm */
  heightCm: number;
  /** middle of the field from the middle of the wall, sideways, in cm; 0 is between the feet */
  sideCm: number;
  /** time to stand up again before the next field, in ms */
  restMs: number;
  levels: SquatLevels;
};

export type SoundSettings = {
  /** how many sounds */
  count: number;
  directions: DirectionSet;
  /** space between the person figure and the pointing areas, in cm (SOUND_GAP_CM) */
  gapCm: number;
  /** the customer sits on a chair: the pointing areas follow a seated body */
  sitting: boolean;
};

export type RunSettings = {
  program: Program;
  customer: CustomerProfile;
  squat: SquatSettings;
  sound: SoundSettings;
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
  /** squat fields only: by the feet or at shoulder height */
  level?: SquatLevel;
};

export type Tally = {
  handsHit: number;
  handsShown: number;
  feetHit: number;
  feetShown: number;
  digitsShown: number;
  /** the sound test: answers per direction the sound came from */
  answers: Record<Direction, Answers>;
  /** sound test: sounds the customer did not point to in time */
  noAnswer: number;
  /** squat: fields reached per level */
  levels: Record<SquatLevel, { hit: number; shown: number }>;
};

/** A sound in the sound test, waiting for the customer to point. */
export type Cue = { id: number; direction: Direction; playedAt: number };

export type RunState = {
  program: Program;
  phase: RunPhase;
  /** heights the middle of hand and foot fields may have, from the customer profile */
  handCm: Range;
  footCm: Range;
  /** squats or sounds in the run; 0 when the run lasts a time instead */
  targetCount: number;
  squatHeightCm: number;
  squatSideCm: number;
  squatLevels: SquatLevels;
  shoulderCm: number;
  /** the latest squat levels, newest last */
  recentLevels: SquatLevel[];
  /** the sound waiting for an answer */
  cue: Cue | null;
  /** the directions sounds may come from */
  directions: Direction[];
  /** the latest directions, newest last */
  recentDirections: Direction[];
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

// ----- The customer -----

export const emptyCustomer = (): CustomerProfile => ({
  heightCm: null,
  handCm: null,
  footCm: null,
  shoulderCm: null,
});

/** The hand heights for a customer of this height: HAND_BAND_CM scaled, to the nearest 5 cm. */
export const handBandFor = (heightCm: number): Range => {
  const scale = heightCm / PERSON_HEIGHT_CM;
  const to5 = (cm: number) => Math.round((cm * scale) / 5) * 5;
  return { min: to5(HAND_BAND_CM.min), max: to5(HAND_BAND_CM.max) };
};

/** Shoulder height for a customer of this height: 82 % of it, to the nearest 5 cm. */
export const shoulderFor = (heightCm: number): number => Math.round((heightCm * 0.82) / 5) * 5;

/** A person of PERSON_HEIGHT_CM with the default heights: what the program used before profiles. */
export const DEFAULT_PLACEMENT: Placement = {
  heightCm: PERSON_HEIGHT_CM,
  widthCm: PERSON_WIDTH_CM,
  handCm: HAND_BAND_CM,
  footCm: FOOT_BAND_CM,
  shoulderCm: shoulderFor(PERSON_HEIGHT_CM),
};

/**
 * Works the customer profile out against the show's standard person. The figure keeps the
 * standard person's build: its width grows with the height.
 */
export const resolvePlacement = (
  customer: CustomerProfile,
  setup: CoordinationSetup,
): Placement => {
  const heightCm = customer.heightCm ?? setup.personHeightCm;
  const width = Math.round((setup.personWidthCm * heightCm) / (setup.personHeightCm || 1));
  return {
    heightCm,
    widthCm: Math.max(PERSON_SIZE_CM.width.min, Math.min(PERSON_SIZE_CM.width.max, width)),
    handCm: customer.handCm ?? handBandFor(heightCm),
    footCm: customer.footCm ?? FOOT_BAND_CM,
    shoulderCm: customer.shoulderCm ?? shoulderFor(heightCm),
  };
};

/** The setup with the person figure at this customer's size; the saved setup stays as it is. */
export const withPlacement = (setup: CoordinationSetup, placement: Placement): CoordinationSetup =>
  setup.personWidthCm === placement.widthCm && setup.personHeightCm === placement.heightCm
    ? setup
    : { ...setup, personWidthCm: placement.widthCm, personHeightCm: placement.heightCm };

/** The directions the sound test uses. */
export const directionsOf = (set: DirectionSet): Direction[] =>
  set === "three" ? ["left", "middle", "right"] : ["left", "right"];

/** A time as m:ss, never below 0:00. */
export const formatClock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Heights (cm above the floor) the middle of a field of this limb may have, or null. */
export const heightRange = (
  limb: Limb,
  setup: CoordinationSetup,
  radiusCm: number,
  placement: { handCm: Range; footCm: Range } = DEFAULT_PLACEMENT,
): Range | null => {
  const band = limb === "hand" ? placement.handCm : placement.footCm;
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

export const limbsUsed = (limbs: Limbs): Limb[] =>
  limbs === "hands" ? ["hand"] : limbs === "feet" ? ["foot"] : ["hand", "foot"];

const emptyTally = (): Tally => ({
  handsHit: 0,
  handsShown: 0,
  feetHit: 0,
  feetShown: 0,
  digitsShown: 0,
  answers: {
    left: { right: 0, played: 0 },
    middle: { right: 0, played: 0 },
    right: { right: 0, played: 0 },
  },
  noAnswer: 0,
  levels: { feet: { hit: 0, shown: 0 }, shoulders: { hit: 0, shown: 0 } },
});

/** Counts the current field as shown, and as hit when `hit`. */
export const settle = (tally: Tally, limb: Limb, hit: boolean): Tally =>
  limb === "hand"
    ? { ...tally, handsShown: tally.handsShown + 1, handsHit: tally.handsHit + (hit ? 1 : 0) }
    : { ...tally, feetShown: tally.feetShown + 1, feetHit: tally.feetHit + (hit ? 1 : 0) };

/** Counts a field as `settle` does, and per squat level when it has one. */
export const settleField = (tally: Tally, field: Field, hit: boolean): Tally => {
  const counted = settle(tally, field.limb, hit);
  if (!field.level) return counted;
  const before = tally.levels[field.level];
  return {
    ...counted,
    levels: {
      ...tally.levels,
      [field.level]: { hit: before.hit + (hit ? 1 : 0), shown: before.shown + 1 },
    },
  };
};

// ----- Rules -----

export const defaultSettings = (): RunSettings => ({
  program: "reach",
  customer: emptyCustomer(),
  // squat and sound defaults live here so the rules modules can import this one, not each other
  squat: { reps: 10, heightCm: 20, sideCm: 30, restMs: 3000, levels: "feet" },
  sound: { count: 10, directions: "two", gapCm: 5, sitting: true },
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
  const heights = heightRange(limb, setup, radiusCm, state) ?? {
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
export const createRun = (
  settings: RunSettings,
  now: number,
  rng: () => number,
  placement: Placement = DEFAULT_PLACEMENT,
): Step => {
  const visibleMs = clampFieldMs(settings.fieldMs);
  const pauseMs = pauseFor(visibleMs);
  const digit = settings.dualTask ? nextDigit(null, rng) : null;
  const durationMs = clampDurationS(settings.durationS) * 1000;
  return {
    state: {
      program: settings.program,
      phase: "positioning",
      handCm: placement.handCm,
      footCm: placement.footCm,
      targetCount: 0,
      squatHeightCm: settings.squat.heightCm,
      squatSideCm: settings.squat.sideCm,
      squatLevels: settings.squat.levels,
      shoulderCm: placement.shoulderCm,
      recentLevels: [],
      cue: null,
      directions: directionsOf(settings.sound.directions),
      recentDirections: [],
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
        tally: settleField(state.tally, field, false),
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
      tally: settleField(state.tally, field, true),
    },
    events: ["hit"],
  };
};

/** The PO stops early. A field still up is not counted, and no end sound plays. */
export const stopRun = (state: RunState): Step => ({
  state: { ...state, phase: "finished", field: null },
  events: [],
});

/**
 * The PO gives up on the current field: the customer could not reach it. It counts as shown
 * and not hit, and the next one follows after the pause.
 */
export const skipField = (state: RunState, now: number): Step => {
  const { field } = state;
  if (state.phase !== "running" || !field) return { state, events: [] };
  return {
    state: {
      ...state,
      field: null,
      nextFieldAt: now + state.pauseMs,
      tally: settleField(state.tally, field, false),
    },
    events: ["miss"],
  };
};

/** The wall area is chosen, lies where the camera looks, and the camera is calibrated. */
export const validateWallAndCamera = (
  setup: CoordinationSetup,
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
  return problems;
};

/** Reasons the program cannot start with this setup; empty when it can. */
export const validateSetup = (
  setup: CoordinationSetup,
  settings: RunSettings,
  surfaces: Surface[],
  camera: CameraConfig,
  placement: Placement = DEFAULT_PLACEMENT,
): string[] => {
  const problems = validateWallAndCamera(setup, surfaces, camera);
  const radiusCm = SIZES_CM[settings.difficulty] / 2;
  const used = limbsUsed(settings.limbs);
  if (used.includes("hand") && !heightRange("hand", setup, radiusCm, placement)) {
    problems.push(
      `The wall area does not reach hand height (${placement.handCm.min}-${placement.handCm.max} cm).`,
    );
  }
  if (used.includes("foot") && !heightRange("foot", setup, radiusCm, placement)) {
    problems.push("The wall area does not reach the floor for foot fields.");
  }
  if (!sideRange(setup, radiusCm, settings)) {
    problems.push(
      "The wall area is too narrow for fields this far out to the side. Bring them closer in Settings.",
    );
  }
  return problems;
};

/**
 * One example field per limb in the chosen size, for the drawings and the camera check:
 * hands to the left, feet to the right, at the smallest distance from the middle.
 */
export const reachExamples = (
  setup: CoordinationSetup,
  settings: RunSettings,
  placement: Placement = DEFAULT_PLACEMENT,
): FrameField[] => {
  const radiusCm = SIZES_CM[settings.difficulty] / 2;
  const sideways = sideRange(setup, radiusCm, settings);
  if (!sideways) return [];
  return limbsUsed(settings.limbs).flatMap((limb) => {
    const heights = heightRange(limb, setup, radiusCm, placement);
    if (!heights) return [];
    const offset = limb === "hand" ? -sideways.min : sideways.min;
    return [
      { xCm: setup.widthCm / 2 + offset, yCm: (heights.min + heights.max) / 2, radiusCm, limb },
    ];
  });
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
export const formatResult = (
  tally: Pick<Tally, "handsHit" | "handsShown" | "feetHit" | "feetShown" | "digitsShown">,
  state: RunState,
): string => {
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
