import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { defaultCameraCorners } from "@/lib/motion";
import type { CameraConfig, OutputScreen } from "@/lib/types";
import { clampPoint, type Pt } from "@/lib/warp";

import { CameraView } from "./CameraView";
import type { CameraTracking } from "./useCameraTracking";

/** How much the magnifier enlarges the camera picture around the chosen point. */
const LOUPE_ZOOM = 5;
/** Size of the magnifier in pixels. */
const LOUPE_PX = 180;
/** An arrow key moves the chosen point this share of the picture; Shift moves it ten times as far. */
const NUDGE = 0.001;

type Props = {
  tracking: CameraTracking;
  camera: CameraConfig;
  outputs: OutputScreen[];
  onSave: (corners: Pt[]) => void;
  onCancel: () => void;
};

/**
 * Covers the stage while the projector shows the numbered test pattern: the four handles
 * are dragged onto the corners of the projected picture as the camera sees it. The chosen
 * handle is shown enlarged and can be moved with the arrow keys, since a corner that is a few
 * pixels off puts every field a few centimetres off on the wall.
 */
export function CameraCalibration({ tracking, camera, outputs, onSave, onCancel }: Props) {
  const [corners, setCorners] = useState<Pt[]>(() => camera.corners ?? defaultCameraCorners());
  const [selected, setSelected] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const output = outputs.find((o) => o.id === camera.outputId) ?? outputs[0];
  const name = output?.name ?? "The projector";

  // the picture's size on screen, for the magnifier
  useEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setBox({ w: element.clientWidth, h: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [tracking.stream]);

  const move = (index: number, point: Pt) =>
    setCorners((prev) => prev.map((corner, i) => (i === index ? clampPoint(point) : corner)));

  const drag = (index: number) => (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    setSelected(index);
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    // the handles sit directly in the camera picture, which is what they are measured against
    const picture = event.currentTarget.parentElement;
    const onMove = (e: globalThis.PointerEvent) => {
      const rect = picture?.getBoundingClientRect();
      if (!rect?.width || !rect.height) return;
      move(index, {
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
      });
    };
    const target = event.currentTarget;
    const up = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  };

  const nudge = (index: number) => (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? NUDGE * 10 : NUDGE;
    const delta: Record<string, Pt> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const d = delta[event.key];
    if (!d) return;
    event.preventDefault();
    const corner = corners[index];
    if (corner) move(index, { x: corner.x + d.x, y: corner.y + d.y });
  };

  const chosen = selected !== null ? corners[selected] : undefined;

  return (
    <div className="absolute inset-0 z-50 flex flex-col gap-3 bg-background/95 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-sm font-semibold">Calibrate the camera</h2>
          <p className="text-xs text-muted-foreground">
            {name} now shows a test pattern with a number in each corner. Drag each point onto the
            corner with the same number, as the camera sees it. Open the projector window first if
            the pattern is not showing.
          </p>
          <p className="text-xs text-muted-foreground">
            The magnifier shows the chosen point enlarged: put the cross exactly on the corner of
            the light. Arrow keys move it a little, with Shift a little more. A corner a few pixels
            off puts every field a few centimetres off.
          </p>
          <p className="text-xs text-muted-foreground">
            One camera watches the picture of one projector. Keep the camera still afterwards: if it
            or the projector moves, calibrate again.
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" onClick={() => onSave(corners)}>
          Save calibration
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
        {tracking.stream ? (
          <CameraView
            tracking={tracking}
            grid={false}
            // as big as fits, whichever of width or height runs out first
            className="w-[min(100cqw,calc(100cqh*var(--camera-aspect)))]"
          >
            <div ref={boxRef} className="pointer-events-none absolute inset-0" />
            <svg
              className="pointer-events-none absolute inset-0 size-full"
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
            >
              <polygon
                points={corners.map((c) => `${c.x},${c.y}`).join(" ")}
                className="fill-primary/10 stroke-primary"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {corners.map((c, i) => (
              <div
                key={i}
                role="slider"
                tabIndex={0}
                aria-label={`Corner ${i + 1}`}
                aria-valuetext={`${Math.round(c.x * 1000) / 10}%, ${Math.round(c.y * 1000) / 10}%`}
                onPointerDown={drag(i)}
                onFocus={() => setSelected(i)}
                onKeyDown={nudge(i)}
                className={`absolute z-10 size-8 -translate-x-1/2 -translate-y-1/2 cursor-crosshair touch-none rounded-full border-2 outline-none ${
                  selected === i ? "border-primary" : "border-primary/60"
                }`}
                style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
              >
                {/* a thin cross, so the exact point stays visible under the handle */}
                <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-primary" />
                <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-primary" />
                <span className="absolute -right-3 -top-3 grid size-5 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                  {i + 1}
                </span>
              </div>
            ))}
            {chosen && box.w > 0 && tracking.stream && (
              <Loupe
                stream={tracking.stream}
                point={chosen}
                box={box}
                label={`Corner ${(selected ?? 0) + 1}`}
              />
            )}
          </CameraView>
        ) : (
          <p className="text-sm text-muted-foreground">
            The camera is off. Turn it on in the Camera section of the menu.
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * The camera picture around one point, enlarged, with a cross on the point. Kept in the
 * corner of the picture away from the point, so it never covers what is being placed.
 */
function Loupe({
  stream,
  point,
  box,
  label,
}: {
  stream: MediaStream;
  point: Pt;
  box: { w: number; h: number };
  label: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    void video.play().catch(() => undefined);
    return () => {
      video.srcObject = null;
    };
  }, [stream]);

  const margin = 12;
  const left = point.x < 0.5 ? box.w - LOUPE_PX - margin : margin;
  const top = point.y < 0.5 ? box.h - LOUPE_PX - margin : margin;
  const w = box.w * LOUPE_ZOOM;
  const h = box.h * LOUPE_ZOOM;

  return (
    <div
      className="pointer-events-none absolute z-20 overflow-hidden rounded-lg border-2 border-primary bg-black shadow-lg"
      style={{ left, top, width: LOUPE_PX, height: LOUPE_PX }}
    >
      <video
        ref={videoRef}
        muted
        playsInline
        className="absolute max-w-none"
        style={{
          width: w,
          height: h,
          left: LOUPE_PX / 2 - point.x * w,
          top: LOUPE_PX / 2 - point.y * h,
        }}
      />
      <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-primary" />
      <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-primary" />
      <span className="absolute bottom-1 left-1 rounded bg-background/80 px-1 text-[10px] font-semibold">
        {label}
      </span>
    </div>
  );
}
