import {
  createRun,
  directionsOf,
  validateWallAndCamera,
  nextDigit,
  type Direction,
  type Placement,
  type RunSettings,
  type RunState,
  type Step,
} from "./coordination";
import { validatePointing } from "./pointing";
import type { CameraConfig, CoordinationSetup, Surface } from "./types";

/*
 * The sound test: a short sound from the left, the middle or the right, and the customer
 * points to where it came from. The camera sees the arm go out to the left, out to the right
 * or up (see pointing.ts), and the program counts right and wrong per direction. The PO's
 * buttons are there if the camera misses it. One sound at a time; the next only comes after
 * the answer or the time limit.
 */

// ----- Defaults the clinic still has to confirm -----

/** How many sounds the PO can choose. */
export const SOUND_COUNT = { min: 3, max: 30, step: 1 };
/** Pause after the start and after each answer before the next sound, in ms. */
export const SOUND_PAUSE_MS = 1500;
/** The same direction comes at most this many times in a row, so it cannot be guessed. */
export const MAX_SAME_DIRECTION_IN_ROW = 2;
/** A sound the customer has not pointed to after this long counts as no answer, in ms. */
export const SOUND_ANSWER_MS = 5000;

const DIRECTION_ORDER: Direction[] = ["left", "middle", "right"];
const DIRECTION_LABEL: Record<Direction, string> = {
  left: "Left",
  middle: "Middle",
  right: "Right",
};

/** The direction of the next sound, never more than MAX_SAME_DIRECTION_IN_ROW alike in a row. */
export const nextDirection = (
  directions: Direction[],
  recent: Direction[],
  rng: () => number,
): Direction => {
  const last = recent.slice(-MAX_SAME_DIRECTION_IN_ROW);
  const repeated =
    last.length === MAX_SAME_DIRECTION_IN_ROW && last.every((d) => d === last[0]) ? last[0] : null;
  const choices = directions.filter((d) => d !== repeated);
  const from = choices.length ? choices : directions;
  return from[Math.min(from.length - 1, Math.floor(rng() * from.length))] ?? "left";
};

/** A new sound test, showing the person figure until the PO starts it. */
export const createSound = (
  settings: RunSettings,
  placement: Placement,
  now: number,
  rng: () => number,
): Step => {
  const base = createRun(settings, now, rng, placement).state;
  const count = Math.round(
    Math.max(SOUND_COUNT.min, Math.min(SOUND_COUNT.max, settings.sound.count || SOUND_COUNT.min)),
  );
  return {
    state: {
      ...base,
      program: "sound",
      durationMs: Infinity,
      endsAt: Infinity,
      pauseMs: SOUND_PAUSE_MS,
      nextFieldAt: now + SOUND_PAUSE_MS,
      targetCount: count,
    },
    events: [],
  };
};

/** Moves a sound test on: plays the next sound after the pause, or ends after the last answer. */
export const tickSound = (
  state: RunState,
  _setup: CoordinationSetup,
  now: number,
  rng: () => number,
): Step => {
  if (state.phase !== "running") return { state, events: [] };
  const { cue } = state;
  // no pointing in time: counted as not right, and the test goes on by itself
  if (cue && now >= cue.playedAt + SOUND_ANSWER_MS) {
    const before = state.tally.answers[cue.direction];
    return {
      state: {
        ...state,
        cue: null,
        nextFieldAt: now + state.pauseMs,
        tally: {
          ...state.tally,
          noAnswer: state.tally.noAnswer + 1,
          answers: {
            ...state.tally.answers,
            [cue.direction]: { ...before, played: before.played + 1 },
          },
        },
      },
      events: [],
    };
  }
  if (cue || now < state.nextFieldAt) return { state, events: [] };
  if (state.fieldCount >= state.targetCount) {
    return { state: { ...state, phase: "finished" }, events: ["end"] };
  }
  const fieldCount = state.fieldCount + 1;
  const direction = nextDirection(state.directions, state.recentDirections, rng);
  // the first sound keeps the number shown at the start, so numbers shown = sounds played
  const newDigit = state.dualTask && fieldCount > 1;
  return {
    state: {
      ...state,
      fieldCount,
      cue: { id: fieldCount, direction, playedAt: now },
      recentDirections: [...state.recentDirections, direction].slice(-MAX_SAME_DIRECTION_IN_ROW),
      digit: newDigit ? nextDigit(state.digit, rng) : state.digit,
      tally: newDigit ? { ...state.tally, digitsShown: state.tally.digitsShown + 1 } : state.tally,
    },
    events: ["cue"],
  };
};

/**
 * Where the customer pointed, seen by the camera or pressed by the PO. Only the first answer
 * to a sound counts; the next sound follows after the pause. The "answered" cue tells the
 * customer the arm was seen and can come down. It is the same for right and wrong, and comes
 * from both speakers alike, so it gives nothing away.
 */
export const answerCue = (state: RunState, direction: Direction, now: number): Step => {
  const { cue } = state;
  if (state.phase !== "running" || !cue) return { state, events: [] };
  const before = state.tally.answers[cue.direction];
  return {
    state: {
      ...state,
      cue: null,
      nextFieldAt: now + state.pauseMs,
      tally: {
        ...state.tally,
        answers: {
          ...state.tally.answers,
          [cue.direction]: {
            played: before.played + 1,
            right: before.right + (direction === cue.direction ? 1 : 0),
          },
        },
      },
    },
    events: ["answered"],
  };
};

/** Reasons the sound test cannot start: the camera must see the arm in every chosen direction. */
export const validateSound = (
  setup: CoordinationSetup,
  settings: RunSettings,
  surfaces: Surface[],
  camera: CameraConfig,
): string[] => [
  ...validateWallAndCamera(setup, surfaces, camera),
  ...validatePointing(setup, directionsOf(settings.sound.directions), settings.sound),
];

/** The result, such as "Correct 8/10 (Left 4/5 · Right 4/5) · Numbers shown 10". */
export const formatSoundResult = (state: RunState): string => {
  const used = DIRECTION_ORDER.filter((d) => state.directions.includes(d));
  const { answers } = state.tally;
  const right = used.reduce((sum, d) => sum + answers[d].right, 0);
  const played = used.reduce((sum, d) => sum + answers[d].played, 0);
  const each = used.map((d) => `${DIRECTION_LABEL[d]} ${answers[d].right}/${answers[d].played}`);
  const parts = [`Correct ${right}/${played} (${each.join(" · ")})`];
  if (state.tally.noAnswer) parts.push(`No answer ${state.tally.noAnswer}`);
  if (state.dualTask) parts.push(`Numbers shown ${state.tally.digitsShown}`);
  return parts.join(" · ");
};

/** Where the run is, such as "Sound 4 of 10". */
export const soundProgress = (state: RunState): string =>
  `Sound ${Math.max(1, state.fieldCount)} of ${state.targetCount}`;
