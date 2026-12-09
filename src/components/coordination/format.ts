/** Seconds with one decimal, such as "2.5 s". */
export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export const clampTo = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
