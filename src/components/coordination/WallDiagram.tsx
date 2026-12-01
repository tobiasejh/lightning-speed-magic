import { useId } from "react";

import { FOOT_BAND_CM, HAND_BAND_CM, type CenterMark, type Limb } from "@/lib/coordination";
import type { CoordinationSetup } from "@/lib/types";

/** The person drawn next to the wall, for scale. */
const PERSON_CM = 175;
/** Height of the number in the middle, as on the wall. */
const DIGIT_CM = 25;
/** Diameter of the dot in the middle, as on the wall. */
const DOT_CM = 4;

const FIELD_COLORS = { hand: "#22d3ee", foot: "#fb923c" } as const;

/**
 * Outline of a standing person in cm: x from the middle of the body, y up from the floor.
 * The head is drawn on its own as a circle.
 */
const PERSON_OUTLINE = [
  "M-5,152 L-20,147 Q-24,145 -24,140 L-28,96 Q-28,90 -23,90 Q-20,90 -20,95",
  "L-17,128 L-15,96 L-13,4 Q-13,0 -9,0 L-4,0 Q-2,0 -2,4 L-1,86 L1,86 L2,4 Q2,0 4,0",
  "L9,0 Q13,0 13,4 L15,96 L17,128 L20,95 Q20,90 23,90 Q28,90 28,96 L24,140",
  "Q24,145 20,147 L5,152 Z",
].join(" ");

type DiagramField = { xCm: number; yCm: number; radiusCm: number; limb: Limb };

type Props = {
  setup: CoordinationSetup;
  /** fields to draw on the wall, in the same cm as the program uses */
  fields?: DiagramField[];
  /** the dot or number in the middle; nothing when left out */
  center?: CenterMark;
  /** draws where hand and foot fields may appear */
  bands?: Limb[];
  className?: string;
};

/**
 * The measured wall area to scale, with a person in front of it, the floor and the sizes.
 * Everything is drawn in cm, so what the PO types in Setup is what they see.
 */
export function WallDiagram({ setup, fields = [], center, bands = [], className }: Props) {
  const glowId = useId();
  const { widthCm: w, heightCm: h, bottomAboveFloorCm: bottom } = setup;
  const top = Math.max(bottom + h, PERSON_CM + 15);

  // margins around the wall for the sizes and the floor, scaled with the drawing
  const unit = Math.max(w, top) / 400;
  const left = 30 * unit;
  const right = 90 * unit;
  const above = 50 * unit;
  const floorDepth = 55 * unit;
  const sceneW = left + w + right;
  const sceneH = above + top + floorDepth;
  const font = 13 * unit;
  const stroke = 1.5 * unit;

  /** cm above the floor to y in the drawing */
  const y = (cm: number) => above + (top - cm);
  const x = (cm: number) => left + cm;
  const floorY = y(0);
  const wallTop = y(bottom + h);
  const wallBottom = y(bottom);
  const midX = x(w / 2);

  // floor grid in perspective, running towards the middle of the wall
  const spread = 1.8;
  const rays = Array.from({ length: 11 }, (_, i) => -w / 2 + (w * i) / 10);
  const rows = [0.18, 0.4, 0.68, 1];

  const arrow = (x1: number, y1: number, x2: number, y2: number) => {
    const size = 5 * unit;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const head = (px: number, py: number, a: number) =>
      `M${px + size * Math.cos(a + 0.5)},${py + size * Math.sin(a + 0.5)} L${px},${py} L${
        px + size * Math.cos(a - 0.5)
      },${py + size * Math.sin(a - 0.5)}`;
    return `M${x1},${y1} L${x2},${y2} ${head(x1, y1, angle)} ${head(x2, y2, angle + Math.PI)}`;
  };

  const sizeLine = 22 * unit;

  return (
    <svg
      viewBox={`0 0 ${sceneW} ${sceneH}`}
      className={className}
      role="img"
      aria-label={`Wall area ${w} by ${h} cm, ${bottom} cm above the floor`}
    >
      <defs>
        <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={4 * unit} />
        </filter>
      </defs>

      {/* floor */}
      <g className="stroke-primary" strokeWidth={stroke * 0.6} opacity={0.35}>
        {rays.map((dx) => (
          <line
            key={dx}
            x1={midX + dx}
            y1={floorY}
            x2={midX + dx * spread}
            y2={floorY + floorDepth}
          />
        ))}
        {rows.map((t) => (
          <line
            key={t}
            x1={midX - (w / 2) * (1 + (spread - 1) * t)}
            y1={floorY + floorDepth * t}
            x2={midX + (w / 2) * (1 + (spread - 1) * t)}
            y2={floorY + floorDepth * t}
          />
        ))}
      </g>
      <line
        x1={x(-left * 0.6)}
        y1={floorY}
        x2={x(w + right * 0.4)}
        y2={floorY}
        className="stroke-primary"
        strokeWidth={stroke}
        opacity={0.6}
      />

      {/* the wall area, with a soft glow like the projection */}
      <rect
        x={x(0)}
        y={wallTop}
        width={w}
        height={h}
        className="fill-primary stroke-primary"
        fillOpacity={0.06}
        strokeWidth={stroke * 4}
        filter={`url(#${glowId})`}
        opacity={0.8}
      />
      <rect
        x={x(0)}
        y={wallTop}
        width={w}
        height={h}
        className="fill-primary stroke-primary"
        fillOpacity={0.08}
        strokeWidth={stroke * 1.5}
      />

      {/* where fields may appear */}
      {bands.map((limb) => {
        const band = limb === "hand" ? HAND_BAND_CM : FOOT_BAND_CM;
        const lo = Math.max(band.min, bottom);
        const hi = Math.min(band.max, bottom + h);
        if (lo >= hi) return null;
        return (
          <g key={limb}>
            <rect
              x={x(0)}
              y={y(hi)}
              width={w}
              height={hi - lo}
              fill={FIELD_COLORS[limb]}
              fillOpacity={0.1}
              stroke={FIELD_COLORS[limb]}
              strokeOpacity={0.6}
              strokeWidth={stroke * 0.8}
              strokeDasharray={`${6 * unit} ${4 * unit}`}
            />
            <text
              x={x(6 * unit)}
              y={y(hi) + font * 1.05}
              fontSize={font * 0.85}
              fill={FIELD_COLORS[limb]}
            >
              {limb === "hand" ? "Hands" : "Feet"}
            </text>
          </g>
        );
      })}

      {/* a person for scale, standing on the floor in front of the middle */}
      <g transform={`translate(${midX} ${floorY}) scale(1 -1)`}>
        <path
          d={PERSON_OUTLINE}
          className="fill-background stroke-foreground"
          fillOpacity={0.7}
          strokeWidth={stroke}
          strokeLinejoin="round"
          opacity={0.85}
        />
        <circle
          cx={0}
          cy={PERSON_CM - 11}
          r={10}
          className="fill-background stroke-foreground"
          fillOpacity={0.7}
          strokeWidth={stroke}
          opacity={0.85}
        />
      </g>

      {/* the middle mark and the fields, as the projector shows them, on top of the person */}
      {center?.kind === "dot" && (
        <circle
          cx={midX}
          cy={y(bottom + h / 2)}
          r={DOT_CM / 2 + unit}
          className="fill-foreground"
        />
      )}
      {center?.kind === "digit" && (
        <text
          x={midX}
          y={y(bottom + h / 2)}
          fontSize={DIGIT_CM / 0.72}
          textAnchor="middle"
          dominantBaseline="central"
          fontWeight={700}
          className="fill-foreground"
        >
          {center.value}
        </text>
      )}
      {fields.map((field, i) => (
        <circle
          key={i}
          cx={x(field.xCm)}
          cy={y(field.yCm)}
          r={field.radiusCm}
          fill={FIELD_COLORS[field.limb]}
          fillOpacity={0.9}
        />
      ))}

      {/* sizes */}
      <g className="stroke-foreground" strokeWidth={stroke} fill="none" opacity={0.8}>
        <path d={arrow(x(0), wallTop - sizeLine, x(w), wallTop - sizeLine)} />
        <path d={arrow(x(w) + sizeLine, wallTop, x(w) + sizeLine, wallBottom)} />
        {/* a small gap, so the two arrowheads do not meet in a cross */}
        {bottom > 0 && (
          <path d={arrow(x(w) + sizeLine, wallBottom + 3 * unit, x(w) + sizeLine, floorY)} />
        )}
      </g>
      <g className="fill-foreground" fontSize={font} fontWeight={600}>
        <text x={midX} y={wallTop - sizeLine - font * 0.6} textAnchor="middle">
          {w} cm
        </text>
        <text
          x={x(w) + sizeLine + font * 0.5}
          y={(wallTop + wallBottom) / 2}
          dominantBaseline="central"
        >
          {h} cm
        </text>
        {bottom > 0 && (
          <text
            x={x(w) + sizeLine + font * 0.5}
            y={(wallBottom + floorY) / 2}
            dominantBaseline="central"
            fontWeight={400}
            opacity={0.8}
          >
            {bottom} cm
          </text>
        )}
      </g>
    </svg>
  );
}
