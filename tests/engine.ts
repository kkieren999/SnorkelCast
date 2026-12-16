import { test } from "node:test";
import assert from "node:assert/strict";
import { sites } from "../app/sites.ts";
import {
  score,
  best,
  forecast,
  band,
  confidence,
  type Hour,
} from "../app/model.ts";
import { local, stale, type Data, type Reading } from "../app/provider.ts";
const s = sites[0];
const sample = (i: number): Reading => ({
  time: new Date(Date.UTC(2026, 0, 1, i)).toISOString().slice(0, 16),
  wave_height: 0.2,
  wave_period: 5,
  wave_direction: 30,
  wind_direction_10m: 30,
  wind_speed_10m: 2,
  rain: 0,
  swell_wave_height: 0.15,
  swell_wave_direction: 30,
  swell_wave_period: 6,
  cloud_cover: null,
  uv_index: null,
  temperature_2m: null,
  wind_gusts_10m: null,
  wind_wave_height: null,
  sea_surface_temperature: null,
  ocean_current_velocity: null,
  ocean_current_direction: null,
  sea_level_height_msl: null,
});
const rows = Array.from({ length: 169 }, (_, i) => sample(i));
const run = (changes: Partial<Reading>, site = s) =>
  score(
    site,
    rows.map((r) => ({ ...r, ...changes })),
  )!.value;
test("calm conditions approach 100", () => assert.equal(run({}), 100));
test("large waves depress suitability", () =>
  assert.ok(run({ wave_height: 3 }) < 50));
test("long period adds disturbance", () =>
  assert.ok(
    run({ swell_wave_height: 1, swell_wave_period: 14 }) <
      run({ swell_wave_height: 1 }),
  ));
test("strong wind reduces score", () =>
  assert.equal(run({ wind_speed_10m: 80 }), 75));
test("heavy rainfall reduces clarity", () =>
  assert.equal(run({ rain: 20 }), 85));
test("several calm days allow recovery after storm", () => {
  const storm = (age: number) =>
    score(
      s,
      rows.map((r, i) => (i < 168 - age ? { ...r, wave_height: 4 } : r)),
    )!.clarity;
  assert.ok(storm(0) < storm(24) && storm(24) < storm(96) && storm(96) > 95);
});
test("site-specific shelter", () => {
  const v = { wave_height: 1.5, wave_direction: 160 };
  assert.ok(run(v) > run(v, sites[1]));
});
test("missing, duplicate or conflicting hours withhold prediction", () => {
  for (const change of [
    { rain: null },
    { swell_wave_height: null },
    { wave_period: NaN },
    { time: rows[2].time },
  ])
    assert.equal(
      score(
        s,
        rows.map((r, i) => (i === 1 ? { ...r, ...change } : r)),
      ),
      null,
    );
  assert.equal(score(s, rows.slice(1)), null);
  assert.equal(
    score(
      s,
      rows.map((r) => ({ ...r, wind_speed_10m: null })),
    ),
    null,
  );
});
test("extremes stay bounded", () => {
  for (let i = 0; i <= 100; i++) {
    const n = run({ wave_height: i / 10, wind_speed_10m: i, rain: i });
    assert.ok(n >= 0 && n <= 100);
  }
});
test("bands use inclusive thresholds", () =>
  assert.deepEqual(
    [0, 25, 45, 60, 75, 90, 100].map(band),
    [0, 1, 2, 3, 4, 5, 5],
  ));
test("daylight peak and two full consecutive hours exclude twilight", () => {
  const date = "2026-01-08";
  const data: Data = {
    at: 0,
    grid: "",
    rows: Array.from({ length: 192 }, (_, i) => ({
      ...sample(i),
      wind_speed_10m: i >= 174 && i < 186 ? 80 : 0,
    })),
    sun: { [date]: [date + "T05:10", date + "T18:30"] },
  };
  const [d] = forecast(s, data, date);
  assert.equal(d.peak, 75);
  assert.equal(d.average, 75);
  assert.equal(d.window!.start, 6);
  assert.equal(best(d.hours, 17), undefined);
  assert.equal(confidence(d, date, false), "Moderate");
  assert.equal(confidence(d, date, true), "Low");
  assert.equal(confidence(d, "2026-01-05", false), "Low");
  assert.ok(stale(data, 3600000));
});
test("Brisbane midnight rolls independently of client time zone", () =>
  assert.equal(local(Date.UTC(2025, 11, 31, 14)), "2026-01-01T00:00"));
test("mismatched units and missing marine hours never become zero", async (t) => {
  const { retrieve } = await import("../app/provider.ts");
  const today = local(Date.now()).slice(0, 10);
  const time = [today + "T00:00", today + "T01:00"];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const sea = url.includes("marine-api");
    return Response.json({
      latitude: 0,
      longitude: 0,
      timezone: "Australia/Brisbane",
      daily: {
        time: [today],
        sunrise: [today + "T05:00"],
        sunset: [today + "T18:00"],
      },
      hourly_units: { wave_height: "m", wind_speed_10m: "km/h", rain: "inch" },
      hourly: sea
        ? { time: time.slice(1), wave_height: [1] }
        : { time, wind_speed_10m: [5, 6], rain: [4, 2] },
    });
  });
  const d = await retrieve(s);
  assert.ok(d.rows[0].wave_height == null);
  assert.equal(d.rows[1].rain, null);
  assert.equal(d.rows[1].wave_height, 1);
});
test("rate limits are surfaced", async (t) => {
  const { retrieve } = await import("../app/provider.ts");
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 429 }),
  );
  await assert.rejects(retrieve(s), /limit/);
});
