import { Video } from "lucide-react";
import { useMemo } from "react";

import { CameraView } from "@/components/sensing/CameraView";
import type { CameraTracking } from "@/components/sensing/useCameraTracking";
import { Button } from "@/components/ui/button";
import type { Band, Direction, Limb, SideZone } from "@/lib/coordination";
import type { Area } from "@/lib/pointing";
import { buildFieldMask, personBox, wallCmToCamera } from "@/lib/coordination-camera";
import { GRID_H, GRID_W } from "@/lib/motion";
import type { CameraConfig, CoordinationSetup, OutputScreen, Surface } from "@/lib/types";
import type { Pt } from "@/lib/warp";

const FIELD_COLORS = { hand: "#22d3ee", foot: "#fb923c" } as const;

type Field = { xCm: number; yCm: number; radiusCm: number; limb: Limb };

type Props = {
  tracking: CameraTracking;
  camera: CameraConfig;
  outputs: OutputScreen[];
  setup: CoordinationSetup;
  wall: Surface | null;
  /** where hand and foot fields may appear */
  bands: Band[];
  /** where fields can reach sideways; the whole width when left out */
  zones?: SideZone[] | undefined;
  /** the sound test: where the camera looks for the arm */
  areas?: Partial<Record<Direction, Area>>;
  /** the field on the wall right now */
  field: Field | null;
  /** the person figure is up: shows the box the camera watches for the customer */
  person?: boolean;
  /** the camera sees the customer in that box */
  personInPlace?: boolean;
};

const points = (list: Pt[]) => list.map((p) => `${p.x},${p.y}`).join(" ");

/**
 * The live camera picture with the wall area, where fields may come, the current field and
 * the cells the camera listens to for it. Blue cells are movement, as in the Camera section.
 */
export function CameraFieldView({
  tracking,
  camera,
  outputs,
  setup,
  wall,
  bands,
  zones,
  areas = {},
  field,
  person = false,
  personInPlace = false,
}: Props) {
  const toCamera = useMemo(
    () => (wall ? wallCmToCamera(camera, outputs, setup, wall.corners) : null),
    [camera, outputs, setup, wall],
  );

  // the cells that decide this field, built once per field like the run does
  const mask = useMemo(
    () => (wall && field ? buildFieldMask(camera, outputs, setup, wall.corners, field) : null),
    [camera, outputs, setup, wall, field],
  );

  if (!tracking.on) {
    return (
      <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
        Turn the camera on to see where the fields are in its picture.
        <Button size="sm" variant="secondary" onClick={() => void tracking.start()}>
          <Video className="size-4" /> Turn camera on
        </Button>
      </div>
    );
  }

  const { bottomAboveFloorCm: bottom, widthCm: w, heightCm: h } = setup;
  const rect = (lo: number, hi: number, left = 0, right = w) =>
    toCamera
      ? [toCamera(left, lo), toCamera(right, lo), toCamera(right, hi), toCamera(left, hi)]
      : [];

  const circle = (f: Field) =>
    toCamera
      ? Array.from({ length: 36 }, (_, i) => {
          const a = (i / 36) * Math.PI * 2;
          return toCamera(f.xCm + Math.cos(a) * f.radiusCm, f.yCm + Math.sin(a) * f.radiusCm);
        })
      : [];

  return (
    <div className="space-y-2">
      <CameraView tracking={tracking} className="w-full">
        {toCamera && (
          <svg
            className="pointer-events-none absolute inset-0 size-full"
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
          >
            {mask &&
              field &&
              Array.from(mask, (on, i) =>
                on ? (
                  <rect
                    key={i}
                    x={(i % GRID_W) / GRID_W}
                    y={Math.floor(i / GRID_W) / GRID_H}
                    width={1 / GRID_W}
                    height={1 / GRID_H}
                    fill={FIELD_COLORS[field.limb]}
                    fillOpacity={0.25}
                  />
                ) : null,
              )}
            {bands.map((band) => {
              const { limb } = band;
              const lo = Math.max(band.min, bottom);
              const hi = Math.min(band.max, bottom + h);
              if (lo >= hi) return null;
              return (zones ?? [{ left: 0, right: w }]).map((zone, i) => (
                <polygon
                  key={`${limb}-${i}`}
                  points={points(rect(lo, hi, zone.left, zone.right))}
                  fill={FIELD_COLORS[limb]}
                  fillOpacity={0.08}
                  stroke={FIELD_COLORS[limb]}
                  strokeOpacity={0.6}
                  strokeDasharray="4 3"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ));
            })}
            {(Object.values(areas) as Area[]).map((area, i) => (
              <polygon
                key={`area-${i}`}
                points={points(rect(area.bottom, area.top, area.left, area.right))}
                className="fill-primary stroke-primary"
                fillOpacity={0.1}
                strokeDasharray="4 3"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <polygon
              points={points(rect(bottom, bottom + h))}
              className="fill-none stroke-primary"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
            {person &&
              toCamera &&
              (() => {
                const box = personBox(setup);
                const lo = Math.max(box.bottom, bottom);
                const hi = Math.min(box.top, bottom + h);
                if (lo >= hi) return null;
                return (
                  <polygon
                    points={points([
                      toCamera(box.left, lo),
                      toCamera(box.right, lo),
                      toCamera(box.right, hi),
                      toCamera(box.left, hi),
                    ])}
                    fill={personInPlace ? "#4ade80" : "white"}
                    fillOpacity={personInPlace ? 0.3 : 0.15}
                    stroke={personInPlace ? "#4ade80" : "white"}
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })()}
            {field && (
              <polygon
                points={points(circle(field))}
                fill={FIELD_COLORS[field.limb]}
                fillOpacity={0.35}
                stroke={FIELD_COLORS[field.limb]}
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
        )}
      </CameraView>
      <p className="text-[11px] text-muted-foreground">
        {!toCamera
          ? camera.corners
            ? "Choose the wall area in Setup to see it in the camera picture."
            : "Calibrate the camera to see the wall area in its picture."
          : "Red: the wall area. Dashed: where fields may come. Blue cells: movement the camera sees. The field's cells must move for a hit."}
      </p>
    </div>
  );
}
