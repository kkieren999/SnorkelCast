import type { score } from "./model.ts";

// Percent of subsurface downwelling irradiance remaining at depth.
export function transmission(kd: number, depth = 3) {
  if (!Number.isFinite(kd) || kd <= 0 || !Number.isFinite(depth) || depth < 0)
    throw new RangeError("Invalid attenuation or depth");
  return 100 * Math.exp(-kd * depth);
}

// Check sensitivity to slower settling after energetic seas.
export function lingering(history: number[]) {
  if (
    history.length !== 168 ||
    history.some((v) => !Number.isFinite(v) || v < 0 || v > 1)
  )
    return null;
  let sum = 0,
    total = 0;
  history.forEach((stress, i) => {
    const weight = Math.exp(-(168 - i) / 48);
    sum += stress * weight;
    total += weight;
  });
  return Math.round(100 * (1 - sum / total));
}

export type Conditions = ReturnType<typeof score>;

// Flag disagreement at the existing "Good" wave-history threshold.
export function unsettled(p: Conditions) {
  if (!p || p.parts[1] < 60) return false;
  const slower = lingering(p.history);
  return slower !== null && slower < 60;
}

import observations from "../docs/kd490.json" with { type: "json" };
export function lightRange(depth: number) {
  const sample = observations
    .map((row) => transmission(Number(row[1]) / 100000, depth))
    .sort((a, b) => a - b);
  const quantile = (f: number) =>
    Math.round(sample[Math.floor(f * sample.length)]);
  return {
    low: quantile(0.1),
    high: quantile(0.9),
    note:
      "Middle 80% of " +
      sample.length +
      " offshore satellite estimates, 2023–26.",
  };
}

export function alternateClarity(p: Conditions) {
  if (!p || !Number.isFinite(p.parts[3])) return null;
  const waves = lingering(p.history);
  return waves === null ? null : Math.round((2 * waves + p.parts[3]) / 3);
}
