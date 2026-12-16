import { test } from "node:test";
import assert from "node:assert/strict";
import { sites, regions, matches } from "../app/sites.ts";
import { score } from "../app/model.ts";
import { retrieveGroup, local } from "../app/provider.ts";
import { nswRSS, parseMarine } from "../scripts/coastal.mjs";
test("15 distinct spots including existing cache slots and only two local buoys", () => {
  assert.deepEqual(
    regions.map((_, r) => sites.filter((s) => s.region === r).length),
    [6, 6, 3],
  );
  assert.equal(new Set(sites.map((s) => s.name)).size, 15);
  assert.deepEqual(
    sites.slice(0, 2).map((s) => s.name),
    ["Kirra Reef", "Palm Beach Reef"],
  );
  assert.deepEqual(
    sites.filter((s) => s.station).map((s) => s.station),
    ["4224", "4221"],
  );
  assert.equal(sites.filter((s) => s.tidal).length, 6);
});
test("Alias search and region search", () => {
  for (const [q, name] of [
    ["old woman", "Mudjimba Island"],
    ["THE SPIT", "Gold Coast Seaway"],
    ["Tweed River", "Jack Evans Boat Harbour"],
    ["noosa", "Little Cove"],
  ])
    assert.equal(sites.find((s) => matches(s, q))?.name, name);
  assert.equal(sites.filter((s) => matches(s, "sunshine coast")).length, 6);
});
test("Tidal sites cannot receive ocean scores even with complete marine data", () => {
  const rows = Array.from({ length: 169 }, (_, i) => ({
    time: new Date(Date.UTC(2026, 0, 1, i)).toISOString().slice(0, 16),
    rain: 0,
    wind_speed_10m: 1,
    wind_direction_10m: 0,
    wave_height: 0.3,
    wave_direction: 15,
    wave_period: 6,
    swell_wave_height: 0.2,
    swell_wave_direction: 15,
    swell_wave_period: 6,
  }));
  for (const site of sites)
    assert.equal(score(site, rows) === null, site.tidal);
});
test("NSW bulletin cannot be substituted for Queensland", () => {
  const xml =
    "<rss><channel><title>New South Wales / Australian Capital Territory - marine areas</title><link>" +
    nswRSS +
    "</link><lastBuildDate>" +
    new Date().toUTCString() +
    "</lastBuildDate></channel></rss>";
  assert.throws(() => parseMarine(xml, Date.now()));
  assert.deepEqual(parseMarine(xml, Date.now(), true).items, []);
});
test("Tidal weather keeps site order when the offshore model is down", async (t) => {
  const day = local(Date.now()).slice(0, 10),
    spots = sites.filter((s) => s.tidal);
  let reverse = false;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("marine-api")) return new Response(null, { status: 503 });
    return Response.json(
      spots.map((s, i) => ({
        location_id: reverse ? 5 - i : i,
        timezone: "Australia/Brisbane",
        latitude: s.lat,
        longitude: s.lon,
        hourly: { time: [day + "T01:00"], wind_speed_10m: [i] },
        hourly_units: { wind_speed_10m: "km/h" },
        daily: {
          time: [day],
          sunrise: [day + "T05:00"],
          sunset: [day + "T19:00"],
        },
      })),
    );
  });
  const result = await retrieveGroup(spots);
  assert.deepEqual(
    result.map((fn) => fn().rows[0].wind_speed_10m),
    [0, 1, 2, 3, 4, 5],
  );
  reverse = true;
  await assert.rejects(retrieveGroup(spots), /order/);
});
