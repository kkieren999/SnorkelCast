import test from "node:test";
import assert from "node:assert/strict";
import { plan, record, samples, comparePair, keyFor } from "../app/planning.ts";
import { sites } from "../app/sites.ts";
const rows = (...scores) =>
  scores.map((score, i) => ({
    h: i + 8,
    score,
    points: [score, 0, 0],
    inputs: [100 - score, 0, 0],
  }));
test("Kirra retains 8–10 when the latest pair leads by just 2.5", () => {
  const log = record([], rows(87, 87, 87, 85, 80), 1);
  const latest = record(log, rows(84, 84, 86, 86, 87), 2);
  assert.equal(latest[0].pick.start, 8);
  assert.equal(latest[0].pick.avg, 84);
  assert.equal(latest[0].peak.start, 11);
  assert.equal(latest[0].peak.avg, 86.5);
  assert.deepEqual(plan(latest[0].samples, 8).ranges, [{ start: 8, end: 13 }]);
  assert.equal(plan(latest[0].samples, 8).close.length, 4);
});
test("exactly three points changes the pair, earliest wins first tie", () => {
  assert.equal(plan(rows(84, 84, 87, 87), 8).pick.start, 10);
  assert.equal(plan(rows(90, 90, 90)).pick.start, 8);
  assert.equal(plan(rows(90, 90, 90), 9).pick.start, 9);
  assert.equal(plan(rows(89, 89, 89), 8, 9).pick.start, 9);
});
test("ranges include the three-point boundary and break across gaps and low hours", () => {
  const values = rows(88, 85, 84, 87, 86, 87, 88).filter((v) => v.h !== 13);
  const p = plan(values, 12);
  assert.deepEqual(p.ranges, [
    { start: 8, end: 10 },
    { start: 11, end: 13 },
    { start: 14, end: 15 },
  ]);
  assert.equal(p.pick.start, 8);
  assert.equal(plan([values[0], values.at(-1)]).pick, undefined);
  assert.equal(plan([]).peak, undefined);
});
test("distinct history is bounded, isolated by location and date and retains the last usable pair", () => {
  let log = [];
  for (let i = 0; i < 20; i++) log = record(log, rows(80 + i, 75), i);
  assert.equal(log.length, 12);
  assert.equal(record(log, rows(99, 75), 21), log);
  assert.equal(record(log, [], 22), log);
  assert.equal(record(log, rows(77, 75), 10), log);
  assert.equal(
    new Set(
      sites.flatMap((s) =>
        ["2026-12-17", "2026-12-18"].map((d) => keyFor(s.name, d)),
      ),
    ).size,
    2 * sites.length,
  );
});
test("point attribution compares identical hours and reports missing hours", () => {
  const a = rows(80, 84, 91),
    b = rows(90, 82, 87);
  const result = comparePair(a, b, 8);
  assert.equal(result.a.avg, 82);
  assert.equal(result.b.avg, 86);
  assert.deepEqual(result.delta, [4, 0, 0]);
  assert.equal(comparePair(a, b, 10), undefined);
});
test("all published locations use daylight suitability", () => {
  for (const site of sites) {
    const day = {
      hours: rows(60, 60, 62, 62, 100).map(({ h, score }) => ({
        h,
        light: h < 12,
        r: {},
        p: { value: site.tidal ? 0 : score, parts: [1, 1, 1, 1] },
        outlook: { value: site.tidal ? score : 0, parts: [1, 1, 1] },
      })),
    };
    const p = plan(samples(day, site.tidal), 8);
    assert.equal(p.pick.avg, 60, site.name);
    assert.equal(p.peak.avg, 62, site.name);
    assert.equal(p.high, 62, site.name);
  }
});
