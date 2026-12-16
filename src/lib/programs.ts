import {
  SIZES_CM,
  createRun,
  directionsOf,
  formatClock,
  formatResult,
  limbsUsed,
  reachExamples,
  sideZones,
  tick,
  validateSetup,
  type Band,
  type Direction,
  type FrameField,
  type Placement,
  type Program,
  type RunSettings,
  type RunState,
  type SideZone,
  type Step,
} from "./coordination";
import {
  createSound,
  formatSoundResult,
  soundProgress,
  tickSound,
  validateSound,
} from "./sound-test";
import {
  createSquat,
  formatSquatResult,
  squatExamples,
  squatProgress,
  tickSquat,
  validateSquat,
} from "./squat";
import { pointAreas, type Area } from "./pointing";
import type { CameraConfig, CoordinationSetup, Surface } from "./types";

/**
 * What differs from program to program, behind one stable interface. The hook and the PO's
 * screen ask `PROGRAMS[program]` instead of testing which program it is, so a new program is
 * one more entry here (GRASP Polymorphism and Protected Variations, Larman ch. 25).
 * Everything else is shared: the phases, the person figure, hits, stopping and the wall.
 */
export type ProgramRules = {
  label: string;
  /** one line for the PO about what the program tests */
  hint: string;
  /** one line for the PO on the Run tab about what to do during the run */
  runHint: string;
  /** the run needs the camera: without it nothing can be hit */
  needsCamera: boolean;
  /** the customer answers by pointing, which the camera sees in the pointing areas */
  pointing: boolean;
  /** the pointing areas to draw; empty when the program has none */
  areas: (setup: CoordinationSetup, settings: RunSettings) => Partial<Record<Direction, Area>>;
  /** a new run with the person figure up */
  create: (settings: RunSettings, placement: Placement, now: number, rng: () => number) => Step;
  /** moves the run on to `now` */
  tick: (state: RunState, setup: CoordinationSetup, now: number, rng: () => number) => Step;
  /** reasons the program cannot start; empty when it can */
  validate: (
    setup: CoordinationSetup,
    settings: RunSettings,
    surfaces: Surface[],
    camera: CameraConfig,
    placement: Placement,
  ) => string[];
  /** example fields for the drawings and the camera check */
  examples: (setup: CoordinationSetup, settings: RunSettings, placement: Placement) => FrameField[];
  /** height bands to draw: where fields may come */
  bands: (settings: RunSettings, placement: Placement) => Band[];
  /** sideways stretches to draw the bands in; the whole width when undefined */
  zones: (setup: CoordinationSetup, settings: RunSettings) => SideZone[] | undefined;
  /** where the run is, such as "1:23 left" or "Squat 3 of 10" */
  progress: (state: RunState, now: number) => string;
  /** the result as the PO notes it */
  result: (state: RunState) => string;
};

const reach: ProgramRules = {
  label: "Coordination",
  hint: "Fields out to the sides for hands and feet while the customer looks ahead",
  runHint: "Watch that the customer keeps looking straight ahead.",
  needsCamera: true,
  pointing: false,
  areas: () => ({}),
  create: (settings, placement, now, rng) => createRun(settings, now, rng, placement),
  tick,
  validate: (setup, settings, surfaces, camera, placement) =>
    validateSetup(setup, settings, surfaces, camera, placement),
  examples: reachExamples,
  bands: (settings, placement) =>
    limbsUsed(settings.limbs).map((limb) => ({
      limb,
      ...(limb === "hand" ? placement.handCm : placement.footCm),
    })),
  zones: (setup, settings) => sideZones(setup, SIZES_CM[settings.difficulty] / 2, settings),
  progress: (state, now) => `${formatClock(state.endsAt - now)} left`,
  result: (state) => formatResult(state.tally, state),
};

const squat: ProgramRules = {
  label: "Squat",
  hint: "A field down by the feet to reach with the hands. Movement, not reaction time",
  runHint:
    "No time limit: the field stays until it is reached. Skip it if the customer cannot reach it.",
  needsCamera: true,
  pointing: false,
  areas: () => ({}),
  create: createSquat,
  tick: tickSquat,
  validate: validateSquat,
  examples: squatExamples,
  bands: () => [],
  zones: () => undefined,
  progress: (state) => squatProgress(state),
  result: formatSquatResult,
};

const sound: ProgramRules = {
  label: "Sound direction",
  hint: "A sound from one side; the customer points to it and the camera sees the arm",
  runHint:
    "No need to touch the computer: the camera sees the arm. Nothing is said about right or wrong.",
  needsCamera: true,
  pointing: true,
  areas: (setup, settings) =>
    pointAreas(setup, directionsOf(settings.sound.directions), settings.sound),
  create: createSound,
  tick: tickSound,
  validate: (setup, settings, surfaces, camera) => validateSound(setup, settings, surfaces, camera),
  examples: () => [],
  bands: () => [],
  zones: () => undefined,
  progress: (state) => soundProgress(state),
  result: formatSoundResult,
};

export const PROGRAMS: Record<Program, ProgramRules> = { reach, squat, sound };

/** The programs in the order the PO sees them. */
export const PROGRAM_ORDER: Program[] = ["reach", "squat", "sound"];
