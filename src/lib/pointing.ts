import { DIGIT_CM, DIGIT_TOP_MARGIN_CM, type Direction } from "./coordination";
import { buildAreaMask } from "./coordination-camera";
import type { CameraConfig, CoordinationSetup, OutputScreen } from "./types";
import type { Pt } from "./warp";

/*
 * The sound test's answer: the camera sees the customer stretch an arm out to the left, out
 * to the right, or up for the middle. The customer stands on the person figure, so the program
 * knows where the body is, and looks for movement in an area beside or above it. The projector
 * shows nothing there during the run, so the only thing that moves is the customer.
 */

// ----- Defaults to be tried in the clinic's room -----

/** How far an arm reaches out from the body, as a share of the person's height. */
export const ARM_REACH_SHARE = 0.45;
/** The side areas go from this share of the height... */
export const SIDE_LOW_SHARE = 0.5;
/** ...up to this share: from about the waist to just above the head. */
export const SIDE_HIGH_SHARE = 1.05;
/** How far above the head the area for "up" reaches, as a share of the height. */
export const UP_REACH_SHARE = 0.45;
/** Space between the body and an area, so the body swaying does not count, in cm. */
export const BODY_GAP_CM = 5;
/** The area above the head is this much wider than the figure on each side, in cm. */
export const UP_EXTRA_CM = 10;
/** Half the width of the dual-task number's box, which no area may include, in cm. */
export const DIGIT_CLEAR_CM = 15;
/** An area smaller than this in width or height is left out: the camera cannot use it. */
export const MIN_AREA_CM = 10;

/** Movement this soon after the sound is not an answer yet. */
export const POINT_SETTLE_MS = 150;
/** Moving cells an area needs before it can be the answer. */
export const POINT_MIN_CELLS = 3;
/** Share of an area's cells that must move. */
export const POINT_MIN_SHARE = 0.12;
/** The answer's area must move this many times as much as any other: one arm, not the body. */
export const POINT_LEAD = 1.5;
/** How long the same area must lead before it is the answer, in ms. */
export const POINT_HOLD_MS = 200;
/** A gap this short still counts as the same movement, in ms. */
export const POINT_GAP_MS = 200;

/** A stretch of the wall area in cm: x from its left edge, y above the floor. */
export type Area = { left: number; right: number; bottom: number; top: number };

const fits = (area: Area) =>
  area.right - area.left >= MIN_AREA_CM && area.top - area.bottom >= MIN_AREA_CM;

/** The dual-task number's box at the top of the wall area. */
const digitBox = (setup: CoordinationSetup): Area => {
  const top = setup.bottomAboveFloorCm + setup.heightCm;
  return {
    left: setup.widthCm / 2 - DIGIT_CLEAR_CM,
    right: setup.widthCm / 2 + DIGIT_CLEAR_CM,
    bottom: top - DIGIT_TOP_MARGIN_CM - DIGIT_CM - 3,
    top,
  };
};

/**
 * Where the camera looks for each direction, around the person figure in the middle of the
 * wall area. Cut off at the wall area; an area that does not fit is left out.
 */
export const pointAreas = (
  setup: CoordinationSetup,
  directions: Direction[],
): Partial<Record<Direction, Area>> => {
  const h = setup.personHeightCm;
  const mid = setup.widthCm / 2;
  const half = setup.personWidthCm / 2;
  const floor = setup.bottomAboveFloorCm;
  const ceiling = floor + setup.heightCm;
  const clip = (area: Area): Area => ({
    left: Math.max(0, area.left),
    right: Math.min(setup.widthCm, area.right),
    bottom: Math.max(floor, area.bottom),
    top: Math.min(ceiling, area.top),
  });
  const sideLow = SIDE_LOW_SHARE * h;
  const sideHigh = SIDE_HIGH_SHARE * h;
  const reach = ARM_REACH_SHARE * h;
  const all: Record<Direction, Area> = {
    left: clip({
      left: mid - half - reach,
      right: mid - half - BODY_GAP_CM,
      bottom: sideLow,
      top: sideHigh,
    }),
    right: clip({
      left: mid + half + BODY_GAP_CM,
      right: mid + half + reach,
      bottom: sideLow,
      top: sideHigh,
    }),
    middle: clip({
      left: mid - half - UP_EXTRA_CM,
      right: mid + half + UP_EXTRA_CM,
      bottom: h + BODY_GAP_CM,
      top: h + UP_REACH_SHARE * h,
    }),
  };
  const areas: Partial<Record<Direction, Area>> = {};
  for (const direction of directions) {
    if (fits(all[direction])) areas[direction] = all[direction];
  }
  return areas;
};

/** A spot is in the area, and not in the number's box when the number is shown. */
export const inArea = (area: Area, xCm: number, yCm: number, digit: Area | null): boolean =>
  xCm >= area.left &&
  xCm <= area.right &&
  yCm >= area.bottom &&
  yCm <= area.top &&
  !(digit && xCm >= digit.left && xCm <= digit.right && yCm >= digit.bottom && yCm <= digit.top);

/** The camera grid cells of each pointing area, built once per run. */
export const buildPointMasks = (
  camera: CameraConfig,
  outputs: OutputScreen[],
  setup: CoordinationSetup,
  wallCorners: Pt[],
  directions: Direction[],
  dualTask: boolean,
): Partial<Record<Direction, Uint8Array>> | null => {
  const areas = pointAreas(setup, directions);
  const digit = dualTask ? digitBox(setup) : null;
  const masks: Partial<Record<Direction, Uint8Array>> = {};
  for (const direction of directions) {
    const area = areas[direction];
    if (!area) continue;
    const mask = buildAreaMask(camera, outputs, setup, wallCorners, (x, y) =>
      inArea(area, x, y, digit),
    );
    if (!mask) return null;
    masks[direction] = mask;
  }
  return masks;
};

/** Reasons the camera cannot see the chosen directions on this wall area; empty when it can. */
export const validatePointing = (setup: CoordinationSetup, directions: Direction[]): string[] => {
  const areas = pointAreas(setup, directions);
  const problems: string[] = [];
  if (directions.includes("middle") && !areas.middle) {
    problems.push(
      "The wall area does not reach above the customer's head, so the camera cannot see Middle. Use left and right, or a taller wall area.",
    );
  }
  if (!areas.left || !areas.right) {
    problems.push("The wall area is too narrow to see the arms out to the side.");
  }
  return problems;
};

export type PointWatch = {
  cueId: number;
  startedAt: number;
  /** the area moving most right now, or null */
  leader: Direction | null;
  /** since when it has led */
  since: number;
  /** when it last led */
  lastAt: number;
};

export const watchPointing = (cueId: number, now: number): PointWatch => ({
  cueId,
  startedAt: now,
  leader: null,
  since: now,
  lastAt: now,
});

/**
 * Reads one analysed camera frame for the sound waiting for an answer. The answer is the
 * area that moves clearly more than the others for POINT_HOLD_MS.
 */
export const readPointFrame = (
  watch: PointWatch,
  masks: Partial<Record<Direction, Uint8Array>>,
  cells: Uint8Array,
  now: number,
): { watch: PointWatch; direction: Direction | null } => {
  if (now < watch.startedAt + POINT_SETTLE_MS) return { watch, direction: null };

  const shares: { direction: Direction; count: number; share: number }[] = [];
  for (const [direction, mask] of Object.entries(masks) as [Direction, Uint8Array][]) {
    let size = 0;
    let count = 0;
    const n = Math.min(mask.length, cells.length);
    for (let i = 0; i < n; i++) {
      if (!mask[i]) continue;
      size++;
      if (cells[i]) count++;
    }
    shares.push({ direction, count, share: size ? count / size : 0 });
  }
  shares.sort((a, b) => b.share - a.share);
  const [best, second] = shares;
  const leads =
    !!best &&
    best.count >= POINT_MIN_CELLS &&
    best.share >= POINT_MIN_SHARE &&
    best.share >= POINT_LEAD * (second?.share ?? 0);

  if (!leads) {
    // a short gap keeps the movement going; a long one forgets it
    const gone = watch.leader !== null && now - watch.lastAt > POINT_GAP_MS;
    return { watch: gone ? { ...watch, leader: null } : watch, direction: null };
  }
  const same = watch.leader === best.direction && now - watch.lastAt <= POINT_GAP_MS;
  const next: PointWatch = {
    ...watch,
    leader: best.direction,
    since: same ? watch.since : now,
    lastAt: now,
  };
  return { watch: next, direction: now - next.since >= POINT_HOLD_MS ? best.direction : null };
};
