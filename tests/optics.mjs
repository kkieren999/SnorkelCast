import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("Monthly pumping matches operator totals and never extends beyond the last report", () => {
  const records = fs
    .readFileSync("docs/pumping.csv", "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => line.split(","));
  assert.equal(records.length, 275);
  for (const [i, [month, ...volumes]] of records.entries()) {
    assert.equal(
      month,
      new Date(Date.UTC(2001, 2 + i)).toISOString().slice(0, 7),
    );
    assert.equal(volumes.length, 6);
    assert.equal(
      volumes.slice(0, 5).reduce((s, v) => s + Number(v), 0),
      Number(volumes[5]),
    );
  }
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map((i) =>
      records.reduce((s, r) => s + Number(r[i]), 0),
    ),
    [936851, 10350266, 264112, 31931, 12264, 11595424],
  );
  const kirra = records.filter((row) => Number(row[3]) > 0);
  assert.equal(kirra.length, 11);
  assert.equal(kirra.at(-1)[0], "2003-12");
});

import { lingering, transmission } from "../app/optics.ts";
test("Attenuation obeys exponential loss and rejects invalid inputs", () => {
  assert.equal(transmission(0.1, 0), 100);
  assert.ok(Math.abs(transmission(0.1) - 74.08182) < 0.00001);
  assert.ok(transmission(0.2) < transmission(0.1));
  for (const k of [NaN, -1, 0, Infinity]) assert.throws(() => transmission(k));
  assert.throws(() => transmission(0.1, -1));
});
test("Settling uses the last seven days in order", () => {
  const quiet = Array(168).fill(0),
    storm = Array(168).fill(1);
  assert.equal(lingering(quiet), 100);
  assert.equal(lingering(storm), 0);
  assert.equal(lingering(quiet.slice(1)), null);
  const history = [...storm.slice(0, 120), ...quiet.slice(0, 48)];
  assert.ok(lingering(history) > lingering(history.reverse()));
});

import { unsettled } from "../app/optics.ts";
test("Warn only when the recovery assumptions disagree on good conditions", () => {
  const history = [...Array(138).fill(1), ...Array(30).fill(0)];
  assert.equal(unsettled({ history, parts: [70, 71] }), true);
  assert.equal(unsettled({ history, parts: [70, 59] }), false);
  assert.equal(
    unsettled({ history: Array(168).fill(0), parts: [70, 100] }),
    false,
  );
  assert.equal(unsettled(null), false);
});
test("Every optical observation represents one unique valid day", () => {
  const rows = JSON.parse(fs.readFileSync("docs/kd490.json", "utf8"));
  assert.ok(rows.length > 0);
  let last = "";
  for (const [date, k] of rows) {
    assert.equal(new Date(date).toISOString().slice(0, 10), date);
    assert.ok(date > last);
    assert.ok(Number.isInteger(k) && k >= 1000 && k <= 600000);
    last = date;
  }
});
import { alternateClarity } from "../app/optics.ts";
test("Alternative clarity keeps the original rainfall weight", () => {
  assert.equal(alternateClarity(null), null);
  assert.equal(
    alternateClarity({ history: Array(168).fill(1), parts: [0, 0, 0, 90] }),
    30,
  );
  assert.equal(
    alternateClarity({ history: Array(168).fill(0), parts: [0, 0, 0, 100] }),
    100,
  );
});
import { lightRange } from "../app/optics.ts";
test("Optical reference uses historical quantiles, bounded and decreasing with depth", () => {
  const { low, high } = lightRange(3);
  assert.deepEqual([low, high], [61, 85]);
  for (let depth = 1; depth <= 6; depth++) {
    const range = lightRange(depth);
    assert.ok(0 < range.low && range.low < range.high && range.high <= 100);
    assert.ok(range.low < lightRange(depth - 1).low);
  }
});
