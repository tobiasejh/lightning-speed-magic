import { Save, UserRound } from "lucide-react";

import { LabeledRow } from "@/components/common/LabeledRow";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { CUSTOMER_HEIGHT_CM } from "@/lib/coordination";
import { PERSON_SIZE_CM, type CoordinationSetup } from "@/lib/types";

import { clampTo } from "./format";
import { CmField, Row } from "./parts";
import type { CoordinationRun } from "./useCoordinationRun";

type Props = {
  run: CoordinationRun;
  /** the setup saved with the show: the standard person */
  savedSetup: CoordinationSetup;
  onSetup: (patch: Partial<CoordinationSetup>) => void;
  /** a run is going */
  locked: boolean;
};

/**
 * The person on the wall in one place: this customer's height (never saved) and the figure's
 * width. The height starts at the show's standard person, which "Save as standard" changes.
 */
export function PersonSettings({ run, savedSetup, onSetup, locked }: Props) {
  const { settings, setCustomer, placement, positioning } = run;
  // the person may still change while the figure shows where to stand
  const disabled = locked && !positioning;
  const custom = settings.customer.heightCm !== null;
  const setHeight = (cm: number) =>
    setCustomer({
      heightCm: Math.round(clampTo(cm, CUSTOMER_HEIGHT_CM.min, CUSTOMER_HEIGHT_CM.max)),
    });

  return (
    <div className="space-y-3 border-t border-border pt-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <UserRound className="size-4 text-primary" />
        Person
      </p>
      <Row
        label="Height"
        hint={`Figure ${placement.heightCm} cm · Hands ${placement.handCm.min}-${placement.handCm.max} cm · Feet ${placement.footCm.min}-${placement.footCm.max} cm · ${custom ? "this customer, not saved" : "the standard person"}`}
      >
        <div className="flex items-center gap-2">
          <CmField
            label="Customer height in cm"
            value={placement.heightCm}
            disabled={disabled}
            onCommit={setHeight}
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={disabled || !custom}
            title="Use this height and width as the standard person for the show"
            onClick={() => {
              onSetup({ personHeightCm: placement.heightCm, personWidthCm: placement.widthCm });
              setCustomer({ heightCm: null });
            }}
          >
            <Save className="size-4" /> Save as standard
          </Button>
        </div>
      </Row>
      <Slider
        title="Set the customer's height"
        thumbLabel="Customer height"
        value={[placement.heightCm]}
        min={CUSTOMER_HEIGHT_CM.min}
        max={CUSTOMER_HEIGHT_CM.max}
        step={CUSTOMER_HEIGHT_CM.step}
        disabled={disabled}
        onValueChange={([v]) => {
          if (v !== undefined) setHeight(v);
        }}
      />
      <LabeledRow
        label="Width"
        value={`${placement.widthCm} cm`}
        hint="The person on the wall and the box the camera watches. Saved with the show."
      >
        <Slider
          title="Set how wide the person on the wall is"
          thumbLabel="Person width"
          value={[placement.widthCm]}
          min={PERSON_SIZE_CM.width.min}
          max={PERSON_SIZE_CM.width.max}
          step={PERSON_SIZE_CM.width.step}
          disabled={disabled}
          onValueChange={([v]) => {
            if (v === undefined) return;
            // saved for the standard height, so this customer's figure gets exactly this width
            const standard = Math.round((v * savedSetup.personHeightCm) / placement.heightCm);
            onSetup({
              personWidthCm: clampTo(standard, PERSON_SIZE_CM.width.min, PERSON_SIZE_CM.width.max),
            });
          }}
        />
      </LabeledRow>
    </div>
  );
}
