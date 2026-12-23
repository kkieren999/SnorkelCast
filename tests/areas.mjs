import test from "node:test";
import assert from "node:assert/strict";
import { sites } from "../app/sites.ts";
import { localFeed } from "../app/areas.ts";
import { marineStatus } from "../app/coast.ts";
import { windAreas } from "../scripts/wind.mjs";
const cook = sites.find((s) => s.name === "Cook Island Aquatic Reserve");
const at = Date.parse("2026-12-16T10:51:01Z");
const one = (title) => ({
  title,
  link: "https://reg.bom.gov.au/products/IDQ21035.shtml",
});
const feed = (...items) => ({ at, items });
const affected = (f, nsw = false) =>
  sites
    .filter(
      (s) =>
        (s.region === 2) === nsw &&
        marineStatus(localFeed(f, s), at) === "alert",
    )
    .map((s) => s.name);
const area = (r) => sites.filter((s) => s.region === r).map((s) => s.name);
const headline =
  "16/19:19 EST Severe Thunderstorm Warning - Southeast Queensland\nfor Somerset, Sunshine Coast and Moreton Bay Council Areas.";
test("councils distinguish Noosa from Sunshine Coast and Gold Coast", () => {
  assert.deepEqual(
    affected(feed(one(headline))),
    area(0).filter((n) => n !== "Little Cove"),
  );
  assert.deepEqual(
    affected(feed(one(headline.replace("Sunshine Coast", "Noosa")))),
    ["Little Cove"],
  );
  assert.deepEqual(
    affected(
      feed(one(headline.replace("Sunshine Coast", "parts of Gold Coast"))),
    ),
    area(1),
  );
  assert.deepEqual(
    affected(feed(one(headline.replace("Sunshine Coast", "Brisbane")))),
    [],
  );
});
test("local cancellation cannot remove another area's warning or create a notice elsewhere", () => {
  const mixed = feed(
    one(headline.replace("Severe", "Cancellation of Severe")),
    one("Gale Warning for Gold Coast Waters"),
  );
  assert.deepEqual(affected(mixed), area(1));
  assert.equal(localFeed(mixed, sites[0]).items.length, 1);
  assert.equal(localFeed(mixed, sites[2]).items.length, 1);
  assert.equal(
    localFeed(
      mixed,
      sites.find((s) => s.name === "Little Cove"),
    ).items.length,
    0,
  );
});
test("forecast districts and coast waters use their own boundaries", () => {
  assert.deepEqual(
    affected(feed(one("Gale Warning for Sunshine Coast Waters"))),
    area(0),
  );
  assert.deepEqual(
    affected(
      feed(
        one(
          "Severe Weather Warning for parts of Northern Rivers and Mid North Coast Forecast Districts.",
        ),
      ),
      true,
    ),
    area(2),
  );
  assert.deepEqual(
    affected(
      feed(
        one(
          "Severe Weather Warning for parts of Wide Bay and Burnett and Southeast Coast Forecast Districts.",
        ),
      ),
    ).length,
    area(0).length + area(1).length,
  );
});
const item = {
  title: "16/16:05 EDT Marine Wind Warning Summary for New South Wales",
  issued: Date.parse("2026-12-16T05:05:14Z"),
  link: "https://reg.bom.gov.au/nsw/warnings/marinewind.shtml",
};
const html = `<div class="product"><h2>Marine Wind Warning Summary for New South Wales</h2>
<p class="date">Issued at 4:05 pm&nbsp;EDT on Wednesday 16 December 2026<br/>for the period until midnight.</p>
<h3 class="warning">Wind Warnings for Thursday 17 December</h3>
<p><b>Strong Wind Warning</b> for the following area:<br/>Eden Coast</p>
<p class="dt">The next summary...</p></div>`;
const summary = (h) => feed({ ...item, wind: windAreas(h, item, true) });
test("Eden Coast does not affect Tweed, Byron Coast does", () => {
  assert.deepEqual(affected(summary(html), true), []);
  assert.deepEqual(
    affected(
      summary(html.replace("Eden Coast", "Byron Coast and Eden Coast")),
      true,
    ),
    area(2),
  );
  assert.deepEqual(
    affected(
      summary(
        html.replace(
          '<p class="dt">',
          '<p><b>Cancellation of Gale Warning</b> for the following area:<br/>Byron Coast</p><p class="dt">',
        ),
      ),
      true,
    ),
    [],
  );
});
test("unrecognised rows, wrong state or another issue cannot suppress a wind warning", () => {
  assert.throws(() => summary(html.replace("4:05", "5:05")));
  assert.throws(() => summary(html.replace("New South Wales", "Queensland")));
  assert.throws(() =>
    summary(
      html.replace('<p class="dt">', '<p>Other warning</p><p class="dt">'),
    ),
  );
  const f = localFeed(feed(item), cook);
  assert.equal(f.items[0].unresolved, true);
  assert.equal(marineStatus(f, at), "alert");
});
test("even a non-local bulletin cannot give clearance after twenty minutes", () => {
  assert.equal(
    marineStatus(localFeed(summary(html), cook), at + 1200001),
    "unknown",
  );
});
test("a single named site is isolated in comparison too", async () => {
  const { warningGroups } = await import("../app/areas.ts");
  const f = feed(one("Severe Thunderstorm Warning for Snapper Rocks"));
  assert.deepEqual(affected(f), ["Snapper Rocks"]);
  assert.deepEqual(
    warningGroups(sites.map((s) => localFeed(f, s))).map((g) => g.area),
    ["Snapper Rocks"],
  );
});
test("a named waterway does not become a statewide warning when delisted", () => {
  const seaway = one("Severe Thunderstorm Warning for Gold Coast Seaway");
  assert.deepEqual(affected(feed(seaway)), []);
  assert.deepEqual(
    affected(feed(seaway, one("Gale Warning for Gold Coast Waters"))),
    area(1),
  );
});
