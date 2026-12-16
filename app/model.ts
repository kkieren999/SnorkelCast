import { outlook } from "./tides.ts";
import type { Reading, Data } from "./provider.ts";
import type { Site } from "./sites.ts";
export const labels = [
  "Very poor",
  "Poor",
  "Fair",
  "Good",
  "Excellent",
  "Exceptional",
];
export const colors = [
  "#f57579",
  "#fb9561",
  "#f3bc49",
  "#37cda2",
  "#15d3d6",
  "#68adff",
];
export const band = (n: number) =>
  [25, 45, 60, 75, 90, 101].findIndex((x) => n < x);
export const weights = [30, 30, 25, 15];
export const factors = ["Wave height", "Wave history", "Wind", "Recent rain"];
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const grade = (stress: number) => Math.round(100 * (1 - clamp(stress)));
const mean = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;
export const exposure = (s: Site, dir: number) =>
  1 - (s.shelter * (1 - Math.cos(((dir - s.facing) * Math.PI) / 180))) / 2;
export function wave(s: Site, r: Reading) {
  if (
    [
      r.wave_height,
      r.wave_direction,
      r.wave_period,
      r.swell_wave_height,
      r.swell_wave_direction,
      r.swell_wave_period,
    ].some((v) => !Number.isFinite(v))
  )
    return null;
  const height = r.wave_height! * exposure(s, r.wave_direction!);
  const swell = r.swell_wave_height! * exposure(s, r.swell_wave_direction!);
  // Use the dominant energy proxy once. Total sea already contains swell.
  const energy = Math.max(
    height ** 2 * r.wave_period!,
    swell ** 2 * r.swell_wave_period!,
  );
  return { height, stress: clamp(energy / 22) };
}
export function score(s: Site, rows: Reading[]) {
  if (s.tidal) return null;
  const r = rows.at(-1);
  if (
    !r ||
    rows.length !== 169 ||
    !Number.isFinite(r.wind_speed_10m) ||
    !Number.isFinite(r.wind_direction_10m)
  )
    return null;
  const current = wave(s, r);
  if (!current) return null;
  let sum = 0,
    total = 0,
    rain = 0,
    rain24 = 0,
    rain72 = 0;
  const history: number[] = [];
  for (let i = 1; i <= 168; i++) {
    const h = rows[168 - i],
      w = wave(s, h);
    if (
      !w ||
      !Number.isFinite(h.rain) ||
      Date.parse(r.time + "Z") - Date.parse(h.time + "Z") !== i * 3600000
    )
      return null;
    const decay = Math.exp(-i / s.recovery);
    history.unshift(w.stress);
    sum += w.stress * decay;
    total += decay;
    rain += h.rain! * Math.exp(-i / 36);
    if (i <= 24) rain24 += h.rain!;
    if (i <= 72) rain72 += h.rain!;
  }
  const wind = r.wind_speed_10m! * exposure(s, r.wind_direction_10m!);
  const parts = [
    grade((current.height - 0.25) / 1.65),
    grade(sum / total),
    grade((wind - 4) / 31),
    grade(rain / 35),
  ];
  const points = parts.map((p, i) => (p * weights[i]) / 100);
  const losses = points.map((p, i) => weights[i] - p);
  const limit = losses.indexOf(Math.max(...losses));
  return {
    value: Math.round(points.reduce((a, b) => a + b)),
    parts,
    limit,
    history,
    rain24,
    rain72: +rain72.toFixed(1),
    clarity: Math.round((points[1] + points[3]) / 0.45),
    surface: Math.round((points[0] + points[2]) / 0.55),
  };
}
export type Hour = {
  r: Reading;
  p: ReturnType<typeof score>;
  h: number;
  light: boolean;
  outlook?: ReturnType<typeof outlook>;
};
export function best(hours: Hour[], after = 0) {
  return hours
    .flatMap((a, i) => {
      const b = hours[i + 1];
      return a.h >= after &&
        a.light &&
        b?.light &&
        a.p &&
        b.p &&
        b.h === a.h + 1
        ? [{ start: a.h, avg: (a.p.value + b.p.value) / 2 }]
        : [];
    })
    .sort((a, b) => b.avg - a.avg)[0];
}
export function forecast(s: Site, data: Data, today: string) {
  return Object.entries(data.sun)
    .filter(([d]) => d >= today)
    .map(([date, [rise, set]]) => {
      const hours: Hour[] = data.rows.flatMap((r, i) => {
        if (!r.time.startsWith(date)) return [];
        const h = Number(r.time.slice(11, 13));
        return [
          {
            r,
            p: score(s, data.rows.slice(i - 168, i + 1)),
            outlook: s.tidal ? outlook(data.rows, i) : null,
            h,
            light:
              r.time >= rise &&
              date + "T" + String(h + 1).padStart(2, "0") + ":00" <= set,
          },
        ];
      });
      const lit = hours.filter((a) => a.light && a.p);
      const vals = lit.map((a) => a.p!.value);
      const weather = hours
        .filter((v) => v.light && v.outlook)
        .map((v) => v.outlook!.value);
      const losses = weights.map((w, i) =>
        mean(lit.map((a) => w * (1 - a.p!.parts[i] / 100))),
      );
      const change = mean(vals.slice(-3)) - mean(vals.slice(0, 3));
      return {
        hours,
        date,
        rise,
        set,
        weatherPeak: weather.length ? Math.max(...weather) : null,
        peak: vals.length ? Math.max(...vals) : null,
        average: Math.round(mean(vals)),
        window: best(hours) as ReturnType<typeof best> | undefined,
        trend: change > 4 ? "Improving" : change < -4 ? "Declining" : "Steady",
        limit: factors[losses.indexOf(Math.max(...losses))],
        complete: hours.length === 24 && hours.every((a) => a.p),
      };
    });
}
export type Day = ReturnType<typeof forecast>[number];
export const confidence = (day: Day, today: string, cached: boolean) =>
  cached ||
  !day.complete ||
  Date.parse(day.date) - Date.parse(today) >= 3 * 86400000
    ? "Low"
    : "Moderate";
