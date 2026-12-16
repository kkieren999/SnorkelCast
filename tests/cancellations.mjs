import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMarine, rss, nswRSS } from "../scripts/coastal.mjs";
import { hourMs, marineStatus, isCancellation } from "../app/coast.ts";

const now = Date.parse("2026-12-16T10:46:55Z");
const title = `16/19:19 EST
  Cancellation of Severe Thunderstorm Warning - Southeast Queensland
  for
  Somerset, Sunshine Coast and Moreton Bay Council Areas.`;
const link = "http://reg.bom.gov.au/products/IDQ21035.shtml";
const item = { title, link };
const active = {
  title: "16/17:43 EST Severe Thunderstorm Warning - Southeast Queensland",
  link,
};
function feed(items) {
  return { at: now, items };
}

test("BOM IDQ21035 cancellation remains readable and no longer pauses Queensland", () => {
  const xml = `<rss><channel><title>Weather Warnings for Queensland - marine areas</title><link>${rss}</link><lastBuildDate>${new Date(now).toUTCString()}</lastBuildDate><item><title>${title}</title><link>${link}</link></item></channel></rss>`;
  const parsed = parseMarine(xml, now);
  assert.deepEqual(parsed.items, [item]);
  assert.equal(marineStatus(feed([active]), now), "alert");
  assert.equal(marineStatus(parsed, now), "quiet");
  assert.equal(marineStatus(parsed, now + hourMs + 1), "unknown");
  assert.equal(marineStatus(parsed, now - 120000), "unknown");
});
test("mixed feeds and reissued warnings remain active in either order", () => {
  for (const other of [
    active,
    { title: "Marine Wind Warning Summary for Queensland", link: rss },
  ]) {
    for (const items of [[item, other], [other, item], [other]]) {
      assert.equal(marineStatus(feed(items), now), "alert");
      assert.equal(marineStatus(feed(items), now + 2 * hourMs), "unconfirmed");
    }
  }
});
test("NSW daylight time and cancellation-only lists are recognised", () => {
  const nsw = {
    title:
      "16/20:19 EDT Cancellation of Severe Weather Warning for Northern Rivers",
    link: nswRSS,
  };
  assert.equal(marineStatus(feed([nsw]), now), "quiet");
  assert.equal(
    marineStatus(
      feed([item, { title: "Cancellation of Flood Warning for River", link }]),
      now,
    ),
    "quiet",
  );
});
test("partial cancellations and ambiguous headlines stay blocking", () => {
  for (const title of [
    "Partial cancellation of Severe Weather Warning",
    "Marine Wind Warning Summary including cancellation of a warning",
    "Cancellation of Severe Weather Warning except for the Gold Coast",
    "Cancellation of Storm Warning and new Gale Warning",
    "Cancellation of Severe Thunderstorm Warning – watch remains active",
    "Cancellation of Warning Summary",
    "Cancellation pending",
  ])
    assert.equal(isCancellation({ title, link }), false, title);
});
