import {
  SIZES_CM,
  createRun,
  formatClock,
  formatResult,
  limbsUsed,
  reachExamples,
  sideZones,
  tick,
  validateSetup,
  type Band,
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
  /** the run needs the camera: without it nothing can be hit */
  needsCamera: boolean;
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
  needsCamera: true,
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
  needsCamera: true,
  create: createSquat,
  tick: tickSquat,
  validate: (setup, settings, surfaces, camera) => validateSquat(setup, settings, surfaces, camera),
  examples: (setup, settings) => squatExamples(setup, settings),
  bands: () => [],
  zones: () => undefined,
  progress: (state) => squatProgress(state),
  result: formatSquatResult,
};

const sound: ProgramRules = {
  label: "Sound direction",
  hint: "A sound from one side; the customer points to where it came from",
  needsCamera: false,
  create: createSound,
  tick: tickSound,
  validate: (setup, _settings, surfaces) => validateSound(setup, surfaces),
  examples: () => [],
  bands: () => [],
  zones: () => undefined,
  progress: (state) => soundProgress(state),
  result: formatSoundResult,
};

export const PROGRAMS: Record<Program, ProgramRules> = { reach, squat, sound };

/** The programs in the order the PO sees them. */
export const PROGRAM_ORDER: Program[] = ["reach", "squat", "sound"];
