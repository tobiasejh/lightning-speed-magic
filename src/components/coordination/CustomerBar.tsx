import { Ear, RotateCcw, Target, UserRound, ArrowDownToLine, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { CUSTOMER_HEIGHT_CM, type Program } from "@/lib/coordination";
import { PROGRAMS, PROGRAM_ORDER } from "@/lib/programs";

import { clampTo } from "./format";
import { CmField, Choice } from "./parts";
import type { CoordinationRun } from "./useCoordinationRun";

const PROGRAM_ICONS: Record<Program, LucideIcon> = {
  reach: Target,
  squat: ArrowDownToLine,
  sound: Ear,
};

type Props = {
  run: CoordinationRun;
  /** a run is going: the program cannot change */
  locked: boolean;
};

/**
 * The top of the PO's screen, on every tab: which program, and this customer's height. Quick
 * to set before each customer, and never saved.
 */
export function CustomerBar({ run, locked }: Props) {
  const { settings, setSettings, setCustomer, placement, positioning, rules } = run;
  // the customer's size may still change while the figure shows where to stand
  const heightLocked = locked && !positioning;
  const custom = settings.customer.heightCm !== null;
  const Icon = PROGRAM_ICONS[settings.program];

  return (
    <div className="grid gap-4 rounded-xl border border-border bg-card/60 p-4 lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 text-primary" />
          Program
        </div>
        <Choice
          label="Program"
          value={settings.program}
          options={PROGRAM_ORDER.map((program) => ({
            value: program,
            label: PROGRAMS[program].label,
          }))}
          disabled={locked}
          onChange={(program) => setSettings({ program })}
        />
        <p className="text-xs text-muted-foreground">{rules.hint}.</p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <UserRound className="size-4 text-primary" />
            Customer height
          </div>
          <div className="flex items-center gap-2">
            <CmField
              label="Customer height in cm"
              value={placement.heightCm}
              disabled={heightLocked}
              onCommit={(v) =>
                setCustomer({
                  heightCm: Math.round(clampTo(v, CUSTOMER_HEIGHT_CM.min, CUSTOMER_HEIGHT_CM.max)),
                })
              }
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={locked}
              title="Forget this customer's height and result, ready for the next customer"
              onClick={run.reset}
            >
              <RotateCcw className="size-4" /> New customer
            </Button>
          </div>
        </div>
        <Slider
          title="Set the customer's height"
          thumbLabel="Customer height"
          value={[placement.heightCm]}
          min={CUSTOMER_HEIGHT_CM.min}
          max={CUSTOMER_HEIGHT_CM.max}
          step={CUSTOMER_HEIGHT_CM.step}
          disabled={heightLocked}
          onValueChange={([v]) => {
            if (v !== undefined) setCustomer({ heightCm: v });
          }}
        />
        <p className="text-xs text-muted-foreground">
          Figure {placement.heightCm} cm · Hands {placement.handCm.min}-{placement.handCm.max} cm ·
          Feet {placement.footCm.min}-{placement.footCm.max} cm ·{" "}
          {custom ? "this customer, not saved" : "the standard person"}
        </p>
      </div>
    </div>
  );
}
