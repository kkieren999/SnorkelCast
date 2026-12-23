import { test } from "node:test";
import assert from "node:assert/strict";
import { sites } from "../app/sites.ts";
import {
  experience,
  solar,
  bedVelocity,
  fetchDistance,
  profile,
} from "../app/experience.ts";
import { asUTC, hourMs } from "../app/coast.ts";
import {
  assess,
  calibration,
  freeze,
  paired,
  tuned,
} from "../app/validation.ts";
import { forecast } from "../app/model.ts";
import { capture } from "../scripts/archive.mjs";
const date = "2026-12-17",
  time = date + "T12:00",
  now = asUTC(time) - 3 * hourMs;
const r = {
  time,
  wind_direction_10m: 30,
  wind_speed_10m: 10,
  wind_gusts_10m: 15,
  cloud_cover: 20,
  sea_surface_temperature: 25,
  rain: 0,
  wave_height: 0.7,
  wave_period: 9,
  wave_direction: 30,
  swell_wave_height: 0.6,
  swell_wave_direction: 30,
  swell_wave_period: 8,
  ocean_current_direction: 310,
  ocean_current_velocity: 0.6,
};
const end = { ...r, time: date + "T13:00", shortwave_radiation: 800 };
const data = {
  rows: Array.from({ length: 192 }, (_, i) => ({
    ...r,
    time: new Date(Date.parse(date + "T00:00Z") + (i - 168) * hourMs)
      .toISOString()
      .slice(0, 16),
    shortwave_radiation: 600,
  })),
  sun: { [date]: [date + "T05:00", date + "T18:00"] },
};
const sample = forecast(sites[0], data, date)[0].hours[12];
const testTrial = (n = end, c = {}, a = sample) =>
  experience(sites[0], a, n, c, now);
test("all sites have bounded geographic inputs and a frozen pair matching the untouched baseline", () => {
  for (const site of sites) {
    const z = profile(site);
    assert.equal(z.geo.fetch.length, 16);
    assert(z.geo.fetch.every((v) => v >= 0 && v <= 6000));
    assert(z.geo.depth > 0);
    for (const ref of Object.values(z.ref)) {
      assert.equal(ref.months.length, 12);
      assert(ref.months.every((x) => x > 0));
    }
    const d = forecast(site, data, date)[0],
      copy = structuredClone(d);
    const t = experience(site, d.hours[12], end, {}, now);
    assert(d.complete && d.window);
    assert.equal(t.baseline, d.hours[12].p.value);
    assert.equal(t.used, 100);
    assert.equal(t.parts.length, 6);
    assert(t.parts.every(Number.isFinite));
    assert(t.score >= 0 && t.score <= 100);
    assert.deepEqual(d, copy);
    const store = {};
    assert(capture(store, site, data, {}, now) > 0);
    assert.equal(store[site.name][time].v1, t.baseline);
    assert(!store[site.name][date + "T09:00"]);
  }
});
test("light changes separately from clarity, preceding-hour radiation and rain are aligned", () => {
  const a = testTrial(),
    b = testTrial({ ...end, shortwave_radiation: 90 }),
    c = testTrial({ ...end, rain: 8 });
  assert(a.parts[3] > b.parts[3]);
  assert.equal(a.parts[0], b.parts[0]);
  assert(a.parts[2] > c.parts[2]);
  assert.equal(testTrial({ ...end, time: date + "T14:00" }), undefined);
  assert(solar(-28, 153, time) > 77 && solar(-28, 153, time) < 80);
  assert(solar(-28, 153, date + "T11:00") > 83);
  assert(solar(-28, 153, date + "T00:00") < 0);
  assert.equal(testTrial(end, {}, { ...sample, light: false }), undefined);
});
test("orbital velocity increases with height and period and decreases with depth", () => {
  const v = bedVelocity(0.8, 8, 6);
  assert(v > 0 && v < 2);
  assert(v > bedVelocity(0.8, 8, 16));
  assert(v < bedVelocity(0.8, 14, 6));
  assert(v < bedVelocity(1, 8, 6));
  assert.equal(bedVelocity(0.8, 8, 0), null);
  assert.equal(bedVelocity(0, 8, 5), 0);
  const bearings = profile(sites[0]).geo.fetch;
  assert.equal(fetchDistance(bearings, 0), fetchDistance(bearings, 360));
});
test("plume transport follows the current and stale inland data expires", () => {
  const rain = Object.fromEntries(data.rows.map((row) => [row.time, 1]));
  const c = { inlandAt: now, inland: { Tweed: { rain, soil: {} } } };
  const testDir = (dir, c) =>
    testTrial(end, c, { ...sample, r: { ...r, ocean_current_direction: dir } });
  assert(testDir(290, c).plume > testDir(110, c).plume);
  assert.equal(
    testDir(290, { ...c, inlandAt: now - 7 * hourMs }).upstream,
    null,
  );
});
test("V2 withholds incomplete hours instead of rescaling a partial score", () => {
  for (const k of [
    "wave_height",
    "wave_period",
    "wave_direction",
    "wind_gusts_10m",
    "ocean_current_velocity",
    "ocean_current_direction",
    "sea_surface_temperature",
  ]) {
    assert.equal(
      testTrial(end, {}, { ...sample, r: { ...r, [k]: null } }),
      undefined,
      k,
    );
  }
  assert.equal(testTrial({ ...end, rain: null }), undefined);
  assert.equal(
    testTrial(
      { ...end, shortwave_radiation: null },
      {},
      {
        ...sample,
        r: { ...r, cloud_cover: null },
      },
    ),
    undefined,
  );
  assert.equal(testTrial(end, {}, { ...sample, p: null }), undefined);
  assert.equal(testTrial().change, null);
  const incomplete = {
    ...data,
    rows: data.rows.map((row) => ({ ...row, sea_surface_temperature: null })),
  };
  assert.equal(capture({}, sites[0], incomplete, {}, now), 0);
});
test("matching rejects after-the-fact or too distant predictions and compares error on identical reports", () => {
  const t = testTrial(),
    f = freeze(t, now);
  assert(!freeze(t, now + 3 * hourMs));
  assert(!freeze(t, now - 40 * hourMs));
  assert(!paired({ ...f, issue: now + 6 * hourMs }, time));
  const rows = [
    {
      site: "A",
      time,
      forecast: { ...f, v1: 50, v2: 72 },
      rating: 70,
      visibility: 2,
    },
    { site: "A", time, rating: 0 },
    { site: "B", time, forecast: f, rating: 1 },
  ];
  const stats = assess(rows, "A");
  assert.equal(stats.count, 1);
  assert.equal(stats.v1, 20);
  assert.equal(stats.v2, 2);
  assert.equal(stats.trial.percent, null);
});
test("calibration requires twelve prior matched days and never uses later observations", () => {
  const log = Array.from({ length: 12 }, (_, i) => {
    const time = "2026-12-" + String(i + 1).padStart(2, "0") + "T08:00";
    return {
      site: "Kirra",
      time,
      logged: asUTC(time) + hourMs,
      forecast: {
        v1: 50,
        v2: 60,
        clarity: 50 + i,
        issue: asUTC(time) - 2 * hourMs,
      },
      rating: 72,
      visibility: Math.floor(i / 3),
    };
  });
  assert.equal(calibration(log, "Kirra", log[11].logged), undefined);
  assert.equal(calibration(log, "Kirra", now), 6);
  assert.equal(calibration(log, "Other", now), undefined);
  assert.equal(assess(log, "Kirra").trial.percent, 100);
  assert.equal(tuned(99, 7), 100);
});
