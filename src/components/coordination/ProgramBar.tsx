import { ArrowDownToLine, Ear, RotateCcw, Target, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Program } from "@/lib/coordination";
import { PROGRAMS, PROGRAM_ORDER } from "@/lib/programs";

import { Choice } from "./parts";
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

/** The top of the PO's screen, on every tab: which program, and the next customer. */
export function ProgramBar({ run, locked }: Props) {
  const { settings, setSettings, rules } = run;
  const Icon = PROGRAM_ICONS[settings.program];

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card/60 p-4">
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
  );
}
