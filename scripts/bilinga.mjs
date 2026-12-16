import { correction } from "../app/coast.ts";
const urls = [
  "https://www.data.qld.gov.au/dataset/b00ef7c8-40a3-417f-89d6-1acb614fcd06/resource/f4a7339d-1e9a-464b-a780-f4e98c6cec8c/download/bilinga_2025-01-01t00_00-2025-12-31t23_30_waveverifieddata.csv",
  "https://marine-api.open-meteo.com/v1/marine?latitude=-28.163635&longitude=153.540308&hourly=wave_height&start_date=2025-01-01&end_date=2025-12-31&timezone=Australia%2FBrisbane",
];
const [csv, json] = await Promise.all(
  urls.map(async (u) => {
    const r = await fetch(u);
    if (!r.ok) throw Error(String(r.status));
    return r.text();
  }),
);
const buoy = new Map(
  csv
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.split(","))
    .filter((r) => +r[1] > 0 && +r[1] < 30)
    .map(([t, n]) => [t, +n]),
);
const { time, wave_height: h } = JSON.parse(json).hourly;
const obs = time.map((t) => buoy.get(t));
for (const lead of [1, 2, 3, 6, 12]) {
  let n = 0,
    raw = 0,
    adjusted = 0;
  for (let i = lead + 2; i < time.length; i++) {
    const j = i - lead;
    if (
      obs[i] == null ||
      h[i] == null ||
      [0, 1, 2].some((k) => obs[j - k] == null || h[j - k] == null)
    )
      continue;
    const bias = correction(
      [0, 1, 2].map((k) => obs[j - k] - h[j - k]),
      lead,
    );
    raw += Math.abs(h[i] - obs[i]);
    adjusted += Math.abs(+Math.max(0.05, h[i] + bias).toFixed(3) - obs[i]);
    n++;
  }
  if (!n) throw Error("No pairs");
  console.log(lead, n, (raw / n).toFixed(3), (adjusted / n).toFixed(3));
}
