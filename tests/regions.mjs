import { test } from "node:test";
import assert from "node:assert/strict";
import { sites, regions, matches, forecastGroups } from "../app/sites.ts";
import { forecast, score } from "../app/model.ts";
import { retrieveGroup, local } from "../app/provider.ts";
import { nswRSS, parseMarine } from "../scripts/coastal.mjs";
test("only full forecast sites are published, with one request group per spot", () => {
  assert.deepEqual(
    regions.map((_, r) => sites.filter((s) => s.region === r).length),
    [5, 3, 1],
  );
  assert.equal(new Set(sites.map((s) => s.name)).size, 9);
  assert.deepEqual(
    sites.slice(0, 2).map((s) => s.name),
    ["Kirra Reef", "Palm Beach Reef"],
  );
  assert.deepEqual(
    sites.filter((s) => s.station).map((s) => s.station),
    ["4224", "4221"],
  );
  assert.deepEqual(forecastGroups.flat(), sites);
  assert(forecastGroups.every((group) => group.length > 0));
  for (const site of sites) {
    assert.equal(site.tidal, false);
    assert(site.facing >= 0 && site.facing < 360);
    assert(site.shelter >= 0 && site.shelter <= 1);
    assert(site.recovery > 0);
  }
});
test("Alias search and region search", () => {
  for (const [q, name] of [
    ["old woman", "Mudjimba Island"],
    ["Fingal Head", "Cook Island Aquatic Reserve"],
    ["noosa", "Little Cove"],
  ])
    assert.equal(sites.find((s) => matches(s, q))?.name, name);
  assert.equal(sites.filter((s) => matches(s, "sunshine coast")).length, 5);
  for (const q of [
    "La Balsa Park",
    "Wave Break Island",
    "Gold Coast Seaway",
    "Tallebudgera Creek",
    "Jack Evans Boat Harbour",
    "Cudgen Creek",
    "THE SPIT",
    "Kingscliff",
  ])
    assert(!sites.some((s) => matches(s, q)), q);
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
  for (const site of sites) {
    assert(Number.isFinite(score(site, rows).value));
    assert.equal(score({ ...site, tidal: true }, rows), null);
  }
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
test("Marine outages preserve weather order and never give a suitability score", async (t) => {
  const day = local(Date.now()).slice(0, 10),
    spots = sites;
  let reverse = false;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("marine-api")) return new Response(null, { status: 503 });
    return Response.json(
      spots.map((s, i) => ({
        location_id: reverse ? spots.length - 1 - i : i,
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
    spots.map((_, i) => i),
  );
  result.forEach((get, i) => {
    const data = get();
    assert.equal(data.marinePoint, undefined);
    const [d] = forecast(spots[i], data, day);
    assert.equal(d.peak, null);
    assert.equal(d.window, undefined);
    assert.equal(d.hours[0].p, null);
  });
  reverse = true;
  await assert.rejects(retrieveGroup(spots), /order/);
});
