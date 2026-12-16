import { weights, type Day } from "./model.ts";

export const margin = 3;
export type Sample = {
  h: number;
  score: number;
  points: number[];
  inputs: number[];
  source?: string;
};
export type Pair = { start: number; avg: number };
export type Revision = {
  at: number;
  samples: Sample[];
  pick: Pair;
  peak: Pair;
};
export type Log = Record<string, Revision[]>;
export const keyFor = (name: string, date: string) => date + "|" + name;

// Retain the components used in each score, including wave memory and
// decayed rainfall. No historic inputs need to be inferred from today's grid.
export function samples(day: Day, tidal: boolean): Sample[] {
  return day.hours.flatMap(({ h, r, p, outlook, light }): Sample[] => {
    if (!light) return [];
    if (tidal)
      return outlook
        ? [
            {
              h,
              score: outlook.value,
              points: outlook.parts,
              inputs: [r.wind_speed_10m!, r.wind_gusts_10m!, outlook.mm],
            },
          ]
        : [];
    if (!p) return [];
    return [
      {
        h,
        score: p.value,
        points: p.parts.map((part, i) => (part * weights[i]) / 100),
        inputs: [
          r.wave_height!,
          r.wind_speed_10m!,
          p.rain72,
          r.wave_direction!,
          r.wind_direction_10m!,
          r.offshore ?? r.wave_height!,
        ],
        source: r.origin ?? "model",
      },
    ];
  });
}

export function plan(values: Sample[], previous?: number, after = 0) {
  const pairs = values
    .flatMap((v, i) => {
      const next = values[i + 1];
      return v.h >= after && next?.h === v.h + 1
        ? [{ start: v.h, avg: (v.score + next.score) / 2 }]
        : [];
    })
    .sort((a, b) => b.avg - a.avg || a.start - b.start);
  const peak: Pair | undefined = pairs.at(0);
  const incumbent = pairs.find((p) => p.start === previous);
  const pick =
    peak && incumbent && peak.avg - incumbent.avg < margin ? incumbent : peak;
  const high = Math.max(...values.map((v) => v.score));
  const ranges: { start: number; end: number }[] = [];
  for (const { score, h } of values) {
    if (high - score > margin) continue;
    const last = ranges.at(-1);
    if (last?.end === h) last.end++;
    else ranges.push({ start: h, end: h + 1 });
  }
  const close = pairs.filter((p) => peak && peak.avg - p.avg < margin);
  return { peak, pick, ranges, high, close, incumbent, pairs };
}
export type Plan = ReturnType<typeof plan>;

export function record(
  log: Revision[],
  values: Sample[],
  at: number,
): Revision[] {
  const prev = log[0];
  if (
    prev &&
    (at < prev.at || JSON.stringify(prev.samples) === JSON.stringify(values))
  )
    return log;
  const { peak, pick } = plan(values, prev?.pick.start);
  if (!peak || !pick) return log;
  return [{ at, samples: values, peak, pick }, ...log.slice(0, 11)];
}

export function comparePair(before: Sample[], after: Sample[], start: number) {
  function mean(rows: Sample[]) {
    const a = rows.find((r) => r.h === start),
      b = rows.find((r) => r.h === start + 1);
    if (!a || !b) return;
    return {
      avg: (a.score + b.score) / 2,
      points: a.points.map((v, i) => (v + b.points[i]) / 2),
      inputs: a.inputs.map((v, i) => (v + b.inputs[i]) / 2),
    };
  }
  const a = mean(before),
    b = mean(after);
  if (!a || !b) return;
  return { a, b, delta: b.points.map((v, i) => v - a.points[i]) };
}
