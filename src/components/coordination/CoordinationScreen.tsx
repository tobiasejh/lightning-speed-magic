import {
  Box,
  Crosshair,
  PersonStanding,
  Play,
  Plus,
  RotateCcw,
  Settings as SettingsIcon,
  Sparkles,
  Square,
  TriangleAlert,
  Trophy,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { LabeledRow } from "@/components/common/LabeledRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  DURATION_S,
  FIELD_MS,
  SIZES_CM,
  centerFor,
  formatResult,
  heightRange,
  pauseFor,
  SIDE_OFFSET_CM,
  sideRange,
  sideZones,
  type Difficulty,
  type Limb,
  type Limbs,
} from "@/lib/coordination";
import type { CameraTracking } from "@/components/sensing/useCameraTracking";
import {
  PERSON_SIZE_CM,
  type CameraConfig,
  type CoordinationSetup,
  type OutputScreen,
  type Surface,
} from "@/lib/types";

import { CameraFieldView } from "./CameraFieldView";
import type { CoordinationRun } from "./useCoordinationRun";
import { WallDiagram } from "./WallDiagram";

type Props = {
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

const LIMBS: { value: Limbs; label: string }[] = [
  { value: "hands", label: "Hands" },
  { value: "feet", label: "Feet" },
  { value: "both", label: "Both" },
];

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "normal", label: "Normal" },
  { value: "hard", label: "Hard" },
];

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Field time to slider position and back: the longest time sits on the left. */
const mirrorFieldMs = (ms: number) => FIELD_MS.max + FIELD_MS.min - ms;

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card/60 p-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Icon className="size-5 text-primary" />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-sm">
        {label}
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

/** A group of buttons where one is chosen. */
function Choice<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <Button
          key={option.value}
          size="sm"
          role="radio"
          aria-checked={option.value === value}
          variant={option.value === value ? "default" : "secondary"}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

/** A number in cm that is only taken over when the PO leaves the box, so typing is not cut off. */
function CmField({
  value,
  onCommit,
  disabled,
  label,
}: {
  value: number;
  onCommit: (value: number) => void;
  disabled: boolean;
  label: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number(draft.replace(",", "."));
    if (Number.isFinite(parsed)) onCommit(parsed);
    else setDraft(String(value));
  };
  return (
    <div className="flex items-center gap-2">
      <Input
        className="h-8 w-24 text-right tabular-nums"
        inputMode="decimal"
        aria-label={label}
        value={draft}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
      />
      <span className="text-xs text-muted-foreground">cm</span>
    </div>
  );
}

type Tab = "setup" | "settings" | "run";

const TABS: { value: Tab; label: string; icon: LucideIcon }[] = [
  { value: "setup", label: "Setup", icon: Box },
  { value: "settings", label: "Settings", icon: SettingsIcon },
  { value: "run", label: "Run", icon: Play },
];

/** The drawing of the wall, in a dark panel of its own. */
function DiagramPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-center rounded-xl border border-border bg-background/70 p-4">
      {children}
    </div>
  );
}

/** The PO's screen for the coordination program: setup, settings, the run and the result. */
export function CoordinationScreen({
  setup,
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
  const { inPlace } = run;
  const wall = surfaces.find((surface) => surface.id === setup.wallSurfaceId) ?? null;
  const locked = running || starting;
  const finished = state?.phase === "finished";
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  const [tab, setTab] = useState<Tab>("setup");

  // a run is followed on the Run tab, wherever it was started from
  useEffect(() => {
    if (locked) setTab("run");
  }, [locked]);

  const limbs: Limb[] =
    settings.limbs === "hands" ? ["hand"] : settings.limbs === "feet" ? ["foot"] : ["hand", "foot"];

  // one example field per limb in the chosen size: hands to the left, feet to the right
  const radiusCm = SIZES_CM[settings.difficulty] / 2;
  const sideways = sideRange(setup, radiusCm, settings);
  const zones = sideZones(setup, radiusCm, settings);
  // the farthest a field can go on this wall, when the PO asks for more
  const sideCapped = !!sideways && sideways.max < settings.sideMaxCm;
  const examples = limbs.flatMap((limb) => {
    const heights = heightRange(limb, setup, radiusCm);
    if (!sideways || !heights) return [];
    const offset = limb === "hand" ? -sideways.min : sideways.min;
    return [
      { xCm: setup.widthCm / 2 + offset, yCm: (heights.min + heights.max) / 2, radiusCm, limb },
    ];
  });

  // what the projector shows right now, or the person figure before a run
  const liveCenter = centerFor(state, setup);
  const liveFields = state?.field ? [state.field] : [];

  return (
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
            Lay one surface exactly over a measured rectangle on the wall, from the floor up if feet
            are used. "Add wall surface" covers the projector's whole picture, so width and height
            are the size of the whole picture on the wall. Saved with this show. Nothing about the
            customer is saved.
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
              onCommit={(v) => onSetup({ widthCm: clamp(v, 50, 1000) })}
            />
          </Row>
          <Row label="Height">
            <CmField
              label="Height of the wall area in cm"
              value={setup.heightCm}
              disabled={locked}
              onCommit={(v) => onSetup({ heightCm: clamp(v, 50, 1000) })}
            />
          </Row>
          <Row label="Above the floor" hint="From the floor to the bottom edge of the wall area">
            <CmField
              label="Distance from the floor to the wall area in cm"
              value={setup.bottomAboveFloorCm}
              disabled={locked}
              onCommit={(v) => onSetup({ bottomAboveFloorCm: clamp(v, 0, 300) })}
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
        </Section>
        <DiagramPanel>
          <WallDiagram setup={setup} className="max-h-[26rem] w-full" />
        </DiagramPanel>
      </TabsContent>

      <TabsContent value="settings" className="mt-0 grid gap-4 lg:grid-cols-2">
        <Section title="Settings" icon={SettingsIcon}>
          <Row label="Limbs">
            <Choice
              label="Limbs"
              value={settings.limbs}
              options={LIMBS}
              disabled={locked}
              onChange={(limbs) => setSettings({ limbs })}
            />
          </Row>
          <Row label="Difficulty" hint="Field size on the wall">
            <Choice
              label="Difficulty"
              value={settings.difficulty}
              options={DIFFICULTIES.map((d) => ({
                value: d.value,
                label: `${d.label} ${SIZES_CM[d.value]} cm`,
              }))}
              disabled={locked}
              onChange={(difficulty) => setSettings({ difficulty })}
            />
          </Row>
          <LabeledRow
            label="Distance to the side"
            value={`${settings.sideMinCm}–${settings.sideMaxCm} cm from the middle`}
            hint={
              sideCapped
                ? `Only up to ${Math.floor(sideways!.max)} cm fits on this wall area`
                : "How close to and how far from the middle the fields come"
            }
          >
            <Slider
              title="Set how close to and how far from the middle the fields may come"
              thumbLabels={["Closest to the middle", "Farthest from the middle"]}
              value={[settings.sideMinCm, settings.sideMaxCm]}
              min={SIDE_OFFSET_CM.min}
              max={SIDE_OFFSET_CM.max}
              step={SIDE_OFFSET_CM.step}
              minStepsBetweenThumbs={0}
              disabled={locked}
              onValueChange={([lo, hi]) => {
                if (lo !== undefined && hi !== undefined)
                  setSettings({ sideMinCm: lo, sideMaxCm: hi });
              }}
            />
          </LabeledRow>
          <LabeledRow
            label="Speed"
            value={`${seconds(settings.fieldMs)} per field · ${seconds(pauseFor(settings.fieldMs))} pause`}
            hint="Slow to the left, fast to the right"
          >
            <Slider
              title="Set how long a field stays up; the pause before the next follows"
              thumbLabel="Speed"
              // Slow (a long time per field) on the left, fast on the right. The value is
              // mirrored rather than the slider inverted, so it fills from the left like the others.
              value={[mirrorFieldMs(settings.fieldMs)]}
              min={FIELD_MS.min}
              max={FIELD_MS.max}
              step={FIELD_MS.step}
              disabled={locked}
              onValueChange={([v]) => {
                if (v !== undefined) setSettings({ fieldMs: mirrorFieldMs(v) });
              }}
            />
          </LabeledRow>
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
          <LabeledRow label="Duration" value={clock(settings.durationS * 1000)}>
            <Slider
              title="Set how long the whole run lasts"
              thumbLabel="Duration"
              value={[settings.durationS]}
              min={DURATION_S.min}
              max={DURATION_S.max}
              step={DURATION_S.step}
              disabled={locked}
              onValueChange={([v = settings.durationS]) => setSettings({ durationS: v })}
            />
          </LabeledRow>
        </Section>
        <DiagramPanel>
          <WallDiagram
            setup={setup}
            bands={limbs}
            zones={zones}
            fields={examples}
            center={settings.dualTask ? { kind: "digit", value: 7 } : null}
            className="max-h-[26rem] w-full"
          />
        </DiagramPanel>
      </TabsContent>

      <TabsContent value="run" className="mt-0 grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Section title="Run" icon={Play}>
            <div className="flex flex-wrap items-center gap-3">
              {positioning ? (
                <>
                  <Button
                    title="Start the run: the fields begin and the time counts"
                    onClick={run.startNow}
                  >
                    <Play className="size-4" /> Start
                  </Button>
                  <Button variant="secondary" onClick={run.stop}>
                    <Square className="size-4" /> Cancel
                  </Button>
                </>
              ) : locked ? (
                <Button variant="destructive" onClick={run.stop}>
                  <Square className="size-4" /> Stop
                </Button>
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
                  {clock(state.endsAt - performance.now())}
                </span>
              )}
              {starting && (
                <span className="text-sm text-muted-foreground">Turning the camera on…</span>
              )}
            </div>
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
                  Waiting for the customer to stand on the person on the wall. It stays up until you
                  press Start.
                </p>
              ))}
            {running && !positioning && state && (
              <p className="text-sm tabular-nums">{formatResult(state.tally, state)}</p>
            )}
            <p className="text-xs text-muted-foreground">
              Watch that the customer keeps looking straight ahead.
            </p>
          </Section>

          <Section title="What the camera sees" icon={Video}>
            <CameraFieldView
              tracking={tracking}
              camera={camera}
              outputs={outputs}
              setup={setup}
              wall={wall}
              bands={limbs}
              zones={zones}
              field={state?.field ?? null}
              person={positioning}
              personInPlace={inPlace}
            />
            <LabeledRow
              label="Person width"
              value={`${setup.personWidthCm} cm`}
              hint="The person on the wall and the box the camera watches"
            >
              <Slider
                title="Set how wide the person on the wall is"
                thumbLabel="Person width"
                value={[setup.personWidthCm]}
                min={PERSON_SIZE_CM.width.min}
                max={PERSON_SIZE_CM.width.max}
                step={PERSON_SIZE_CM.width.step}
                disabled={running && !positioning}
                onValueChange={([v]) => {
                  if (v !== undefined) onSetup({ personWidthCm: v });
                }}
              />
            </LabeledRow>
            <LabeledRow label="Person height" value={`${setup.personHeightCm} cm`}>
              <Slider
                title="Set how tall the person on the wall is, from the floor"
                thumbLabel="Person height"
                value={[setup.personHeightCm]}
                min={PERSON_SIZE_CM.height.min}
                max={PERSON_SIZE_CM.height.max}
                step={PERSON_SIZE_CM.height.step}
                disabled={running && !positioning}
                onValueChange={([v]) => {
                  if (v !== undefined) onSetup({ personHeightCm: v });
                }}
              />
            </LabeledRow>
          </Section>

          {finished && state && (
            <Section title="Result" icon={Trophy}>
              <p className="text-3xl font-semibold tabular-nums">
                {formatResult(state.tally, state)}
              </p>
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
  );
}
