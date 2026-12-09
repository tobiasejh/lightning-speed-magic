import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";

import type { CameraTracking } from "@/components/sensing/useCameraTracking";
import {
  SIZES_CM,
  confirmPosition,
  createRun,
  markInPlace,
  defaultSettings,
  heightRange,
  registerHit,
  sideRange,
  stopRun,
  tick,
  toFrame,
  validateSetup,
  type CoordinationFrame,
  type Limb,
  type RunSettings,
  type RunState,
  type Step,
} from "@/lib/coordination";
import {
  HIT_MIN_CELLS,
  buildFieldMask,
  buildPersonMask,
  maskSize,
  readFieldFrame,
  readPersonFrame,
  watchField,
  watchPerson,
  type FieldWatch,
  type PersonWatch,
} from "@/lib/coordination-camera";
import { CueSounds } from "@/lib/coordination-sounds";
import type { SyncMessage } from "@/lib/sync";
import type { CameraConfig, CoordinationSetup, OutputScreen, Surface } from "@/lib/types";

/** How often the run's clock moves on. */
const CLOCK_MS = 50;
/** How often the PO's screen hears about it between events. */
const UI_MS = 100;

const CAMERA_STOPPED = "The camera stopped. The result so far is shown.";

export type CoordinationRun = {
  settings: RunSettings;
  setSettings: (patch: Partial<RunSettings>) => void;
  /** the run in progress or the last one finished; null before the first or after a reset */
  state: RunState | null;
  /** reasons Start is not possible; empty when it is */
  problems: string[];
  running: boolean;
  /** the person figure is up until the PO starts the run */
  positioning: boolean;
  /** while positioning: the camera has seen the customer on the figure */
  inPlace: boolean;
  /** waiting for the camera to come on before the run starts */
  starting: boolean;
  /** something the PO should know about how the last run ended */
  notice: string | null;
  start: () => Promise<void>;
  stop: () => void;
  /** starts the run once the customer stands where the figure showed */
  startNow: () => void;
  /** forgets the result, ready for the next customer; stops a run first */
  reset: () => void;
};

type Args = {
  setup: CoordinationSetup;
  surfaces: Surface[];
  outputs: OutputScreen[];
  camera: CameraConfig;
  tracking: CameraTracking;
  channel: RefObject<BroadcastChannel | null>;
  paired: boolean;
  onBeforeStart: () => void;
};

const limbsOf = (settings: RunSettings): Limb[] =>
  settings.limbs === "hands" ? ["hand"] : settings.limbs === "feet" ? ["foot"] : ["hand", "foot"];

/**
 * Runs the coordination program: the clock, the camera, the sounds and what the projector
 * shows. Nothing here is saved anywhere; the result lives until `reset` or the next start.
 */
export function useCoordinationRun(args: Args): CoordinationRun {
  const { setup, surfaces, outputs, camera, tracking, paired } = args;
  const [settings, setSettingsState] = useState<RunSettings>(defaultSettings);
  const [state, setState] = useState<RunState | null>(null);
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // the run itself lives in refs, so the clock does not depend on React renders
  const stateRef = useRef<RunState | null>(null);
  const maskRef = useRef<FieldWatch | null>(null);
  const personRef = useRef<PersonWatch | null>(null);
  const lastFrame = useRef<string>("null");
  const uiAt = useRef(0);
  const timers = useRef<{
    clock: ReturnType<typeof setInterval> | null;
    unsubscribe: (() => void) | null;
    unlisten: (() => void) | null;
  }>({ clock: null, unsubscribe: null, unlisten: null });
  const sounds = useRef<CueSounds | null>(null);
  const latest = useRef(args);
  latest.current = args;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const pendingStart = useRef(false);

  const wall = surfaces.find((surface) => surface.id === setup.wallSurfaceId) ?? null;

  const problems = useMemo(() => {
    const list = validateSetup(setup, settings, surfaces, camera);
    if (paired) list.push("Disconnect the remote first.");
    // a field the camera covers with fewer cells than a hit needs can never be hit
    if (!list.length && wall) {
      const radiusCm = SIZES_CM[settings.difficulty] / 2;
      const sideways = sideRange(setup, radiusCm, settings);
      const tooSmall = limbsOf(settings).some((limb) => {
        const heights = heightRange(limb, setup, radiusCm);
        if (!sideways || !heights) return false;
        const mask = buildFieldMask(camera, outputs, setup, wall.corners, {
          xCm: setup.widthCm / 2 + sideways.min,
          yCm: (heights.min + heights.max) / 2,
          radiusCm,
        });
        return !mask || maskSize(mask) < HIT_MIN_CELLS;
      });
      if (tooSmall)
        list.push("Fields at this difficulty are too small for the camera in this setup.");
    }
    return list;
  }, [setup, settings, surfaces, camera, outputs, paired, wall]);

  const setSettings = useCallback(
    (patch: Partial<RunSettings>) => setSettingsState((current) => ({ ...current, ...patch })),
    [],
  );

  const post = useCallback((frame: CoordinationFrame | null) => {
    const key = JSON.stringify(frame);
    if (key === lastFrame.current) return;
    lastFrame.current = key;
    latest.current.channel.current?.postMessage({
      type: "coordination",
      frame,
    } satisfies SyncMessage);
  }, []);

  /** Ends the clock, the camera listener and the projection. The result stays. */
  const finish = useCallback(() => {
    const t = timers.current;
    if (t.clock) clearInterval(t.clock);
    t.unsubscribe?.();
    t.unlisten?.();
    timers.current = { clock: null, unsubscribe: null, unlisten: null };
    maskRef.current = null;
    personRef.current = null;
    pendingStart.current = false;
    post(null);
    setRunning(false);
    setStarting(false);
  }, [post]);

  /** Takes a step of the run: plays its sounds, follows a new field, updates the wall. */
  const apply = useCallback(
    (step: Step) => {
      const previous = stateRef.current;
      const next = step.state;
      stateRef.current = next;
      for (const event of step.events) sounds.current?.play(event);

      const {
        setup: wallSetup,
        surfaces: list,
        outputs: outs,
        camera: cam,
        tracking: cams,
      } = latest.current;
      const wallSurface = list.find((surface) => surface.id === wallSetup.wallSurfaceId);
      const field = next.field;
      if (field && field.id !== maskRef.current?.fieldId) {
        maskRef.current = wallSurface
          ? watchField(
              field.id,
              buildFieldMask(cam, outs, wallSetup, wallSurface.corners, field) ?? new Uint8Array(0),
              field.shownAt,
            )
          : null;
        // the new field's light must not count as movement: the camera follows it until it
        // is still (see readFieldFrame)
        cams.rebase();
      } else if (!field) {
        maskRef.current = null;
      }

      if (next.phase === "finished") {
        setState(next);
        finish();
        return;
      }
      if (wallSurface) post(toFrame(next, wallSetup, wallSurface));

      const now = performance.now();
      if (step.events.length || next.field !== previous?.field || now - uiAt.current >= UI_MS) {
        uiAt.current = now;
        setState(next);
      }
    },
    [finish, post],
  );

  const beginRun = useCallback(() => {
    pendingStart.current = false;
    setStarting(false);
    setNotice(null);
    maskRef.current = null;
    lastFrame.current = "null";
    const now = performance.now();
    const { camera: cam, outputs: outs, setup: wallSetup, surfaces: list } = latest.current;
    const wallSurface = list.find((surface) => surface.id === wallSetup.wallSurfaceId);
    // the cells where the camera sees the person figure; without them the PO starts by hand
    const personMask = wallSurface && buildPersonMask(cam, outs, wallSetup, wallSurface.corners);
    personRef.current = personMask ? watchPerson(personMask, now) : null;
    latest.current.tracking.rebase();
    apply(createRun(settingsRef.current, now, Math.random));
    setRunning(true);

    const t = timers.current;
    t.clock = setInterval(() => {
      const current = stateRef.current;
      if (!current) return;
      apply(tick(current, latest.current.setup, performance.now(), Math.random));
    }, CLOCK_MS);

    // the camera's grid after every analysed frame; the first movement in the field decides it
    t.unsubscribe = latest.current.tracking.subscribe((cells, now) => {
      const current = stateRef.current;
      if (current?.phase === "positioning") {
        const person = personRef.current;
        if (!person) return;
        const read = readPersonFrame(person, cells, now);
        personRef.current = read.watch;
        if (read.rebase) latest.current.tracking.rebase();
        if (read.inPlace) {
          personRef.current = null;
          // the figure goes away: its missing light must not count as movement either
          latest.current.tracking.rebase();
          apply(markInPlace(current));
        }
        return;
      }
      const field = maskRef.current;
      if (!current?.field || !field || field.fieldId !== current.field.id) return;
      const read = readFieldFrame(field, cells, now);
      maskRef.current = read.watch;
      if (read.rebase) latest.current.tracking.rebase();
      if (read.hit) apply(registerHit(current, now));
    });

    // a projector window opened during the run gets the wall as it is now
    const ch = latest.current.channel.current;
    if (ch) {
      const onHello = (event: MessageEvent<SyncMessage>) => {
        if (event.data.type !== "hello") return;
        ch.postMessage({
          type: "coordination",
          frame: JSON.parse(lastFrame.current) as CoordinationFrame | null,
        } satisfies SyncMessage);
      };
      ch.addEventListener("message", onHello);
      t.unlisten = () => ch.removeEventListener("message", onHello);
    }
  }, [apply]);

  const start = useCallback(async () => {
    if (running || pendingStart.current || problems.length) return;
    // created on the click, or the browser keeps it silent
    if (!sounds.current) sounds.current = new CueSounds();
    sounds.current.unlock();
    latest.current.onBeforeStart();
    if (latest.current.tracking.stream) {
      beginRun();
      return;
    }
    // the run begins once the camera is on (see the effect below)
    pendingStart.current = true;
    setStarting(true);
    setNotice(null);
    await latest.current.tracking.start();
  }, [running, problems, beginRun]);

  useEffect(() => {
    if (!pendingStart.current) return;
    if (tracking.stream) beginRun();
    else if (tracking.error || tracking.missing !== null) {
      pendingStart.current = false;
      setStarting(false);
    }
  }, [tracking.stream, tracking.error, tracking.missing, beginRun]);

  // a new size of the person figure while it is up: the camera watches the new box
  useEffect(() => {
    const current = stateRef.current;
    if (current?.phase !== "positioning" || !wall) return;
    const mask = buildPersonMask(camera, outputs, setup, wall.corners);
    personRef.current = mask ? watchPerson(mask, performance.now()) : null;
    tracking.rebase();
    if (current.personInPlace) apply({ state: { ...current, personInPlace: false }, events: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of the figure's size
  }, [setup.personWidthCm, setup.personHeightCm]);

  const stop = useCallback(() => {
    pendingStart.current = false;
    setStarting(false);
    const current = stateRef.current;
    if (current && current.phase !== "finished") apply(stopRun(current));
  }, [apply]);

  const startNow = useCallback(() => {
    const current = stateRef.current;
    if (current?.phase !== "positioning") return;
    personRef.current = null;
    latest.current.tracking.rebase();
    apply(confirmPosition(current, performance.now()));
  }, [apply]);

  // without a camera the run cannot see anything: stop it and keep what it has counted
  useEffect(() => {
    if (running && !tracking.on) {
      stop();
      setNotice(CAMERA_STOPPED);
    }
  }, [running, tracking.on, stop]);

  const reset = useCallback(() => {
    stop();
    finish();
    stateRef.current = null;
    setState(null);
    setNotice(null);
  }, [stop, finish]);

  useEffect(
    () => () => {
      const t = timers.current;
      if (t.clock) clearInterval(t.clock);
      t.unsubscribe?.();
      t.unlisten?.();
      latest.current.channel.current?.postMessage({
        type: "coordination",
        frame: null,
      } satisfies SyncMessage);
      sounds.current?.close();
      sounds.current = null;
    },
    [],
  );

  return {
    settings,
    setSettings,
    state,
    problems,
    running,
    positioning: running && state?.phase === "positioning",
    inPlace: running && state?.phase === "positioning" && state.personInPlace,
    starting,
    notice,
    start,
    stop,
    startNow,
    reset,
  };
}
