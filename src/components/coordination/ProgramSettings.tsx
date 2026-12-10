import { Volume2 } from "lucide-react";
import type { ComponentType } from "react";

import { LabeledRow } from "@/components/common/LabeledRow";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  DURATION_S,
  FIELD_MS,
  FOOT_LIMITS_CM,
  HAND_LIMITS_CM,
  SIDE_OFFSET_CM,
  SIZES_CM,
  directionsOf,
  formatClock,
  limbsUsed,
  pauseFor,
  sideRange,
  type Difficulty,
  type Direction,
  type DirectionSet,
  type Limbs,
  type Program,
  type Range,
  type SquatLevels,
} from "@/lib/coordination";
import { SOUND_GAP_CM } from "@/lib/pointing";
import { SOUND_COUNT } from "@/lib/sound-test";
import {
  SHOULDER_LIMITS_CM,
  SQUAT_HEIGHT_CM,
  SQUAT_REPS,
  SQUAT_REST_MS,
  SQUAT_SIDE_CM,
} from "@/lib/squat";
import type { CoordinationSetup } from "@/lib/types";

import { seconds } from "./format";
import { Choice, Row } from "./parts";
import type { CoordinationRun } from "./useCoordinationRun";

type PanelProps = { run: CoordinationRun; setup: CoordinationSetup; locked: boolean };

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

const DIRECTION_SETS: { value: DirectionSet; label: string }[] = [
  { value: "two", label: "Left and right" },
  { value: "three", label: "Left, middle and right" },
];

const SQUAT_LEVELS: { value: SquatLevels; label: string }[] = [
  { value: "feet", label: "By the feet" },
  { value: "both", label: "Feet and shoulders" },
];

const DIRECTION_LABELS: Record<Direction, string> = {
  left: "Left",
  middle: "Middle",
  right: "Right",
};

/** Field time to slider position and back: the longest time sits on the left. */
const mirrorFieldMs = (ms: number) => FIELD_MS.max + FIELD_MS.min - ms;

function DifficultyRow({ run, locked, hint }: PanelProps & { hint: string }) {
  return (
    <Row label="Difficulty" hint={hint}>
      <Choice
        label="Difficulty"
        value={run.settings.difficulty}
        options={DIFFICULTIES.map((d) => ({
          value: d.value,
          label: `${d.label} ${SIZES_CM[d.value]} cm`,
        }))}
        disabled={locked}
        onChange={(difficulty) => run.setSettings({ difficulty })}
      />
    </Row>
  );
}

/** A from-to height for the PO to move, with a way back to what the customer's height gives. */
function BandRow({
  label,
  band,
  limits,
  custom,
  locked,
  onChange,
  onReset,
}: {
  label: string;
  band: Range;
  limits: { min: number; max: number; step: number };
  custom: boolean;
  locked: boolean;
  onChange: (band: Range) => void;
  onReset: () => void;
}) {
  return (
    <LabeledRow
      label={label}
      value={`${band.min}–${band.max} cm above the floor`}
      hint={
        custom
          ? "Set by you for this customer. Not saved."
          : "From the customer's height. Move it to suit this customer."
      }
    >
      <div className="flex items-center gap-2">
        <Slider
          title={`Set how low and how high ${label.toLowerCase()} fields may come`}
          thumbLabels={["Lowest", "Highest"]}
          value={[band.min, band.max]}
          min={limits.min}
          max={limits.max}
          step={limits.step}
          minStepsBetweenThumbs={0}
          disabled={locked}
          onValueChange={([lo, hi]) => {
            if (lo !== undefined && hi !== undefined) onChange({ min: lo, max: hi });
          }}
        />
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs"
          disabled={locked || !custom}
          title="Back to what the customer's height gives"
          onClick={onReset}
        >
          Reset
        </Button>
      </div>
    </LabeledRow>
  );
}

function ReachSettings({ run, setup, locked }: PanelProps) {
  const { settings, setSettings, setCustomer, placement } = run;
  const limbs = limbsUsed(settings.limbs);
  const radiusCm = SIZES_CM[settings.difficulty] / 2;
  const sideways = sideRange(setup, radiusCm, settings);
  // the farthest a field can go on this wall, when the PO asks for more
  const sideCapped = !!sideways && sideways.max < settings.sideMaxCm;
  return (
    <>
      <Row label="Limbs">
        <Choice
          label="Limbs"
          value={settings.limbs}
          options={LIMBS}
          disabled={locked}
          onChange={(value) => setSettings({ limbs: value })}
        />
      </Row>
      <DifficultyRow run={run} setup={setup} locked={locked} hint="Field size on the wall" />
      <LabeledRow
        label="Distance to the side"
        value={`${settings.sideMinCm}–${settings.sideMaxCm} cm from the middle`}
        hint={
          sideCapped
            ? `Only up to ${Math.floor(sideways.max)} cm fits on this wall area`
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
            if (lo !== undefined && hi !== undefined) setSettings({ sideMinCm: lo, sideMaxCm: hi });
          }}
        />
      </LabeledRow>
      {limbs.includes("hand") && (
        <BandRow
          label="Hand height"
          band={placement.handCm}
          limits={HAND_LIMITS_CM}
          custom={settings.customer.handCm !== null}
          locked={locked}
          onChange={(handCm) => setCustomer({ handCm })}
          onReset={() => setCustomer({ handCm: null })}
        />
      )}
      {limbs.includes("foot") && (
        <BandRow
          label="Foot height"
          band={placement.footCm}
          limits={FOOT_LIMITS_CM}
          custom={settings.customer.footCm !== null}
          locked={locked}
          onChange={(footCm) => setCustomer({ footCm })}
          onReset={() => setCustomer({ footCm: null })}
        />
      )}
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
      <LabeledRow label="Duration" value={formatClock(settings.durationS * 1000)}>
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
    </>
  );
}

function SquatSettings({ run, setup, locked }: PanelProps) {
  const { settings, setSettings, setCustomer, placement } = run;
  const squat = settings.squat;
  const setSquat = (patch: Partial<typeof squat>) => setSettings({ squat: { ...squat, ...patch } });
  const customShoulder = settings.customer.shoulderCm !== null;
  return (
    <>
      <Row
        label="Fields"
        hint={
          squat.levels === "both"
            ? "By the feet and at shoulder height, mixed by chance"
            : "Only down by the feet"
        }
      >
        <Choice
          label="Where the fields come"
          value={squat.levels}
          options={SQUAT_LEVELS}
          disabled={locked}
          onChange={(levels) => setSquat({ levels })}
        />
      </Row>
      {squat.levels === "both" && (
        <LabeledRow
          label="Shoulder height"
          value={`${placement.shoulderCm} cm above the floor`}
          hint={
            customShoulder
              ? "Set by you for this customer. Not saved."
              : "From the customer's height. Move it to suit this customer."
          }
        >
          <div className="flex items-center gap-2">
            <Slider
              title="Set how high the fields at shoulder height come"
              thumbLabel="Shoulder height"
              value={[placement.shoulderCm]}
              min={SHOULDER_LIMITS_CM.min}
              max={SHOULDER_LIMITS_CM.max}
              step={SHOULDER_LIMITS_CM.step}
              disabled={locked}
              onValueChange={([v]) => {
                if (v !== undefined) setCustomer({ shoulderCm: v });
              }}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              disabled={locked || !customShoulder}
              title="Back to what the customer's height gives"
              onClick={() => setCustomer({ shoulderCm: null })}
            >
              Reset
            </Button>
          </div>
        </LabeledRow>
      )}
      <DifficultyRow run={run} setup={setup} locked={locked} hint="Size of the blue field" />
      <LabeledRow label="Squats" value={String(squat.reps)}>
        <Slider
          title="Set how many squats the run has"
          thumbLabel="Squats"
          value={[squat.reps]}
          min={SQUAT_REPS.min}
          max={SQUAT_REPS.max}
          step={SQUAT_REPS.step}
          disabled={locked}
          onValueChange={([v]) => {
            if (v !== undefined) setSquat({ reps: v });
          }}
        />
      </LabeledRow>
      <LabeledRow
        label="Field height"
        value={`${squat.heightCm} cm above the floor`}
        hint="The middle of the field. Lower is a deeper squat."
      >
        <Slider
          title="Set how high above the floor the middle of the field is"
          thumbLabel="Field height"
          value={[squat.heightCm]}
          min={SQUAT_HEIGHT_CM.min}
          max={SQUAT_HEIGHT_CM.max}
          step={SQUAT_HEIGHT_CM.step}
          disabled={locked}
          onValueChange={([v]) => {
            if (v !== undefined) setSquat({ heightCm: v });
          }}
        />
      </LabeledRow>
      <LabeledRow
        label="Distance from the middle"
        value={
          squat.sideCm === 0 ? "Between the feet" : `${squat.sideCm} cm, left and right in turn`
        }
        hint="0 is between the feet. Beside the feet the legs are less in the way of the camera."
      >
        <Slider
          title="Set how far from the middle the field comes"
          thumbLabel="Distance from the middle"
          value={[squat.sideCm]}
          min={SQUAT_SIDE_CM.min}
          max={SQUAT_SIDE_CM.max}
          step={SQUAT_SIDE_CM.step}
          disabled={locked}
          onValueChange={([v]) => {
            if (v !== undefined) setSquat({ sideCm: v });
          }}
        />
      </LabeledRow>
      <LabeledRow
        label="Time to stand up"
        value={seconds(squat.restMs)}
        hint="Before the next field comes. The field itself has no time limit."
      >
        <Slider
          title="Set the time to stand up before the next field"
          thumbLabel="Time to stand up"
          value={[squat.restMs]}
          min={SQUAT_REST_MS.min}
          max={SQUAT_REST_MS.max}
          step={SQUAT_REST_MS.step}
          disabled={locked}
          onValueChange={([v]) => {
            if (v !== undefined) setSquat({ restMs: v });
          }}
        />
      </LabeledRow>
    </>
  );
}

/**
 * Whether the customer sits, and how far from the body the Left, Right and Up fields are.
 * They may still change while the figure is up, so the PO can fit the fields to the customer
 * in place before Start.
 */
export function SoundBodyControls({ run, locked }: { run: CoordinationRun; locked: boolean }) {
  const { settings, setSettings, positioning } = run;
  const sound = settings.sound;
  const disabled = locked && !positioning;
  return (
    <>
      <Row
        label="Customer sits"
        hint="On a chair on the person figure: the fields follow a seated body, lower down"
      >
        <Switch
          checked={sound.sitting}
          disabled={disabled}
          aria-label="Customer sits"
          onCheckedChange={(sitting) => setSettings({ sound: { ...settings.sound, sitting } })}
        />
      </Row>
      <LabeledRow
        label="Distance from the body"
        value={`${sound.gapCm} cm`}
        hint="Moves the Left and Right fields out to the side and the Up field higher. Can be changed while the customer is on the figure, before Start."
      >
        <Slider
          title="Set how far from the person the fields are"
          thumbLabel="Distance from the body"
          value={[sound.gapCm]}
          min={SOUND_GAP_CM.min}
          max={SOUND_GAP_CM.max}
          step={SOUND_GAP_CM.step}
          disabled={disabled}
          onValueChange={([v]) => {
            if (v !== undefined) setSettings({ sound: { ...settings.sound, gapCm: v } });
          }}
        />
      </LabeledRow>
    </>
  );
}

function SoundSettings({ run, locked }: PanelProps) {
  const { settings, setSettings } = run;
  const sound = settings.sound;
  return (
    <>
      <Row label="Directions" hint="Where the sounds may come from">
        <Choice
          label="Directions"
          value={sound.directions}
          options={DIRECTION_SETS}
          disabled={locked}
          onChange={(directions) => setSettings({ sound: { ...sound, directions } })}
        />
      </Row>
      <LabeledRow label="Sounds" value={String(sound.count)}>
        <Slider
          title="Set how many sounds the test has"
          thumbLabel="Sounds"
          value={[sound.count]}
          min={SOUND_COUNT.min}
          max={SOUND_COUNT.max}
          step={SOUND_COUNT.step}
          disabled={locked}
          onValueChange={([v]) => {
            if (v !== undefined) setSettings({ sound: { ...sound, count: v } });
          }}
        />
      </LabeledRow>
      <SoundBodyControls run={run} locked={locked} />
      <Row
        label="Test the speakers"
        hint="Use two speakers to the left and right of the customer, or headphones. The camera sees the arm: out to the left, out to the right, or up for the middle."
      >
        <div className="flex gap-1">
          {directionsOf(sound.directions).map((direction) => (
            <Button
              key={direction}
              size="sm"
              variant="secondary"
              disabled={locked}
              title={`Play the sound from the ${direction}`}
              onClick={() => run.testSound(direction)}
            >
              <Volume2 className="size-4" /> {DIRECTION_LABELS[direction]}
            </Button>
          ))}
        </div>
      </Row>
    </>
  );
}

/** The settings of each program: the part of the Settings tab that differs. */
const PANELS: Record<Program, ComponentType<PanelProps>> = {
  reach: ReachSettings,
  squat: SquatSettings,
  sound: SoundSettings,
};

/** The chosen program's own settings. */
export function ProgramSettings(props: PanelProps) {
  const Panel = PANELS[props.run.settings.program];
  return <Panel {...props} />;
}
