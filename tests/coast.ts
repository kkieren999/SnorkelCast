import { test } from "node:test";
import assert from "node:assert/strict";
import {
  correction,
  parseWaves,
  refine,
  marineStatus,
  claritySignal,
  hourMs,
  asUTC,
} from "../app/coast.ts";
import type { Data } from "../app/provider.ts";
const now = asUTC("2026-01-01T12:00");
const data = {
  rows: Array.from({ length: 20 }, (_, i) => ({
    time: "2026-01-01T" + (i + 10).toString().padStart(2, "0") + ":00",
    wave_height: 1,
  })).slice(0, 10),
} as Data;
const obs = new Map([
  [now - 2 * hourMs, 1.3],
  [now - hourMs, 1.2],
  [now, 1.1],
]);
test("hourly observations anchor history and forecast errors decay without mutating original data", () => {
  const r = refine(data, obs, now);
  assert.equal(r.data.rows[2].wave_height, 1.1);
  assert.equal(r.data.rows[3].wave_height, 1.169);
  assert.equal(r.data.rows[8].wave_height, 1.074);
  assert.equal(data.rows[2].wave_height, 1);
  assert.equal(r.data.rows[3].offshore, 1);
});
test("median limits extremes and expires", () => {
  assert.ok(correction([0.2, 10, 0.2], 1) < 0.2);
  assert.equal(correction([-2, -2, -2], 1), -0.6 * Math.exp(-1 / 6));
  assert.equal(correction([1, 1, 1], 13), 0);
  assert.equal(correction([1, NaN, 1], 1), 0);
});
test("stale or incomplete hours disable correction", () => {
  assert.equal(refine(data, obs, now + 4 * hourMs).ready, false);
  assert.equal(refine(data, new Map([[now, 0.5]]), now).ready, false);
  assert.equal(refine(data, undefined, now).data.rows[0].wave_height, 1);
});
test("buoy parser rejects bad time, duplicate readings, sentinels and wrong station", () => {
  const header =
    "source\nSite, SiteNumber, Seconds, DateTime, Latitude, Longitude, Hs, Hmax\n";
  const line =
    "Bilinga,4224," +
    now / 1000 +
    ",2026-01-01T12:00:00,-28.142,153.514,0.82,1.23";
  assert.equal(parseWaves(header + line, now)[4224].get(now), 0.82);
  for (const row of [
    line + "\n" + line,
    line.replace(".82", "-99"),
    line.replace("Bilinga", "Other"),
    line.replace("12:", "13:"),
  ])
    assert.equal(parseWaves(header + row, now)[4224].size, 0);
});
test("stale empty RSS cannot imply absence, previous alerts remain flagged", () => {
  const bulletin = {
    at: now,
    items: [{ title: "Test", link: "https://www.bom.gov.au/" }],
  };
  assert.equal(marineStatus(bulletin, now), "alert");
  assert.equal(marineStatus(bulletin, now + 2 * hourMs), "unconfirmed");
  assert.equal(marineStatus({ at: now, items: [] }, now), "quiet");
  assert.equal(
    marineStatus({ at: now, items: [] }, now + 2 * hourMs),
    "unknown",
  );
  assert.equal(marineStatus(undefined, now), "unknown");
});
test("satellite screen needs usable history, excludes future scenes and expires", () => {
  const a = Array.from({ length: 8 }, (_, i) => ({
    at: now - i * 24 * hourMs,
    id: String(i),
    index: i ? -0.3 : -0.1,
    coverage: 90,
  }));
  assert.ok(claritySignal(a, now)?.elevated);
  assert.equal(claritySignal(a.slice(0, 5), now)?.elevated, false);
  assert.equal(claritySignal(a, now + 49 * hourMs)?.elevated, false);
  assert.equal(claritySignal(a, now - 1)?.latest.id, "1");
  a[0].coverage = 70;
  assert.equal(claritySignal(a, now)?.latest.id, "1");
});
