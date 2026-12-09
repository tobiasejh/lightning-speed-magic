import { useId } from "react";

import {
  DIGIT_CENTER_FROM_TOP_CM,
  DIGIT_CM,
  PERSON_HEAD,
  PERSON_OUTLINE,
  personScale,
  type Band,
  type Direction,
  type CenterMark,
  type Limb,
  type SideZone,
} from "@/lib/coordination";
import type { Area } from "@/lib/pointing";
import type { CoordinationSetup } from "@/lib/types";

const FIELD_COLORS = { hand: "#22d3ee", foot: "#fb923c" } as const;

type DiagramField = { xCm: number; yCm: number; radiusCm: number; limb: Limb };

type Props = {
  setup: CoordinationSetup;
  /** fields to draw on the wall, in the same cm as the program uses */
  fields?: DiagramField[];
  /** the person figure or the number at the top; nothing when left out */
  center?: CenterMark;
  /** draws where hand and foot fields may appear */
  bands?: Band[];
  /** where fields can reach sideways; the whole width when left out */
  zones?: SideZone[] | undefined;
  /** the sound test: where the camera looks for the arm */
  areas?: Partial<Record<Direction, Area>>;
  className?: string;
};

/**
 * The measured wall area to scale, with a person in front of it, the floor and the sizes.
 * Everything is drawn in cm, so what the PO types in Setup is what they see.
 */
const AREA_LABELS: Record<Direction, string> = { left: "Left", middle: "Up", right: "Right" };

export function WallDiagram({
  setup,
  fields = [],
  center,
  bands = [],
  zones,
  areas = {},
  className,
}: Props) {
  const glowId = useId();
  const { widthCm: w, heightCm: h, bottomAboveFloorCm: bottom } = setup;
  const top = Math.max(bottom + h, setup.personHeightCm + 15);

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
      {bands.map((band) => {
        const { limb } = band;
        const lo = Math.max(band.min, bottom);
        const hi = Math.min(band.max, bottom + h);
        if (lo >= hi) return null;
        return (
          <g key={limb}>
            {(zones ?? [{ left: 0, right: w }]).map((zone, i) => (
              <rect
                key={i}
                x={x(zone.left)}
                y={y(hi)}
                width={Math.max(0, zone.right - zone.left)}
                height={hi - lo}
                fill={FIELD_COLORS[limb]}
                fillOpacity={0.1}
                stroke={FIELD_COLORS[limb]}
                strokeOpacity={0.6}
                strokeWidth={stroke * 0.8}
                strokeDasharray={`${6 * unit} ${4 * unit}`}
              />
            ))}
            <text
              x={x((zones?.[0]?.left ?? 0) + 6 * unit)}
              y={y(hi) + font * 1.05}
              fontSize={font * 0.85}
              fill={FIELD_COLORS[limb]}
            >
              {limb === "hand" ? "Hands" : "Feet"}
            </text>
          </g>
        );
      })}

      {/* the sound test: where the camera looks for the arm */}
      {(Object.entries(areas) as [Direction, Area][]).map(([direction, area]) => (
        <g key={direction}>
          <rect
            x={x(area.left)}
            y={y(area.top)}
            width={area.right - area.left}
            height={area.top - area.bottom}
            className="fill-primary stroke-primary"
            fillOpacity={0.08}
            strokeOpacity={0.7}
            strokeWidth={stroke * 0.8}
            strokeDasharray={`${6 * unit} ${4 * unit}`}
          />
          <text
            x={x(area.left) + 4 * unit}
            y={y(area.top) + font * 1.05}
            fontSize={font * 0.85}
            className="fill-primary"
          >
            {AREA_LABELS[direction]}
          </text>
        </g>
      ))}

      {/* a person in front of the middle: for scale, or projected as where to stand */}
      <g
        transform={`translate(${midX} ${floorY}) ${personScale(setup.personWidthCm, setup.personHeightCm)}`}
        className={
          center?.kind === "person"
            ? "fill-foreground stroke-foreground"
            : "fill-background stroke-foreground"
        }
        fillOpacity={center?.kind === "person" ? 0.25 : 0.7}
        strokeWidth={center?.kind === "person" ? stroke * 2 : stroke}
        strokeLinejoin="round"
        opacity={0.85}
      >
        <path d={PERSON_OUTLINE} />
        <circle cx={0} cy={PERSON_HEAD.cy} r={PERSON_HEAD.r} />
      </g>

      {/* the number and the fields, as the projector shows them, on top of the person */}
      {center?.kind === "digit" && (
        <text
          x={midX}
          y={y(bottom + h - DIGIT_CENTER_FROM_TOP_CM)}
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
