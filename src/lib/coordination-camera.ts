import { GRID_H, GRID_W, cameraToCanvas } from "./motion";
import {
  defaultRegion,
  type CameraConfig,
  type CoordinationSetup,
  type OutputScreen,
} from "./types";
import { quadToUnit, uvToStage, type Pt } from "./warp";

/** Moving grid cells a field needs before it counts as hit, as for surfaces in a show. */
export const HIT_MIN_CELLS = 2;

/**
 * Cells just outside a field count too. The grid is coarse, and a hand on the edge of a
 * small field may only show in the cells next to it.
 */
export const HIT_MARGIN_CM = 3;

/** A spot in the wall area (cm from its left edge, cm above the floor) to the show canvas. */
export const wallCmToCanvas =
  (setup: CoordinationSetup, wallCorners: Pt[]) =>
  (xCm: number, yCm: number): Pt =>
    uvToStage(
      wallCorners,
      xCm / setup.widthCm,
      1 - (yCm - setup.bottomAboveFloorCm) / setup.heightCm,
    );

/** A spot on the show canvas to the wall area in cm, or null outside the wall area. */
export const canvasToWallCm = (
  setup: CoordinationSetup,
  wallCorners: Pt[],
): ((p: Pt) => { xCm: number; yCm: number } | null) | null => {
  const unit = quadToUnit(wallCorners);
  if (!unit) return null;
  return (p) => {
    const { x: u, y: v } = unit(p);
    if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null;
    return {
      xCm: u * setup.widthCm,
      yCm: setup.bottomAboveFloorCm + (1 - v) * setup.heightCm,
    };
  };
};

/**
 * A spot on the show canvas to the camera picture (0..1): the reverse of `cameraToCanvas`.
 * null until the camera is calibrated.
 */
export const canvasToCamera = (
  camera: CameraConfig,
  outputs: OutputScreen[],
): ((p: Pt) => Pt) | null => {
  const corners = camera.corners;
  if (!corners || corners.length !== 4) return null;
  // the corners mark one projector's picture, which is only a slice of the show canvas
  const output = outputs.find((o) => o.id === camera.outputId) ?? outputs[0];
  const region = output?.region ?? defaultRegion();
  return (p) =>
    uvToStage(corners, (p.x - region.x) / (region.w || 1), (p.y - region.y) / (region.h || 1));
};

/** A spot in the wall area (cm) to the camera picture (0..1), or null without a calibration. */
export const wallCmToCamera = (
  camera: CameraConfig,
  outputs: OutputScreen[],
  setup: CoordinationSetup,
  wallCorners: Pt[],
): ((xCm: number, yCm: number) => Pt) | null => {
  const toCamera = canvasToCamera(camera, outputs);
  if (!toCamera) return null;
  const toCanvas = wallCmToCanvas(setup, wallCorners);
  return (xCm, yCm) => toCamera(toCanvas(xCm, yCm));
};

/**
 * For every cell of the camera grid, 1 where the camera sees the field (with a small
 * margin). Built once per field, so each frame only has to count. null without a
 * calibration or with a wall area that has no shape.
 */
export const buildFieldMask = (
  camera: CameraConfig,
  outputs: OutputScreen[],
  setup: CoordinationSetup,
  wallCorners: Pt[],
  field: { xCm: number; yCm: number; radiusCm: number },
): Uint8Array | null => {
  const toCanvas = cameraToCanvas(camera, outputs);
  const toWall = canvasToWallCm(setup, wallCorners);
  if (!toCanvas || !toWall) return null;
  const reach = field.radiusCm + HIT_MARGIN_CM;
  const mask = new Uint8Array(GRID_W * GRID_H);
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const canvas = toCanvas({ x: (x + 0.5) / GRID_W, y: (y + 0.5) / GRID_H });
      const spot = canvas && toWall(canvas);
      if (!spot) continue;
      if (Math.hypot(spot.xCm - field.xCm, spot.yCm - field.yCm) <= reach) {
        mask[y * GRID_W + x] = 1;
      }
    }
  }
  return mask;
};

/** Cells that move in this frame and lie in the field. */
export const countInMask = (cells: Uint8Array, mask: Uint8Array): number => {
  let count = 0;
  const n = Math.min(cells.length, mask.length);
  for (let i = 0; i < n; i++) if (cells[i] && mask[i]) count++;
  return count;
};

/** How many cells the field covers: below HIT_MIN_CELLS it cannot be hit. */
export const maskSize = (mask: Uint8Array): number => {
  let count = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) count++;
  return count;
};
