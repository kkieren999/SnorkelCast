// Reconstruct the phase-two clarity components without assuming a wind observation.
import fs from "node:fs";
import { parseUki, shiftDate, ukiUrl } from "../app/runoff.ts";
import { sites } from "../app/sites.ts";
import { wave } from "../app/model.ts";
const folder = process.argv[2];
async function input(key, url) {
  const path = folder + "/" + key;
  if (!fs.existsSync(path)) {
    const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw Error(key + " HTTP " + r.status);
    fs.writeFileSync(path, await r.text());
  }
  return fs.readFileSync(path, "utf8");
}
const dates =
  "&start_date=2022-12-20&end_date=2026-12-15&timezone=Australia%2FBrisbane";
const rain = JSON.parse(
  await input(
    "rains",
    "https://archive-api.open-meteo.com/v1/archive?latitude=-28.163635,-28.37&longitude=153.540308,153.32&hourly=rain" +
      dates,
  ),
);
const sea = JSON.parse(
  await input(
    "seas",
    "https://marine-api.open-meteo.com/v1/marine?latitude=-28.163635&longitude=153.540308&hourly=wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_direction,swell_wave_period" +
      dates,
  ),
).hourly;
const q = JSON.parse(
  await input(
    "qflow",
    "https://flood-api.open-meteo.com/v1/flood?latitude=-28.22&longitude=153.5&daily=river_discharge&start_date=2022-12-01&end_date=2026-12-15",
  ),
).daily;
const uki = parseUki(await input("uki", ukiUrl("2022-12-01", "2026-12-15")));
const scenes = JSON.parse(
  fs.readFileSync(
    fs.existsSync(folder + "/pairs.txt")
      ? folder + "/pairs.txt"
      : "docs/pairs.json",
  ),
);
const grade = (n) => Math.round(100 * (1 - Math.min(1, n)));
const round = (n) => +n.toFixed(4);
let matched = [];
for (const [id, time, near, far] of scenes) {
  if (!far || Math.abs(near[3] - far[3]) > 150) continue;
  const greenContrast = near[4] - far[4],
    redContrast = near[5] - far[5];
  const local = new Date(Date.parse(time) + 36000000).toISOString();
  const at = local.slice(0, 13) + ":00",
    date = at.slice(0, 10),
    i = sea.time.indexOf(at);
  if (i < 168 || matched.at(-1)?.date === date) continue;
  const flowDate = shiftDate(date, -2);
  const upstream = uki[flowDate],
    mouth = q.river_discharge[q.time.indexOf(flowDate)];
  let sum = 0,
    total = 0,
    coast = 0,
    inland = 0,
    mm = 0,
    mm2 = 0;
  for (let lag = 1; lag <= 168; lag++) {
    const j = i - lag;
    const w = wave(
      sites[0],
      Object.fromEntries(Object.entries(sea).map(([key, a]) => [key, a[j]])),
    );
    const [a, b] = rain.map((x) =>
      x.hourly.time[j] === sea.time[j] ? x.hourly.rain[j] : null,
    );
    if (!w || a == null || b == null) {
      sum = NaN;
      break;
    }
    sum += w.stress * Math.exp(-lag / 24);
    total += Math.exp(-lag / 24);
    coast += a * Math.exp(-lag / 36);
    inland += b * Math.exp(-lag / 36);
    if (lag <= 72) {
      mm += a;
      mm2 += b;
    }
  }
  if (
    !Number.isFinite(sum) ||
    !Number.isFinite(upstream) ||
    !Number.isFinite(mouth)
  )
    continue;
  const waves = grade(sum / total),
    wet = grade(coast / 35),
    original = Math.round((waves * 2 + wet) / 3);
  matched.push({
    date,
    id,
    greenContrast,
    redContrast,
    waves,
    wet,
    original,
    coast: round(coast),
    inland: round(inland),
    mm: round(mm),
    mm2: round(mm2),
    upstream,
    mouth,
  });
}
fs.writeFileSync(folder + "/matches.json", JSON.stringify(matched));
console.log(matched.length);
function ranks(v) {
  return v.map(
    (x) => v.filter((y) => y < x).length + v.filter((y) => y === x).length / 2,
  );
}
function rho(a, b) {
  const x = ranks(a),
    y = ranks(b),
    mid = a.length / 2;
  const sum = (v) => v.reduce((p, q) => p + q, 0);
  return +(
    sum(x.map((v, i) => (v - mid) * (y[i] - mid))) /
    Math.sqrt(
      sum(x.map((v) => (v - mid) ** 2)) * sum(y.map((v) => (v - mid) ** 2)),
    )
  ).toFixed(3);
}
const methods = {
  baseline: (r) => r.original,
  rain: (r) =>
    (2 * r.waves +
      Math.min(r.wet, Math.max(0, 100 - 2 * Math.max(r.mm, r.mm2)))) /
    3,
  flow: (r) => (2 * r.waves + Math.min(r.wet, 100 / (1 + r.upstream / 10))) / 3,
  combined: (r) =>
    (2 * r.waves +
      Math.min(r.wet, 100 / (1 + Math.max(r.upstream / 10, r.mm2 / 20)))) /
    3,
  mouth: (r) => -r.mouth,
};
for (const test of [false, true]) {
  const d = matched.filter((x) => x.date >= "2026" === test);
  console.log(test ? "Held out" : "Development", d.length);
  for (const [name, predict] of Object.entries(methods)) {
    console.log(
      name,
      ...["greenContrast", "redContrast"].map((key) =>
        rho(
          d.map(predict),
          d.map((x) => x[key]),
        ),
      ),
    );
  }
}
