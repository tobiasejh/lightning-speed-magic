import type { CoordinationFrame } from "@/lib/coordination";
import { quadMatrix } from "@/lib/warp";

/** Pixels per cm inside the wall element; the warp scales it to the real wall. */
const PX_PER_CM = 4;
/** Diameter of the dot in the middle, in cm. */
const DOT_CM = 4;
/** Height of the number in the middle, in cm. */
const DIGIT_CM = 25;

const FIELD_COLORS = { hand: "#22d3ee", foot: "#fb923c" } as const;

type Props = {
  frame: CoordinationFrame;
  /** size of the whole show canvas in pixels in this window */
  canvas: { w: number; h: number };
};

/**
 * What the coordination program shows on the wall. Drawn in cm inside one element that the
 * corner warp lays over the measured wall area, so fields keep their real size and stay
 * round even when the projector stands at an angle.
 */
export function CoordinationOverlay({ frame, canvas }: Props) {
  const w = frame.widthCm * PX_PER_CM;
  const h = frame.heightCm * PX_PER_CM;
  const corners = frame.wallCorners.map((c) => ({ x: c.x * canvas.w, y: c.y * canvas.h }));
  const { center, field } = frame;

  return (
    <div
      className="pointer-events-none absolute overflow-hidden"
      style={{
        left: 0,
        top: 0,
        width: w,
        height: h,
        transformOrigin: "0 0",
        transform: quadMatrix(w, h, corners),
      }}
    >
      {center?.kind === "dot" && (
        <div
          className="absolute rounded-full bg-white"
          style={{
            left: w / 2 - (DOT_CM * PX_PER_CM) / 2,
            top: h / 2 - (DOT_CM * PX_PER_CM) / 2,
            width: DOT_CM * PX_PER_CM,
            height: DOT_CM * PX_PER_CM,
          }}
        />
      )}
      {center?.kind === "digit" && (
        <div
          className="absolute flex items-center justify-center font-bold text-white"
          style={{
            left: w / 2 - DIGIT_CM * PX_PER_CM,
            top: h / 2 - DIGIT_CM * PX_PER_CM,
            width: DIGIT_CM * PX_PER_CM * 2,
            height: DIGIT_CM * PX_PER_CM * 2,
            // digits are about 0.72 of the font size tall
            fontSize: (DIGIT_CM * PX_PER_CM) / 0.72,
            lineHeight: 1,
          }}
        >
          {center.value}
        </div>
      )}
      {field && (
        <div
          className="absolute rounded-full"
          style={{
            left: (field.xCm - field.radiusCm) * PX_PER_CM,
            top:
              (frame.heightCm - (field.yCm - frame.bottomAboveFloorCm) - field.radiusCm) *
              PX_PER_CM,
            width: field.radiusCm * 2 * PX_PER_CM,
            height: field.radiusCm * 2 * PX_PER_CM,
            background: FIELD_COLORS[field.limb],
          }}
        />
      )}
    </div>
  );
}
