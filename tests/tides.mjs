import { test } from "node:test";
import assert from "node:assert/strict";
import {
  tideAt,
  phase,
  tideStation,
  outlook,
  weatherWindow,
  offshoreReadings,
} from "../app/tides.ts";
import { parseTides, gaugeReading } from "../scripts/coastal.mjs";
import { sites } from "../app/sites.ts";
const kirra = sites.find((s) => s.name === "Kirra Reef");
const date = "2026-12-31";
test("All spots have a named reference station including the regional Seaway gauge", () => {
  assert.equal(sites.filter((s) => tideStation(s).key === "tides").length, 4);
  assert.equal(sites.filter((s) => tideStation(s).key === "noosa").length, 1);
  assert.equal(
    sites.filter((s) => tideStation(s).key === "mooloolaba").length,
    4,
  );
  assert.equal(tideStation(kirra).name, "Gold Coast Seaway");
  assert.ok(tideStation(kirra).distance > 20);
});
test("Turns roll into the following year, outages do not imply slack", () => {
  const t = {
    hours: Array(24).fill(1),
    turns: [{ minute: 490, high: true, height: 1.5 }],
    range: 1.3,
  };
  const coast = {
    tides: { [date]: t, "2027-01-01": { ...t, hours: Array(24).fill(0.85) } },
  };
  const a = tideAt(kirra, coast, date, 23);
  assert.equal(a.tomorrow, true);
  assert.equal(a.turn.minute, 490);
  assert.equal(phase(a.change), "Falling");
  assert.equal(phase(0), "Little change");
  delete coast.tides["2027-01-01"];
  assert.equal(tideAt(kirra, coast, date, 23).change, null);
  assert.equal(tideAt(kirra, coast, date, 23).turn, undefined);
  assert.equal(tideAt(kirra, {}, date, 9).height, undefined);
});
test("Station mixups are rejected", () => {
  const csv =
    "011008A MOOLOOLABA STORM SURGE 1000E LOWEST ASTRONOMICAL TIDE Data Type is Prediction\n01/01/2027,00:00,9,0.55";
  assert.equal(parseTides(csv, "mooloolaba").size, 1);
  assert.throws(() => parseTides(csv, "noosa"));
});
test("Wind, gusts and earlier rain depress the weather index and missing records invalidate it", () => {
  const rows = Array.from({ length: 73 }, (_, i) => ({
    time: new Date(Date.UTC(2026, 0, 1, i)).toISOString().slice(0, 16),
    rain: 0,
    wind_speed_10m: 2,
    wind_gusts_10m: 7,
  }));
  rows[72].rain = 60;
  assert.equal(outlook(rows, 72).value, 100);
  rows[71].rain = 35;
  const rain = outlook(rows, 72);
  assert.equal(rain.mm24, 35);
  assert.ok(rain.value < 100);
  rows[72].wind_gusts_10m = 50;
  assert.ok(outlook(rows, 72).value < rain.value);
  rows[24].rain = null;
  assert.equal(outlook(rows, 72), null);
});
test("Weather comparison skips night, gaps, past hours and missing observations", () => {
  const hours = [5, 6, 8, 9, 10].map((h) => ({
    h,
    light: h !== 5,
    outlook: { value: 100 - h },
  }));
  assert.equal(weatherWindow({ hours }, 0).start, 8);
  assert.equal(weatherWindow({ hours }, 9).start, 9);
  hours[3].outlook = null;
  assert.equal(weatherWindow({ hours }, 0), undefined);
});
test("Reject stale and missing Tweed readings", () => {
  const now = Date.parse("2026-12-16T16:00+10:00");
  const csv =
    "Tide Data\nSite, Seconds, DateTime, Water Level, Prediction, Residual, Latitude, Longitude\ntweedsbj,1797400800,2026-12-16T16:00,1.081,0.984,0.097,-28.1721,153.5577";
  assert.equal(gaugeReading(csv, now).height, 1.081);
  assert.throws(() => gaugeReading(csv, now + 5 * 3600000));
  assert.throws(() => gaugeReading(csv.replace("1.081", "-99"), now));
});
test("Offshore readings validate timestamps, station identity, position and missing SST", () => {
  const now = Date.parse("2026-12-16T16:00+10:00");
  const csv =
    "Wave Data\nSite, SiteNumber, Seconds, DateTime, Latitude, Longitude, Hs, Hmax, Tp, Tz, SST, Direction, Current Speed, Current Direction\nGold Coast Mk4,4217,1797400800,2026-12-16T16:00:00,-27.966,153.442,1.2,2,6,4,-99,90,0.4,180";
  assert.equal(offshoreReadings(csv, now)["4217"].sst, null);
  assert.deepEqual(offshoreReadings(csv.replace("153.442", "153.8"), now), {});
  assert.deepEqual(offshoreReadings(csv, now + 4 * 3600000), {});
});
