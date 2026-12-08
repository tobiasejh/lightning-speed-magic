/** Loudness overview of an audio (or video) file, drawn behind automation lanes. */
export type Waveform = { duration: number; peaks: number[] };

const BUCKETS = 480;

/** Reduces decoded audio to a small peak list (0..1). */
export function waveformOf(buffer: AudioBuffer, buckets = BUCKETS): Waveform {
  const data = buffer.getChannelData(0);
  const size = Math.max(1, Math.floor(data.length / buckets));
  const peaks: number[] = [];
  for (let i = 0; i < buckets; i++) {
    let peak = 0;
    const start = i * size;
    for (let j = start; j < start + size && j < data.length; j++) {
      const value = Math.abs(data[j] ?? 0);
      if (value > peak) peak = value;
    }
    peaks.push(Math.round(peak * 100) / 100);
  }
  return { duration: buffer.duration, peaks };
}

/** Decodes a file once and reduces it to a small peak list (0..1). */
export async function decodeWaveform(blob: Blob, buckets = BUCKETS): Promise<Waveform | null> {
  try {
    if (typeof OfflineAudioContext === "undefined") return null;
    // An offline context only decodes: unlike a normal AudioContext it never opens a stream
    // on the sound card, which could disturb the show's own audio while files load.
    // 48 kHz is what the live context runs at, so the peaks come out the same as before.
    const ctx = new OfflineAudioContext(1, 1, 48000);
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    return waveformOf(buffer, buckets);
  } catch {
    return null;
  }
}
