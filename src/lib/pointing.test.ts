import { describe, expect, it } from "vitest";

import { GRID_H, GRID_W } from "./motion";
import {
  BODY_GAP_CM,
  SEATED_HEAD_SHARE,
  SEAT_CM,
  POINT_GAP_MS,
  POINT_HOLD_MS,
  POINT_SETTLE_MS,
  buildPointMasks,
  inArea,
  pointAreas,
  readPointFrame,
  validatePointing,
  watchPointing,
  type Area,
} from "./pointing";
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

const all = ["left", "middle", "right"] as const;

/** A frame where these cells of the grid move. */
const moving = (mask: Uint8Array, share: number) => {
  const cells = new Uint8Array(GRID_W * GRID_H);
  const inMask = [...mask.keys()].filter((i) => mask[i]);
  inMask.slice(0, Math.ceil(inMask.length * share)).forEach((i) => (cells[i] = 1));
  return cells;
};

describe("pointAreas", () => {
  it("puts left and right beside the body and up above the head, mirrored", () => {
    const areas = pointAreas(setup, [...all]);
    const { left, right, middle } = areas as Record<(typeof all)[number], Area>;
    // the figure is 60 cm wide in the middle (130-190 cm); the arm reaches 81 cm
    expect(left).toEqual({ left: 49, right: 130 - BODY_GAP_CM, bottom: 90, top: 189 });
    expect(right).toEqual({ left: 190 + BODY_GAP_CM, right: 271, bottom: 90, top: 189 });
    // up: from just above the head as far as a raised arm reaches, 0.3 of the height
    expect(middle).toEqual({ left: 120, right: 200, bottom: 185, top: 234 });
  });

  it("moves the areas away from the body with the distance, keeping their size", () => {
    const near = pointAreas(setup, [...all]) as Record<(typeof all)[number], Area>;
    const far = pointAreas(setup, [...all], { gapCm: BODY_GAP_CM + 20, sitting: false }) as Record<
      (typeof all)[number],
      Area
    >;
    expect(far.left).toEqual({
      ...near.left,
      left: near.left.left - 20,
      right: near.left.right - 20,
    });
    expect(far.right).toEqual({
      ...near.right,
      left: near.right.left + 20,
      right: near.right.right + 20,
    });
    expect(far.middle.bottom).toBe(near.middle.bottom + 20);
    // right up against the body
    expect(pointAreas(setup, ["left"], { gapCm: 0, sitting: false }).left!.right).toBe(130);
  });

  it("asks to bring the fields closer when they no longer fit beside the person", () => {
    // 200 cm wide: 80 cm beside a 60 cm figure is past the edge of the wall area
    const narrower = { ...setup, widthCm: 200 };
    expect(validatePointing(narrower, ["left", "right"])).toEqual([]);
    expect(validatePointing(narrower, ["left", "right"], { gapCm: 80, sitting: false })).toEqual([
      "The wall area is too narrow to see the arms out to the side. Bring the fields closer to the body.",
    ]);
  });

  it("follows a seated body: the fields lower down, Up just above the seated head", () => {
    const seated = pointAreas(setup, [...all], { gapCm: BODY_GAP_CM, sitting: true }) as Record<
      (typeof all)[number],
      Area
    >;
    const standing = pointAreas(setup, [...all]) as Record<(typeof all)[number], Area>;
    // 180 cm person on a 45 cm seat: head at 45 + 0.52 * 180 = 138.6 cm
    const head = SEAT_CM + SEATED_HEAD_SHARE * 180;
    expect(seated.middle.bottom).toBeCloseTo(head + BODY_GAP_CM);
    expect(seated.left.bottom).toBeCloseTo(SEAT_CM + 0.15 * 180);
    expect(seated.left.top).toBeGreaterThan(head);
    expect(seated.left.top).toBeLessThan(standing.left.top);
    // as far out to the side as standing: the arms are as long
    expect(seated.left.left).toBe(standing.left.left);
    expect(seated.right.right).toBe(standing.right.right);
  });

  it("only has the chosen directions and leaves out what does not fit", () => {
    expect(Object.keys(pointAreas(setup, ["left", "right"]))).toEqual(["left", "right"]);
    const low = { ...setup, heightCm: 190 };
    expect(pointAreas(low, [...all]).middle).toBeUndefined();
    expect(validatePointing(low, [...all])).toHaveLength(1);
    expect(validatePointing(low, ["left", "right"])).toEqual([]);
    const narrow = { ...setup, widthCm: 70 };
    expect(validatePointing(narrow, ["left", "right"])).toEqual([
      "The wall area is too narrow to see the arms out to the side.",
    ]);
  });

  it("keeps the dual-task number out of the area above the head", () => {
    const area: Area = { left: 120, right: 200, bottom: 185, top: 240 };
    const digit: Area = { left: 145, right: 175, bottom: 202, top: 240 };
    expect(inArea(area, 160, 220, null)).toBe(true);
    expect(inArea(area, 160, 220, digit)).toBe(false);
    expect(inArea(area, 125, 220, digit)).toBe(true);
    const plain = buildPointMasks(camera, outputs, setup, rect(0, 0, 1, 1), ["middle"], false);
    const dual = buildPointMasks(camera, outputs, setup, rect(0, 0, 1, 1), ["middle"], true);
    const size = (m?: Uint8Array) => (m ? m.reduce((n, v) => n + v, 0) : 0);
    expect(size(dual?.middle)).toBeGreaterThan(0);
    expect(size(dual?.middle)).toBeLessThan(size(plain?.middle));
  });
});

describe("readPointFrame", () => {
  const masks = buildPointMasks(camera, outputs, setup, rect(0, 0, 1, 1), [...all], false)!;

  it("answers once one area has led for the hold time", () => {
    let watch = watchPointing(1, 0);
    const arm = moving(masks.left!, 0.5);
    let read = readPointFrame(watch, masks, arm, POINT_SETTLE_MS);
    expect(read.direction).toBeNull();
    watch = read.watch;
    read = readPointFrame(watch, masks, arm, POINT_SETTLE_MS + POINT_HOLD_MS - 1);
    expect(read.direction).toBeNull();
    read = readPointFrame(read.watch, masks, arm, POINT_SETTLE_MS + POINT_HOLD_MS);
    expect(read.direction).toBe("left");
  });

  it("ignores movement right after the sound", () => {
    const watch = watchPointing(1, 1000);
    const read = readPointFrame(watch, masks, moving(masks.right!, 1), 1000 + POINT_SETTLE_MS - 1);
    expect(read).toEqual({ watch, direction: null });
  });

  it("does not answer when the whole body moves in several areas alike", () => {
    const cells = moving(masks.left!, 0.5);
    const right = moving(masks.right!, 0.5);
    right.forEach((v, i) => v && (cells[i] = 1));
    let watch = watchPointing(1, 0);
    for (let now = POINT_SETTLE_MS; now < 2000; now += 50) {
      const read = readPointFrame(watch, masks, cells, now);
      expect(read.direction).toBeNull();
      watch = read.watch;
    }
  });

  it("does not answer for a few moving cells", () => {
    let watch = watchPointing(1, 0);
    const cells = moving(masks.middle!, 0.05);
    for (let now = POINT_SETTLE_MS; now < 2000; now += 50) {
      const read = readPointFrame(watch, masks, cells, now);
      expect(read.direction).toBeNull();
      watch = read.watch;
    }
  });

  it("answers the middle although the shoulder flickers in a side area while the arm goes up", () => {
    // a thin arm fills a fifth of the area above the head...
    const arm = moving(masks.middle!, 0.2);
    // ...and every third frame the shoulder moves a lot beside the body
    const flicker = moving(masks.middle!, 0.2);
    moving(masks.left!, 0.5).forEach((v, i) => v && (flicker[i] = 1));
    let watch = watchPointing(1, 0);
    let answer: string | null = null;
    let frame = 0;
    for (let now = POINT_SETTLE_MS; now < 1500 && !answer; now += 40, frame++) {
      const read = readPointFrame(watch, masks, frame % 3 === 2 ? flicker : arm, now);
      watch = read.watch;
      answer = read.direction;
    }
    expect(answer).toBe("middle");
  });

  it("starts over after a pause in the movement", () => {
    const arm = moving(masks.right!, 0.5);
    const still = new Uint8Array(GRID_W * GRID_H);
    let read = readPointFrame(watchPointing(1, 0), masks, arm, POINT_SETTLE_MS);
    read = readPointFrame(read.watch, masks, still, POINT_SETTLE_MS + POINT_GAP_MS + 1);
    expect(read.watch.leader).toBeNull();
    const again = POINT_SETTLE_MS + POINT_GAP_MS + 50;
    read = readPointFrame(read.watch, masks, arm, again);
    expect(read.direction).toBeNull();
    read = readPointFrame(read.watch, masks, arm, again + POINT_HOLD_MS);
    expect(read.direction).toBe("right");
  });
});
