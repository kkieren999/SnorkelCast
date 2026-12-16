import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMarine, parseTides, rss } from "../scripts/coastal.mjs";
import { optical } from "../scripts/satellite.mjs";
test("BOM channel and direct link integrity", () => {
  const now = Date.now();
  const xml =
    "<rss><channel><title>Queensland - marine areas</title><link>" +
    rss +
    "</link><lastBuildDate>" +
    new Date(now).toUTCString() +
    "</lastBuildDate><item><title>Test bulletin</title><link>https://www.bom.gov.au/qld/</link></item></channel></rss>";
  assert.equal(parseMarine(xml, now).items.length, 1);
  for (const x of [
    xml.replace("www.bom.gov.au", "example.org"),
    xml.replace("Queensland", "Elsewhere"),
    xml.slice(0, -6),
  ])
    assert.throws(() => parseMarine(x, now));
  assert.throws(() => parseMarine(xml, now + 4000000));
});
test("MSQ station, time and datum are checked", () => {
  const csv =
    "045044A GOLD COAST SEAWAY 1000E LOWEST ASTRONOMICAL TIDE Data Type is Prediction\n01/01/2026 , 00:00 , 9 , 0.214\n01/01/2026 , 00:10 , 9 , -99";
  const values = parseTides(csv);
  assert.equal(values.size, 1);
  assert.equal(values.get(Date.UTC(2025, 11, 31, 14)), 0.214);
  assert.throws(() => parseTides(csv.replace("1000E", "UTC")));
});
test("Sentinel cloud mask and near infrared screen reject poor pixels", () => {
  const mask = Array(400).fill(6),
    red = Array(1600).fill(100),
    green = Array(1600).fill(200);
  assert.equal(optical(mask, red, green, red).index, -0.3333);
  assert.equal(optical(mask, red, green, Array(1600).fill(500)), null);
  mask.fill(8, 0, 81);
  assert.equal(optical(mask, red, green, red), null);
});
