import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseUki,
  contrast,
  hourlyRain,
  rainfall,
  evidence,
  shiftDate,
} from "../app/runoff.ts";
const time = "2026-01-01T01:00",
  now = Date.parse(time + "+10:00");
const hour = 3600000;
const series = Object.fromEntries(
  Array.from({ length: 72 }, (_, i) => [
    new Date(Date.parse(time + "Z") - (i + 1) * hour)
      .toISOString()
      .slice(0, 16),
    0.5,
  ]),
);
test("Uki daily record uses the requested series and valid quality codes", () => {
  const head = "#ts_id;131970010\n#Timestamp;Value;Quality Code\n";
  const values =
    head +
    "2025-12-29T00:00:00.000+10:00;0;10\n2025-12-30T00:00:00.000+10:00;12.3;140\n2025-12-31T00:00:00.000+10:00;;-1";
  assert.deepEqual(parseUki(values), { "2025-12-29": 0, "2025-12-30": 12.3 });
  assert.throws(() => parseUki(values.replace("131970010", "123")));
  assert.throws(() => parseUki(values + "\n" + values));
});
test("Uki data is lagged by two days, expires and never comes from future dates", () => {
  const discharge = { "2025-12-30": 10, "2026-01-01": 2 };
  assert.equal(evidence({ discharge }, time, now, 0).flow, 10);
  assert.ok(evidence({ discharge }, time, now, 0).concern);
  assert.equal(evidence({ discharge }, "2026-01-06T01:00", now, 0).flow, null);
  assert.equal(shiftDate("2024-03-01", -1), "2024-02-29");
});
test("catchment accumulation uses 72 prior hourly values and rejects gaps", () => {
  assert.equal(rainfall({ ...series, [time]: 501 }, time), 36);
  assert.equal(rainfall({}, time), null);
  assert.throws(() => hourlyRain({ timezone: "UTC" }));
  assert.equal(
    evidence(
      { catchmentRain: series, catchmentRainAt: now - 7 * hour },
      time,
      now,
      0,
    ).rain,
    null,
  );
  assert.ok(
    evidence({ catchmentRain: series, catchmentRainAt: now }, time, now, 0)
      .concern,
  );
});
test("missing feeds do not claim a clear reading", () => {
  const r = evidence({}, time, now, null);
  assert.equal(r.incomplete, true);
  assert.equal(r.pair, null);
  assert.match(r.message, /incomplete/);
});
test("paired colour requires matched water pixels and comparable infrared brightness", () => {
  const a = [269, 231, 134, 132, -37, 1, 1600],
    b = [269, 238, 152, 137, -35, 12, 1600];
  assert.deepEqual(contrast(a, b), { green: -2, red: -11 });
  assert.equal(contrast(a, [...b.slice(0, -1), 1100]), null);
  b[3] = 400;
  assert.equal(contrast(a, b), null);
});
test("satellite comparisons cannot affect past hours or persist beyond 48 hours", () => {
  const pair = { id: "test", at: now, green: 22, red: 4 };
  assert.equal(evidence({ pair }, time, now, 0).elevated, true);
  assert.equal(evidence({ pair }, "2025-12-31T23:00", now, 0).pair, null);
  assert.equal(evidence({ pair }, "2026-01-03T02:00", now, 0).pair, null);
});
