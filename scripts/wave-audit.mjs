// Input audit only. These archived values do not feed operational forecasts.
import { sites } from "../app/sites.ts";
const site = sites[1];
const csv =
  "https://www.data.qld.gov.au/dataset/51f27263-e75c-4180-9ea6-dd2052bb2fdd/resource/ce15da5b-93d5-4f42-9cf7-7214111bf2ac/download/palm-beach-mk4_2026-01-01t00_00-2026-03-26t11_30_waveverifieddata.csv";
const url =
  "https://marine-api.open-meteo.com/v1/marine?" +
  new URLSearchParams({
    latitude: site.lat,
    longitude: site.lon,
    hourly: "wave_height",
    start_date: "2026-02-01",
    end_date: "2026-02-28",
    timezone: "Australia/Brisbane",
  });
const [a, b] = await Promise.all(
  [csv, url].map((u) => fetch(u, { signal: AbortSignal.timeout(30000) })),
);
if (!a.ok || !b.ok) throw Error("Unable to retrieve audit data");
const lines = (await a.text()).trim().split(/\r?\n/);
if (!lines.shift().startsWith("Date/Time (AEST),Hs (m)"))
  throw Error("Unexpected CSV header");
const obs = new Map(
  lines
    .map((l) => l.split(","))
    .filter((v) => v[1]?.trim() && +v[1] >= 0 && +v[1] < 40)
    .map(([t, h]) => [t, +h]),
);
const { hourly } = await b.json();
const pairs = hourly.time.flatMap((t, i) =>
  obs.has(t) && Number.isFinite(hourly.wave_height[i])
    ? [[hourly.wave_height[i], obs.get(t)]]
    : [],
);
if (!pairs.length) throw Error("No coincident hours");
const mean = (fn) =>
  pairs.reduce((a, [m, o]) => a + fn(m, o), 0) / pairs.length;
const mbar = mean((m) => m),
  obar = mean((m, o) => o);
console.log({
  hours: pairs.length,
  modelMean: mbar,
  buoyMean: obar,
  meanAbsoluteError: mean((m, o) => Math.abs(m - o)),
  correlation:
    mean((m, o) => (m - mbar) * (o - obar)) /
    Math.sqrt(mean((m) => (m - mbar) ** 2) * mean((m, o) => (o - obar) ** 2)),
});
