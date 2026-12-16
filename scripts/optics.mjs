import { transmission, lingering } from "../app/optics.ts";
import fs from "node:fs";
import { score } from "../app/model.ts";
import { sites } from "../app/sites.ts";
const folder = process.argv[2];
const read = (name) => JSON.parse(fs.readFileSync(folder + "/" + name));
const sea = read("seas").hourly,
  weather = read("rains")[0].hourly;
const hourly = sea.time.map((time, i) => {
  if (weather.time[i] !== time) throw Error("Misaligned series");
  // The unused surface component requires finite wind inputs.
  return {
    ...Object.fromEntries(Object.entries(sea).map(([k, a]) => [k, a[i]])),
    rain: weather.rain[i],
    wind_speed_10m: 0,
    wind_direction_10m: 0,
  };
});
const grades = {};
const slow = {};
for (const [i, row] of hourly.entries()) {
  if (i < 168 || !row.time.endsWith("T10:00")) continue;
  const p = score(sites[0], hourly.slice(i - 168, i + 1));
  if (p) grades[row.time.slice(0, 10)] = [p.clarity, p.parts[1], p.parts[3]];
  if (p) slow[row.time.slice(0, 10)] = lingering(p.history);
}
const dates = Object.keys(grades).filter(
  (d) => d >= "2023" && d < "2026-12-16",
);
console.log(
  "Recovery cautions",
  dates.filter((d) => grades[d][1] >= 60 && slow[d] < 60).length,
  dates.length,
);
// Daily retrievals labelled by UTC date (12 UTC = 22 AEST).
// Treat satellite data as a retrospective target only.
const records = JSON.parse(fs.readFileSync("docs/kd490.json"));
for (const date of ["2023-05-02", "2023-05-03", "2023-06-08"])
  console.log(date, grades[date]);
const rows = records.flatMap(([date, k]) => {
  if (!grades[date]) return [];
  const [clarity, waves, rain] = grades[date];
  return [
    {
      date,
      month: Number(date.slice(5, 7)) - 1,
      clarity,
      waves,
      rain,
      slow: slow[date],
      y: transmission(k / 100000),
    },
  ];
});
const train = rows.filter((r) => r.date < "2026"),
  test = rows.filter((r) => r.date >= "2026");
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
// Simple least squares trained before 2026. Compare with the training mean.
const mu = mean(train.map((r) => r.y));
const grade = mean(train.map((r) => r.clarity));
const slope =
  mean(train.map((r) => (r.clarity - grade) * (r.y - mu))) /
  mean(train.map((r) => (r.clarity - grade) ** 2));
console.log({ mu, slope, intercept: mu - grade * slope });
for (const coefficient of [0, slope]) {
  const errors = test.map(
    (r) => r.y - (mu + coefficient * (r.clarity - grade)),
  );
  console.log(
    "Held out",
    test.length,
    "MAE",
    mean(errors.map(Math.abs)),
    "RMSE",
    Math.sqrt(mean(errors.map((e) => e * e))),
  );
}

// Sensitivity check on the separate Sentinel-2 sample at the hour of each scene.
const scenes = JSON.parse(fs.readFileSync("docs/pairs.json"));
const matches = JSON.parse(fs.readFileSync("docs/matches.json"));
const rank = (a) =>
  a.map(
    (x) =>
      a.filter((v) => v < x).length +
      a.filter((v) => v === x).length / 2 -
      a.length / 2,
  );
function rho(a, b) {
  const x = rank(a),
    y = rank(b);
  return (
    mean(x.map((v, i) => v * y[i])) /
    Math.sqrt(mean(x.map((v) => v * v)) * mean(y.map((v) => v * v)))
  );
}
for (const held of [false, true]) {
  const sample = matches.filter((r) => r.date >= "2026" === held);
  const alt = sample.map((r) => {
    const scene = scenes.find((s) => s[0] === r.id);
    const time =
      new Date(Date.parse(scene[1]) + 36000000).toISOString().slice(0, 13) +
      ":00";
    const i = sea.time.indexOf(time);
    const p = score(sites[0], hourly.slice(i - 168, i + 1));
    if (!p || p.parts[1] !== r.waves || p.parts[3] !== r.wet)
      throw Error("Archive mismatch at " + time);
    return Math.round((2 * lingering(p.history) + r.wet) / 3);
  });
  for (const key of ["redContrast", "greenContrast"]) {
    const truth = sample.map((r) => r[key]);
    console.log(
      held,
      key,
      rho(
        sample.map((r) => r.original),
        truth,
      ),
      rho(alt, truth),
    );
  }
}

for (const sub of [train, test]) {
  console.log(
    "Optical comparison",
    sub.length,
    rho(
      sub.map((r) => r.clarity),
      sub.map((r) => r.y),
    ),
  );
}

// On clear Sentinel-2 dates, do different sensor families agree?
const coincident = new Map(JSON.parse(fs.readFileSync("docs/coincident.json")));
const joint = matches.filter((r) => coincident.has(r.date));
for (const held of [false, true]) {
  const sub = joint.filter((r) => r.date >= "2026" === held);
  const light = sub.map((r) => transmission(coincident.get(r.date) / 100000));
  console.log(
    "Same day",
    held,
    sub.length,
    ...["original", "redContrast", "greenContrast"].map((k) =>
      rho(
        sub.map((r) => r[k]),
        light,
      ),
    ),
  );
}
