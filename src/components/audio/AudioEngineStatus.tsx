import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { AudioStats } from "@/lib/audio-monitor";

type Props = {
  /** null while no sound has been loaded yet: the engine starts with the first one */
  getStats: () => AudioStats | null;
  onReset: () => void;
};

const ago = (ms: number) =>
  ms < 60_000 ? `${Math.round(ms / 1000)} s ago` : `${Math.round(ms / 60_000)} min ago`;

/** Live readout of the audio engine: buffer, dropouts and load. Polls only while shown. */
export function AudioEngineStatus({ getStats, onReset }: Props) {
  const [stats, setStats] = useState<AudioStats | null>(() => getStats());

  useEffect(() => {
    const timer = setInterval(() => setStats(getStats()), 500);
    return () => clearInterval(timer);
  }, [getStats]);

  if (!stats)
    return (
      <p className="text-[11px] text-muted-foreground">
        The audio engine starts when the first sound is added or a show with sound is opened.
      </p>
    );

  const fresh = stats.sinceLastMs !== null && stats.sinceLastMs < 5000;
  return (
    <div className="space-y-2 text-xs">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">Buffer</dt>
        <dd>
          {stats.bufferSamples} samples · {stats.bufferMs.toFixed(0)} ms ·{" "}
          {(stats.sampleRate / 1000).toFixed(1)} kHz
        </dd>
        <dt className="text-muted-foreground">Output latency</dt>
        <dd>{(stats.bufferMs + stats.outputLatencyMs).toFixed(0)} ms in total</dd>
        <dt className="text-muted-foreground">Dropouts</dt>
        <dd
          className={
            fresh ? "font-medium text-destructive" : stats.dropouts ? "" : "text-emerald-500"
          }
        >
          {stats.dropouts}
          {stats.dropouts > 0 &&
            ` · ${stats.lostMs.toFixed(0)} ms lost · last ${ago(stats.sinceLastMs ?? 0)}`}
        </dd>
        <dt className="text-muted-foreground">Audio nodes</dt>
        <dd>{stats.nodes}</dd>
        <dt className="text-muted-foreground">Engine</dt>
        <dd>{stats.state === "running" ? "running" : `${stats.state} (starts on play)`}</dd>
      </dl>
      <Button size="sm" variant="secondary" className="w-full" onClick={onReset}>
        Reset dropout counter
      </Button>
      <p className="text-[11px] text-muted-foreground">
        A dropout is a moment where the computer could not finish the sound in time, heard as a
        click or stutter. For the exact CPU load per buffer, open the developer tools (Ctrl+Shift+I)
        and pick More tools › WebAudio: &quot;Render Capacity&quot; works like the CPU meter in a
        DAW.
      </p>
    </div>
  );
}
