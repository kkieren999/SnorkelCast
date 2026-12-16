import { asUTC, hourMs } from "./coast.ts";
import type { Trial } from "./experience.ts";
export type Prediction = {
  issue: number;
  v1: number;
  v2: number;
  clarity: number;
  baseClarity: number | null;
};
export type Archive = Record<string, Record<string, Prediction>>;
export type Report = {
  site: string;
  time: string;
  logged: number;
  visibility: number;
  colour: string;
  surface: string;
  rating: number;
  works: string;
  hazard: string;
  forecast?: Prediction;
  adjustment?: number;
};
export const bands = [
  "Under 1 m",
  "1 to <2 m",
  "2 to <5 m",
  "5 to <10 m",
  "10 to <15 m",
  "15 m or more",
];
export function freeze(t: Trial, issue: number): Prediction | undefined {
  const lead = asUTC(t.time) - issue;
  if (!(lead >= hourMs && lead <= 36 * hourMs)) return;
  return {
    issue,
    v1: t.baseline,
    v2: t.score,
    clarity: t.parts[0]!,
    baseClarity: t.baseClarity,
  };
}
export function paired(f: Prediction | undefined, time: string) {
  const lead = asUTC(time) - (f?.issue ?? NaN);
  return f &&
    lead >= hourMs &&
    lead <= 36 * hourMs &&
    [f.v1, f.v2, f.clarity].every(
      (v) => Number.isFinite(v) && v >= 0 && v <= 100,
    )
    ? f
    : undefined;
}
export function calibration(reports: Report[], site: string, issue: number) {
  const days = new Map<string, number>();
  for (const r of reports) {
    const f = paired(r.forecast, r.time);
    if (
      r.site === site &&
      f &&
      r.logged < issue &&
      asUTC(r.time) + hourMs <= issue
    )
      days.set(r.time.slice(0, 10), r.rating - f.v2);
  }
  const vals = Array.from(days.values()).slice(-60);
  if (vals.length < 12) return;
  return Math.max(
    -8,
    Math.min(
      8,
      Math.round(vals.reduce((s, v) => s + v, 0) / (vals.length + 12)),
    ),
  );
}
export const tuned = (v: number, b: number) =>
  Math.max(0, Math.min(100, v + b));
export function assess(log: Report[], site: string) {
  const rows = log.filter((r) => r.site === site && paired(r.forecast, r.time));
  const mae = (rs: Report[], fn: (r: Report) => number) =>
    rs.length
      ? rs.reduce((s, r) => s + Math.abs(fn(r) - r.rating), 0) / rs.length
      : null;
  const adapted = rows.filter((r) => r.adjustment != null);
  const order = (key: "clarity" | "baseClarity") => {
    let pairs = 0,
      points = 0;
    rows.forEach((r, i) => {
      for (const b of rows.slice(0, i)) {
        const x = r.forecast![key],
          y = b.forecast![key];
        if (x == null || y == null || r.visibility === b.visibility) continue;
        pairs++;
        points +=
          x === y ? 0.5 : (x - y) * (r.visibility - b.visibility) > 0 ? 1 : 0;
      }
    });
    return {
      pairs,
      percent: pairs ? Math.round((points * 100) / pairs) : null,
    };
  };
  return {
    count: rows.length,
    v1: mae(rows, (r) => r.forecast!.v1),
    v2: mae(rows, (r) => r.forecast!.v2),
    base: order("baseClarity"),
    trial: order("clarity"),
    adapted: mae(adapted, (r) => tuned(r.forecast!.v2, r.adjustment!)),
    untuned: mae(adapted, (r) => r.forecast!.v2),
    n: adapted.length,
  };
}
