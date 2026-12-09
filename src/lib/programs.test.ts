import { describe, expect, it } from "vitest";

import {
  DEFAULT_PLACEMENT,
  confirmPosition,
  createRun,
  defaultSettings,
  stopRun,
  type Program,
} from "./coordination";
import { PROGRAMS, PROGRAM_ORDER } from "./programs";

const rng = () => 0.3;

describe("PROGRAMS", () => {
  it("has rules for every program in the order the PO sees them", () => {
    expect(PROGRAM_ORDER).toEqual(["reach", "squat", "sound"]);
    expect(PROGRAM_ORDER.map((p) => PROGRAMS[p].label)).toEqual([
      "Coordination",
      "Squat",
      "Sound direction",
    ]);
    expect(PROGRAM_ORDER.map((p) => PROGRAMS[p].needsCamera)).toEqual([true, true, false]);
  });

  it.each(PROGRAM_ORDER)("runs %s from the figure to a result", (program: Program) => {
    const settings = { ...defaultSettings(), program };
    const rules = PROGRAMS[program];
    const created = rules.create(settings, DEFAULT_PLACEMENT, 0, rng);
    expect(created.state).toMatchObject({ program, phase: "positioning" });
    const started = confirmPosition(created.state, 100);
    expect(started.events).toEqual(["start"]);
    const stopped = stopRun(started.state);
    expect(stopped.state.phase).toBe("finished");
    expect(rules.result(stopped.state)).toMatch(/\d+\/\d+/);
    expect(rules.progress(started.state, 100)).not.toBe("");
  });

  it("leaves the reach program as it was", () => {
    const settings = defaultSettings();
    expect(PROGRAMS.reach.create(settings, DEFAULT_PLACEMENT, 0, rng)).toEqual(
      createRun(settings, 0, rng),
    );
    const started = confirmPosition(createRun(settings, 0, rng).state, 0).state;
    expect(PROGRAMS.reach.progress(started, 30_000)).toBe("1:30 left");
  });

  it("draws the bands of the chosen limbs for the reach program only", () => {
    const settings = { ...defaultSettings(), limbs: "hands" as const };
    expect(PROGRAMS.reach.bands(settings, DEFAULT_PLACEMENT)).toEqual([
      { limb: "hand", min: 120, max: 170 },
    ]);
    expect(PROGRAMS.squat.bands(settings, DEFAULT_PLACEMENT)).toEqual([]);
    expect(PROGRAMS.sound.bands(settings, DEFAULT_PLACEMENT)).toEqual([]);
  });
});
