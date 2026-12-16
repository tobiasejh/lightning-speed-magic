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
 * For every cell of the camera grid, 1 where the camera sees a spot of the wall area that
 * `inside` accepts. null without a calibration or with a wall area that has no shape.
 */
export const buildAreaMask = (
  camera: CameraConfig,
  outputs: OutputScreen[],
  setup: CoordinationSetup,
  wallCorners: Pt[],
  inside: (xCm: number, yCm: number) => boolean,
): Uint8Array | null => {
  const toCanvas = cameraToCanvas(camera, outputs);
  const toWall = canvasToWallCm(setup, wallCorners);
  if (!toCanvas || !toWall) return null;
  const mask = new Uint8Array(GRID_W * GRID_H);
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const canvas = toCanvas({ x: (x + 0.5) / GRID_W, y: (y + 0.5) / GRID_H });
      const spot = canvas && toWall(canvas);
      if (spot && inside(spot.xCm, spot.yCm)) mask[y * GRID_W + x] = 1;
    }
  }
  return mask;
};

/**
 * For every cell of the camera grid, 1 where the camera sees the field (with a small
 * margin). Built once per field, so each frame only has to count.
 */
export const buildFieldMask = (
  camera: CameraConfig,
  outputs: OutputScreen[],
  setup: CoordinationSetup,
  wallCorners: Pt[],
  field: { xCm: number; yCm: number; radiusCm: number },
): Uint8Array | null => {
  const reach = field.radiusCm + HIT_MARGIN_CM;
  return buildAreaMask(
    camera,
    outputs,
    setup,
    wallCorners,
    (xCm, yCm) => Math.hypot(xCm - field.xCm, yCm - field.yCm) <= reach,
  );
};

/** The person figure's box on the wall, in cm: where the customer should stand. */
export const personBox = (setup: CoordinationSetup) => ({
  left: setup.widthCm / 2 - setup.personWidthCm / 2,
  right: setup.widthCm / 2 + setup.personWidthCm / 2,
  bottom: 0,
  top: setup.personHeightCm,
});

/** The grid cells where the camera sees the person figure (its box). */
export const buildPersonMask = (
  camera: CameraConfig,
  outputs: OutputScreen[],
  setup: CoordinationSetup,
  wallCorners: Pt[],
): Uint8Array | null => {
  const box = personBox(setup);
  return buildAreaMask(
    camera,
    outputs,
    setup,
    wallCorners,
    (xCm, yCm) => xCm >= box.left && xCm <= box.right && yCm >= box.bottom && yCm <= box.top,
  );
};

/** Cells that move in this frame and lie in the field. */
export const countInMask = (cells: Uint8Array, mask: Uint8Array): number => {
  let count = 0;
  const n = Math.min(cells.length, mask.length);
  for (let i = 0; i < n; i++) if (cells[i] && mask[i]) count++;
  return count;
};

/*
 * A new field is light the camera has not seen before, so at first it looks like movement.
 * How late it shows up in the camera picture depends on the projector and the camera, so a
 * fixed wait is not enough. A field is only "armed" once its cells have stayed still for a
 * while; until then every change in it is taken as its own light and becomes background.
 */

/** How long the field's cells must stay still before it can be hit, in ms. */
export const ARM_QUIET_MS = 200;
/** The earliest a field can be armed after it is shown, in ms: projector and camera lag. */
export const ARM_MIN_MS = 400;
/** A field is armed by this time whatever the camera sees, so it can always be hit. */
export const ARM_MAX_MS = 900;

export type FieldWatch = {
  fieldId: number;
  mask: Uint8Array;
  shownAt: number;
  armed: boolean;
  /** when the field's cells last changed while arming */
  changedAt: number;
};

export const watchField = (fieldId: number, mask: Uint8Array, shownAt: number): FieldWatch => ({
  fieldId,
  mask,
  shownAt,
  armed: false,
  changedAt: shownAt,
});

/**
 * Reads one analysed camera frame for the field. `rebase` asks for the current picture to
 * become the background, so the field's own light is not taken for movement.
 */
export const readFieldFrame = (
  watch: FieldWatch,
  cells: Uint8Array,
  now: number,
): { watch: FieldWatch; hit: boolean; rebase: boolean } => {
  if (watch.armed) {
    return { watch, hit: countInMask(cells, watch.mask) >= HIT_MIN_CELLS, rebase: false };
  }
  const since = now - watch.shownAt;
  if (since >= ARM_MAX_MS) {
    return { watch: { ...watch, armed: true }, hit: false, rebase: true };
  }
  if (countInMask(cells, watch.mask) > 0) {
    return { watch: { ...watch, changedAt: now }, hit: false, rebase: true };
  }
  const armed = since >= ARM_MIN_MS && now - watch.changedAt >= ARM_QUIET_MS;
  // one more fresh background when arming, so slow drift while waiting does not count
  return { watch: armed ? { ...watch, armed } : watch, hit: false, rebase: armed };
};

/** Share of the person figure's cells that must move: someone stepping onto it, not a hand. */
export const PERSON_MIN_SHARE = 0.25;
/** How long someone must be on the figure before the run starts, in ms. */
export const PERSON_HOLD_MS = 500;
/** A gap this short in what the camera sees still counts as the same person, in ms. */
export const PERSON_GAP_MS = 200;

export type PersonWatch = FieldWatch & {
  /** since when someone has been on the figure, or null */
  presentSince: number | null;
  presentAt: number;
};

export const watchPerson = (mask: Uint8Array, shownAt: number): PersonWatch => ({
  ...watchField(0, mask, shownAt),
  presentSince: null,
  presentAt: 0,
});

/**
 * Reads one analysed frame while the person figure is up. The figure's own light is waited
 * out as for a field; then `inPlace` once enough of it has moved for PERSON_HOLD_MS.
 */
export const readPersonFrame = (
  watch: PersonWatch,
  cells: Uint8Array,
  now: number,
): { watch: PersonWatch; inPlace: boolean; rebase: boolean } => {
  if (!watch.armed) {
    const read = readFieldFrame(watch, cells, now);
    return { watch: { ...watch, ...read.watch }, inPlace: false, rebase: read.rebase };
  }
  const needed = Math.max(HIT_MIN_CELLS, Math.ceil(maskSize(watch.mask) * PERSON_MIN_SHARE));
  const present = countInMask(cells, watch.mask) >= needed;
  if (present) {
    const since =
      watch.presentSince !== null && now - watch.presentAt <= PERSON_GAP_MS
        ? watch.presentSince
        : now;
    return {
      watch: { ...watch, presentSince: since, presentAt: now },
      inPlace: now - since >= PERSON_HOLD_MS,
      rebase: false,
    };
  }
  const gone = watch.presentSince !== null && now - watch.presentAt > PERSON_GAP_MS;
  return {
    watch: gone ? { ...watch, presentSince: null } : watch,
    inPlace: false,
    rebase: false,
  };
};

/** How many cells the field covers: below HIT_MIN_CELLS it cannot be hit. */
export const maskSize = (mask: Uint8Array): number => {
  let count = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) count++;
  return count;
};
