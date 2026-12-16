import { describe, expect, it } from "vitest";

import {
  ARM_MAX_MS,
  ARM_MIN_MS,
  ARM_QUIET_MS,
  buildPersonMask,
  HIT_MARGIN_CM,
  PERSON_GAP_MS,
  PERSON_HOLD_MS,
  readFieldFrame,
  readPersonFrame,
  watchField,
  watchPerson,
  buildFieldMask,
  canvasToCamera,
  wallCmToCamera,
  canvasToWallCm,
  countInMask,
  maskSize,
  wallCmToCanvas,
} from "./coordination-camera";
import { GRID_H, GRID_W, cameraToCanvas } from "./motion";
import {
  defaultBlend,
  upgradeCamera,
  type CameraConfig,
  type CoordinationSetup,
  type OutputScreen,
} from "./types";
import type { Pt } from "./warp";

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

const outputs: OutputScreen[] = [
  { id: "out1", name: "Wall", region: { x: 0, y: 0, w: 1, h: 1 }, blend: defaultBlend() },
];

// the camera looks straight at the projector, whose picture fills its image
const camera: CameraConfig = { ...upgradeCamera(undefined), corners: rect(0, 0, 1, 1) };

// 320 x 240 cm over the whole canvas: every grid cell is 5 x 5 cm on the wall
const setup: CoordinationSetup = {
  wallSurfaceId: "wall",
  widthCm: 320,
  heightCm: 240,
  bottomAboveFloorCm: 0,
  personWidthCm: 60,
  personHeightCm: 180,
};
const wallCorners = rect(0, 0, 1, 1);

/** The wall spot (cm) at the middle of grid cell (x, y) in this setup. */
const cellCm = (x: number, y: number) => ({
  xCm: (x + 0.5) * (320 / GRID_W),
  yCm: 240 - (y + 0.5) * (240 / GRID_H),
});

describe("wall area and canvas", () => {
  it("turn cm into a canvas spot and back", () => {
    const skewed = [
      { x: 0.1, y: 0.05 },
      { x: 0.9, y: 0.1 },
      { x: 0.85, y: 0.95 },
      { x: 0.15, y: 0.9 },
    ];
    const toCanvas = wallCmToCanvas(setup, skewed);
    const toWall = canvasToWallCm(setup, skewed)!;
    // inside the area: a spot exactly on the edge may land a rounding error outside it
    for (const [xCm, yCm] of [
      [1, 1],
      [160, 120],
      [300, 30],
      [40, 200],
    ] as const) {
      const back = toWall(toCanvas(xCm, yCm))!;
      expect(back.xCm).toBeCloseTo(xCm, 6);
      expect(back.yCm).toBeCloseTo(yCm, 6);
    }
  });

  it("measure height from the floor, below the bottom edge of the wall area", () => {
    const raised = { ...setup, bottomAboveFloorCm: 50 };
    const bottomLeft = wallCmToCanvas(raised, wallCorners)(0, 50);
    expect(bottomLeft.x).toBeCloseTo(0, 9);
    expect(bottomLeft.y).toBeCloseTo(1, 9);
  });

  it("know nothing outside the wall area", () => {
    const toWall = canvasToWallCm(setup, rect(0.25, 0.25, 0.75, 0.75))!;
    expect(toWall({ x: 0.1, y: 0.5 })).toBeNull();
    expect(toWall({ x: 0.5, y: 0.5 })).not.toBeNull();
  });
});

describe("buildFieldMask", () => {
  it("marks the cells around the field and nothing far from it", () => {
    const field = { xCm: 160, yCm: 120, radiusCm: 9 };
    const mask = buildFieldMask(camera, outputs, setup, wallCorners, field)!;
    expect(mask).toHaveLength(GRID_W * GRID_H);
    const reach = field.radiusCm + HIT_MARGIN_CM;
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const spot = cellCm(x, y);
        const inside = Math.hypot(spot.xCm - field.xCm, spot.yCm - field.yCm) <= reach;
        expect(mask[y * GRID_W + x], `cell ${x},${y}`).toBe(inside ? 1 : 0);
      }
    }
    // a circle of 12 cm across 5 cm cells covers about 4 x 4 of them
    expect(maskSize(mask)).toBeGreaterThanOrEqual(12);
    expect(maskSize(mask)).toBeLessThanOrEqual(24);
  });

  it("is empty for a field outside the wall area", () => {
    const mask = buildFieldMask(camera, outputs, setup, rect(0.5, 0.5, 1, 1), {
      xCm: 400,
      yCm: 120,
      radiusCm: 9,
    })!;
    expect(maskSize(mask)).toBe(0);
  });

  it("needs a calibration", () => {
    expect(
      buildFieldMask({ ...camera, corners: null }, outputs, setup, wallCorners, {
        xCm: 160,
        yCm: 120,
        radiusCm: 9,
      }),
    ).toBeNull();
  });
});

describe("countInMask", () => {
  it("counts only moving cells inside the field", () => {
    const mask = new Uint8Array([0, 1, 1, 0, 1]);
    const cells = new Uint8Array([1, 1, 0, 1, 1]);
    expect(countInMask(cells, mask)).toBe(2);
    expect(countInMask(new Uint8Array(5), mask)).toBe(0);
  });
});

describe("canvasToCamera", () => {
  it("is the reverse of cameraToCanvas, also for a skewed camera on the second projector", () => {
    const twoProjectors: OutputScreen[] = [
      { id: "out1", name: "Left", region: { x: 0, y: 0, w: 0.5, h: 1 }, blend: defaultBlend() },
      { id: "out2", name: "Right", region: { x: 0.5, y: 0, w: 0.5, h: 1 }, blend: defaultBlend() },
    ];
    const skewed: CameraConfig = {
      ...camera,
      outputId: "out2",
      corners: [
        { x: 0.2, y: 0.15 },
        { x: 0.85, y: 0.2 },
        { x: 0.8, y: 0.9 },
        { x: 0.15, y: 0.8 },
      ],
    };
    const toCamera = canvasToCamera(skewed, twoProjectors)!;
    const toCanvas = cameraToCanvas(skewed, twoProjectors)!;
    for (const p of [
      { x: 0.6, y: 0.3 },
      { x: 0.75, y: 0.5 },
      { x: 0.95, y: 0.9 },
    ]) {
      const back = toCanvas(toCamera(p))!;
      expect(back.x).toBeCloseTo(p.x, 6);
      expect(back.y).toBeCloseTo(p.y, 6);
    }
  });

  it("puts the wall area where the camera sees it", () => {
    const toCamera = wallCmToCamera(camera, outputs, setup, wallCorners)!;
    const middle = toCamera(160, 120);
    expect(middle.x).toBeCloseTo(0.5, 6);
    expect(middle.y).toBeCloseTo(0.5, 6);
    expect(canvasToCamera({ ...camera, corners: null }, outputs)).toBeNull();
  });
});

describe("readFieldFrame", () => {
  const mask = Uint8Array.from([1, 1, 1, 0]);
  const still = new Uint8Array(4);
  const moving = Uint8Array.from([1, 1, 0, 0]);

  it("takes the field's own light as background until it is still", () => {
    let watch = watchField(1, mask, 0);
    // the projected circle shows up late in the camera picture
    let read = readFieldFrame(watch, moving, ARM_MIN_MS + 50);
    expect(read).toMatchObject({ hit: false, rebase: true });
    watch = read.watch;
    read = readFieldFrame(watch, still, ARM_MIN_MS + 50 + ARM_QUIET_MS - 1);
    expect(read.watch.armed).toBe(false);
    read = readFieldFrame(read.watch, still, ARM_MIN_MS + 50 + ARM_QUIET_MS);
    expect(read).toMatchObject({ hit: false, rebase: true });
    expect(read.watch.armed).toBe(true);
    expect(readFieldFrame(read.watch, moving, ARM_MIN_MS + 400).hit).toBe(true);
  });

  it("never arms before ARM_MIN_MS, even when still", () => {
    const read = readFieldFrame(watchField(1, mask, 0), still, ARM_MIN_MS - 1);
    expect(read.watch.armed).toBe(false);
  });

  it("arms by ARM_MAX_MS whatever it sees", () => {
    const read = readFieldFrame(watchField(1, mask, 0), moving, ARM_MAX_MS);
    expect(read.watch.armed).toBe(true);
    expect(read.hit).toBe(false);
  });
});

describe("readPersonFrame", () => {
  // eight cells of figure; a quarter of them is two
  const mask = Uint8Array.from([1, 1, 1, 1, 1, 1, 1, 1]);
  const still = new Uint8Array(8);
  const someone = Uint8Array.from([1, 1, 1, 0, 0, 0, 0, 0]);
  const armed = () => {
    let watch = watchPerson(mask, 0);
    watch = readPersonFrame(watch, still, ARM_MIN_MS).watch;
    expect(watch.armed).toBe(true);
    return watch;
  };

  it("waits out the figure's own light", () => {
    const read = readPersonFrame(watchPerson(mask, 0), someone, 100);
    expect(read).toMatchObject({ inPlace: false, rebase: true });
  });

  it("is in place once someone has stood on the figure for a moment", () => {
    let watch = armed();
    const t0 = ARM_MIN_MS + 40;
    // a frame every 40 ms, with a short gap that is still the same person
    const gap = { from: t0 + 120, to: t0 + 120 + PERSON_GAP_MS - 80 };
    let inPlaceAt: number | null = null;
    for (let t = t0; t <= t0 + PERSON_HOLD_MS + 40 && inPlaceAt === null; t += 40) {
      const read = readPersonFrame(watch, t >= gap.from && t < gap.to ? still : someone, t);
      watch = read.watch;
      if (read.inPlace) inPlaceAt = t;
    }
    expect(inPlaceAt).toBeGreaterThanOrEqual(t0 + PERSON_HOLD_MS);
    expect(inPlaceAt).toBeLessThanOrEqual(t0 + PERSON_HOLD_MS + 40);
  });

  it("starts over when they step away", () => {
    const t0 = ARM_MIN_MS + 40;
    let read = readPersonFrame(armed(), someone, t0);
    read = readPersonFrame(read.watch, still, t0 + PERSON_GAP_MS + 50);
    read = readPersonFrame(read.watch, someone, t0 + PERSON_HOLD_MS);
    expect(read.inPlace).toBe(false);
  });

  it("ignores a little movement, such as a hand passing", () => {
    const hand = Uint8Array.from([1, 0, 0, 0, 0, 0, 0, 0]);
    let watch = armed();
    for (let t = ARM_MIN_MS; t < ARM_MIN_MS + 2000; t += 40) {
      const read = readPersonFrame(watch, hand, t);
      expect(read.inPlace).toBe(false);
      watch = read.watch;
    }
  });
});

describe("buildPersonMask", () => {
  it("covers the figure's box in the middle, at the size set up", () => {
    const mask = buildPersonMask(camera, outputs, setup, wallCorners)!;
    for (let i = 0; i < mask.length; i++) {
      const spot = cellCm(i % GRID_W, Math.floor(i / GRID_W));
      const inside = Math.abs(spot.xCm - 160) <= 30 && spot.yCm <= 180;
      expect(mask[i]).toBe(inside ? 1 : 0);
    }
    const narrow = buildPersonMask(camera, outputs, { ...setup, personWidthCm: 30 }, wallCorners)!;
    expect(maskSize(narrow)).toBeLessThan(maskSize(mask));
  });
});
