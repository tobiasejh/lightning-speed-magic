import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BUFFER_SIZES,
  loadBufferSize,
  saveBufferSize,
  type AudioStats,
  type BufferSize,
} from "@/lib/audio-monitor";

type Props = {
  /** null while no sound has been loaded yet: the engine starts with the first one */
  getStats: () => AudioStats | null;
  onReset: () => void;
  /** saves the show and opens it again, so the audio engine starts with the new buffer */
  onRestart: () => Promise<void>;
  /** the show is playing: restarting the audio now would cut it off */
  busy: boolean;
};

const ago = (ms: number) =>
  ms < 60_000 ? `${Math.round(ms / 1000)} s ago` : `${Math.round(ms / 60_000)} min ago`;

/** Live readout of the audio engine and its buffer size setting. Polls only while shown. */
export function AudioEngineStatus({ getStats, onReset, onRestart, busy }: Props) {
  const [stats, setStats] = useState<AudioStats | null>(() => getStats());
  const [choice, setChoice] = useState<BufferSize>(loadBufferSize);
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setStats(getStats()), 500);
    return () => clearInterval(timer);
  }, [getStats]);

  const choose = (value: string) => {
    const size = Number(value) as BufferSize;
    setChoice(size);
    saveBufferSize(size);
  };

  const restart = async () => {
    setRestarting(true);
    try {
      await onRestart();
    } finally {
      setRestarting(false);
      setStats(getStats());
    }
  };

  const pending = !!stats && stats.requested !== choice;
  const fresh = stats?.sinceLastMs != null && stats.sinceLastMs < 5000;

  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-center gap-2">
        <label htmlFor="audio-buffer-size" className="flex-1 text-muted-foreground">
          Buffer size
        </label>
        <Select value={String(choice)} onValueChange={choose}>
          <SelectTrigger
            id="audio-buffer-size"
            className="h-8 w-40"
            title="Bigger buffers survive heavy moments better, but the sound starts a little later"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BUFFER_SIZES.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size} samples
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Like the buffer size in a DAW. Raise it when you hear clicks or stutter with heavy effects;
        lower it if the sound feels late against the picture. 512 is the default. Windows works in
        10 ms steps, so 128 and 256 both give 10 ms.
      </p>
      {pending && (
        <div className="space-y-1.5 rounded-md border border-primary/40 bg-primary/5 p-2">
          <p className="text-[11px]">
            The audio engine is still running with {stats.requested} samples. The new size is used
            the next time a show is opened, or right away with the button below (it saves the show
            first).
          </p>
          <Button
            size="sm"
            className="w-full"
            disabled={busy || restarting}
            title={busy ? "Stop the show first" : undefined}
            onClick={() => void restart()}
          >
            {restarting
              ? "Restarting audio…"
              : busy
                ? "Stop the show to restart audio"
                : "Save show and restart audio"}
          </Button>
        </div>
      )}
      {!stats ? (
        <p className="text-[11px] text-muted-foreground">
          The audio engine starts when the first sound is added or a show with sound is opened.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">Running buffer</dt>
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
            click or stutter. For the exact CPU load per buffer, open the developer tools
            (Ctrl+Shift+I) and pick More tools › WebAudio: &quot;Render Capacity&quot; works like
            the CPU meter in a DAW.
          </p>
        </>
      )}
    </div>
  );
}
