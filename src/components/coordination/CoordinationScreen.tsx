import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Box,
  Crosshair,
  PersonStanding,
  Play,
  Plus,
  RotateCcw,
  Settings as SettingsIcon,
  SkipForward,
  Sparkles,
  Square,
  TriangleAlert,
  Trophy,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { LabeledRow } from "@/components/common/LabeledRow";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { centerFor, type Direction } from "@/lib/coordination";
import { PROGRAMS } from "@/lib/programs";
import type { CameraTracking } from "@/components/sensing/useCameraTracking";
import {
  PERSON_SIZE_CM,
  type CameraConfig,
  type CoordinationSetup,
  type OutputScreen,
  type Surface,
} from "@/lib/types";

import { CameraFieldView } from "./CameraFieldView";
import { CustomerBar } from "./CustomerBar";
import { clampTo } from "./format";
import { CmField, DiagramPanel, Row, Section } from "./parts";
import { ProgramSettings } from "./ProgramSettings";
import type { CoordinationRun } from "./useCoordinationRun";
import { WallDiagram } from "./WallDiagram";

type Props = {
  /** the setup saved with the show; the standard person is edited here */
  setup: CoordinationSetup;
  onSetup: (patch: Partial<CoordinationSetup>) => void;
  surfaces: Surface[];
  run: CoordinationRun;
  cameraOn: boolean;
  cameraCalibrated: boolean;
  onCalibrate: () => void;
  /** the camera and projectors, for the picture with the fields in it */
  tracking: CameraTracking;
  camera: CameraConfig;
  outputs: OutputScreen[];
  /** adds a surface over the projector's whole picture and uses it as the wall area */
  onAddWallSurface: () => void;
  /** opens a new show with the wall surface and setup ready */
  onNewShow: () => void;
};

type Tab = "setup" | "settings" | "run";

const TABS: { value: Tab; label: string; icon: LucideIcon }[] = [
  { value: "setup", label: "Setup", icon: Box },
  { value: "settings", label: "Settings", icon: SettingsIcon },
  { value: "run", label: "Run", icon: Play },
];

const ANSWERS: {
  direction: Direction;
  label: string;
  key: string;
  glyph: string;
  icon: LucideIcon;
}[] = [
  { direction: "left", label: "Left", key: "ArrowLeft", glyph: "←", icon: ArrowLeft },
  { direction: "middle", label: "Middle", key: "ArrowDown", glyph: "↓", icon: ArrowDown },
  { direction: "right", label: "Right", key: "ArrowRight", glyph: "→", icon: ArrowRight },
];

/** The PO's screen for the programs: setup, settings, the run and the result. */
export function CoordinationScreen({
  setup: savedSetup,
  onSetup,
  surfaces,
  run,
  cameraOn,
  cameraCalibrated,
  onCalibrate,
  tracking,
  camera,
  outputs,
  onAddWallSurface,
  onNewShow,
}: Props) {
  const { settings, setSettings, state, problems, running, positioning, starting, notice } = run;
  const { inPlace, rules, placement } = run;
  // the setup with this customer's figure: what the wall and the drawings show
  const setup = run.runSetup;
  const wall = surfaces.find((surface) => surface.id === setup.wallSurfaceId) ?? null;
  const locked = running || starting;
  const finished = state?.phase === "finished";
  // a finished run is read with the rules it ran with, even if the PO picks another program
  const runRules = state ? PROGRAMS[state.program] : rules;
  // Annika can start straight away when everything is ready
  const [tab, setTab] = useState<Tab>(() => (problems.length ? "setup" : "run"));

  // a run is followed on the Run tab, wherever it was started from
  useEffect(() => {
    if (locked) setTab("run");
  }, [locked]);

  const examples = rules.examples(setup, settings, placement);
  const bands = rules.bands(settings, placement);
  const zones = rules.zones(setup, settings);

  // what the projector shows right now, or the person figure before a run
  const liveCenter = centerFor(state, setup);
  const liveFields = state?.field ? [state.field] : [];

  const answering = running && !positioning && state?.program === "sound";
  const waiting = answering && !!state?.cue;
  const directions = state?.directions;
  const answers = useMemo(
    () => ANSWERS.filter((a) => directions?.includes(a.direction)),
    [directions],
  );
  const { answer } = run;

  // the arrow keys answer for the sound test, so the PO can keep their eyes on the customer
  useEffect(() => {
    if (!answering) return;
    const onKey = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable='true']")) return;
      const match = answers.find((a) => a.key === event.key);
      if (!match) return;
      event.preventDefault();
      answer(match.direction);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answering, answers, answer]);

  return (
    <div className="space-y-4">
      <CustomerBar run={run} locked={locked} />

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-2 rounded-xl border border-border bg-card/60 p-1.5">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="relative h-12 gap-2 rounded-lg border border-transparent text-base text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-primary/15 data-[state=active]:text-foreground data-[state=active]:shadow-[0_0_24px_-6px_var(--color-primary)]"
            >
              <Icon className="size-5" />
              {label}
              {value === "run" && !locked && problems.length > 0 && (
                <span
                  className="absolute right-3 top-3 size-2 rounded-full bg-destructive"
                  title="Start is not possible yet"
                />
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="setup" className="mt-0 grid gap-4 lg:grid-cols-2">
          <Section title="Setup" icon={Box}>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 p-3">
              <p className="text-xs text-muted-foreground">
                A new show with the wall surface and setup ready. Keeps this show's camera
                calibration.
              </p>
              <Button size="sm" disabled={locked} onClick={onNewShow}>
                <Sparkles className="size-4" /> New coordination show
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Lay one surface exactly over a measured rectangle on the wall, from the floor up if
              feet are used. "Add wall surface" covers the projector's whole picture, so width and
              height are the size of the whole picture on the wall. Saved with this show. Nothing
              about the customer is saved.
            </p>
            <Row label="Wall area" hint="The surface that covers the measured rectangle">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={setup.wallSurfaceId ?? ""}
                  onValueChange={(id) => onSetup({ wallSurfaceId: id })}
                  disabled={locked}
                >
                  <SelectTrigger className="h-8 w-48" aria-label="Wall area surface">
                    <SelectValue placeholder="Choose a surface" />
                  </SelectTrigger>
                  <SelectContent>
                    {surfaces.map((surface) => (
                      <SelectItem key={surface.id} value={surface.id}>
                        {surface.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={locked}
                  title="Add a surface over the projector's whole picture and use it as the wall area"
                  onClick={onAddWallSurface}
                >
                  <Plus className="size-4" /> Add wall surface
                </Button>
              </div>
            </Row>
            <Row label="Width">
              <CmField
                label="Width of the wall area in cm"
                value={setup.widthCm}
                disabled={locked}
                onCommit={(v) => onSetup({ widthCm: clampTo(v, 50, 1000) })}
              />
            </Row>
            <Row label="Height">
              <CmField
                label="Height of the wall area in cm"
                value={setup.heightCm}
                disabled={locked}
                onCommit={(v) => onSetup({ heightCm: clampTo(v, 50, 1000) })}
              />
            </Row>
            <Row label="Above the floor" hint="From the floor to the bottom edge of the wall area">
              <CmField
                label="Distance from the floor to the wall area in cm"
                value={setup.bottomAboveFloorCm}
                disabled={locked}
                onCommit={(v) => onSetup({ bottomAboveFloorCm: clampTo(v, 0, 300) })}
              />
            </Row>
            <Row
              label="Camera"
              hint={`${cameraOn ? "On" : "Off"} · ${cameraCalibrated ? "calibrated" : "not calibrated"}`}
            >
              <Button
                size="sm"
                variant="secondary"
                // calibrating needs the live picture, as in the Camera section
                disabled={locked || !cameraOn}
                title={
                  cameraOn
                    ? "Mark where the projected picture is in the camera image"
                    : "Turn the camera on in the Camera section to calibrate"
                }
                onClick={onCalibrate}
              >
                <Crosshair className="size-4" />
                {cameraCalibrated ? "Recalibrate camera" : "Calibrate camera"}
              </Button>
            </Row>
            <div className="space-y-3 border-t border-border pt-3">
              <p className="text-sm">
                Standard person
                <span className="block text-xs text-muted-foreground">
                  Used when no customer height is set. Saved with the show.
                </span>
              </p>
              <LabeledRow
                label="Width"
                value={`${savedSetup.personWidthCm} cm`}
                hint="The person on the wall and the box the camera watches"
              >
                <Slider
                  title="Set how wide the standard person on the wall is"
                  thumbLabel="Standard person width"
                  value={[savedSetup.personWidthCm]}
                  min={PERSON_SIZE_CM.width.min}
                  max={PERSON_SIZE_CM.width.max}
                  step={PERSON_SIZE_CM.width.step}
                  disabled={locked}
                  onValueChange={([v]) => {
                    if (v !== undefined) onSetup({ personWidthCm: v });
                  }}
                />
              </LabeledRow>
              <LabeledRow label="Height" value={`${savedSetup.personHeightCm} cm`}>
                <Slider
                  title="Set how tall the standard person on the wall is, from the floor"
                  thumbLabel="Standard person height"
                  value={[savedSetup.personHeightCm]}
                  min={PERSON_SIZE_CM.height.min}
                  max={PERSON_SIZE_CM.height.max}
                  step={PERSON_SIZE_CM.height.step}
                  disabled={locked}
                  onValueChange={([v]) => {
                    if (v !== undefined) onSetup({ personHeightCm: v });
                  }}
                />
              </LabeledRow>
            </div>
          </Section>
          <DiagramPanel>
            <WallDiagram setup={setup} className="max-h-[26rem] w-full" />
          </DiagramPanel>
        </TabsContent>

        <TabsContent value="settings" className="mt-0 grid gap-4 lg:grid-cols-2">
          <Section title={`Settings · ${rules.label}`} icon={SettingsIcon}>
            <ProgramSettings run={run} setup={setup} locked={locked} />
            <Row
              label="Dual task"
              hint="Shows a number at the top of the wall that the customer says out loud"
            >
              <Switch
                checked={settings.dualTask}
                disabled={locked}
                aria-label="Dual task"
                onCheckedChange={(dualTask) => setSettings({ dualTask })}
              />
            </Row>
          </Section>
          <DiagramPanel>
            <WallDiagram
              setup={setup}
              bands={bands}
              zones={zones}
              fields={examples}
              center={settings.dualTask ? { kind: "digit", value: 7 } : null}
              className="max-h-[26rem] w-full"
            />
          </DiagramPanel>
        </TabsContent>

        <TabsContent value="run" className="mt-0 grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <Section title={`Run · ${runRules.label}`} icon={Play}>
              <div className="flex flex-wrap items-center gap-3">
                {positioning ? (
                  <>
                    <Button title="Start the run: the program begins" onClick={run.startNow}>
                      <Play className="size-4" /> Start
                    </Button>
                    <Button variant="secondary" onClick={run.stop}>
                      <Square className="size-4" /> Cancel
                    </Button>
                  </>
                ) : locked ? (
                  <>
                    <Button variant="destructive" onClick={run.stop}>
                      <Square className="size-4" /> Stop
                    </Button>
                    {state?.program === "squat" && (
                      <Button
                        variant="secondary"
                        disabled={!state.field}
                        title="The customer could not reach it: counts as not reached"
                        onClick={run.skip}
                      >
                        <SkipForward className="size-4" /> Skip
                      </Button>
                    )}
                  </>
                ) : (
                  <Button
                    disabled={problems.length > 0}
                    title="Project the person figure that shows the customer where to stand"
                    onClick={() => void run.start()}
                  >
                    <PersonStanding className="size-4" /> Show where to stand
                  </Button>
                )}
                {running && !positioning && state && (
                  <span className="text-2xl font-semibold tabular-nums">
                    {runRules.progress(state, performance.now())}
                  </span>
                )}
                {starting && (
                  <span className="text-sm text-muted-foreground">Turning the camera on…</span>
                )}
              </div>

              {answering && (
                <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/10 p-3">
                  <p className="text-sm font-medium">
                    {waiting ? "Where did the customer point?" : "Listen…"}
                  </p>
                  <div
                    className="grid gap-2"
                    style={{ gridTemplateColumns: `repeat(${answers.length}, minmax(0, 1fr))` }}
                  >
                    {answers.map(({ direction, label, icon: Icon }) => (
                      <Button
                        key={direction}
                        className="h-14 text-base"
                        disabled={!waiting}
                        onClick={() => run.answer(direction)}
                      >
                        <Icon className="size-5" /> {label}
                      </Button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Keys: {answers.map((a) => a.glyph).join(" ")}
                  </p>
                </div>
              )}

              {!locked && problems.length > 0 && (
                <ul className="space-y-1 text-xs text-destructive">
                  {problems.map((problem) => (
                    <li key={problem} className="flex items-start gap-2">
                      <TriangleAlert className="size-4 shrink-0" />
                      {problem}
                    </li>
                  ))}
                </ul>
              )}
              {notice && <p className="text-xs text-destructive">{notice}</p>}
              {positioning &&
                (inPlace ? (
                  <p className="text-sm font-medium text-primary">
                    The camera sees the customer on the person. Press Start when they are ready.
                  </p>
                ) : (
                  <p className="text-sm">
                    Waiting for the customer to stand on the person on the wall. It stays up until
                    you press Start.
                  </p>
                ))}
              {running && !positioning && state && (
                <p className="text-sm tabular-nums">{runRules.result(state)}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {settings.program === "sound"
                  ? "Press the direction the customer points to. Nothing is said about right or wrong."
                  : settings.program === "squat"
                    ? "No time limit: the field stays until it is reached. Skip it if the customer cannot reach it."
                    : "Watch that the customer keeps looking straight ahead."}
              </p>
            </Section>

            {rules.needsCamera && (
              <Section title="What the camera sees" icon={Video}>
                <CameraFieldView
                  tracking={tracking}
                  camera={camera}
                  outputs={outputs}
                  setup={setup}
                  wall={wall}
                  bands={bands}
                  zones={zones}
                  field={state?.field ?? null}
                  person={positioning}
                  personInPlace={inPlace}
                />
              </Section>
            )}

            {finished && state && (
              <Section title="Result" icon={Trophy}>
                <p className="text-3xl font-semibold tabular-nums">{runRules.result(state)}</p>
                <p className="text-xs text-muted-foreground">
                  The result is not saved. Note it in your own system before the next customer.
                </p>
                <Button variant="secondary" onClick={run.reset}>
                  <RotateCcw className="size-4" /> New customer
                </Button>
              </Section>
            )}
          </div>
          <DiagramPanel>
            <WallDiagram
              setup={setup}
              fields={liveFields}
              center={liveCenter}
              className="max-h-[26rem] w-full"
            />
          </DiagramPanel>
        </TabsContent>
      </Tabs>
    </div>
  );
}
