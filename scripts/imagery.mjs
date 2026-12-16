import { scene } from "./contrast.mjs";
import fs from "node:fs";
const folder = process.argv[2];
fs.mkdirSync(folder, { recursive: true });
const queue = [];
for (let year = 2026; year >= 2023; year--)
  for (const [a, b] of [
    ["01-01", "06-30"],
    ["07-01", "12-31"],
  ]) {
    const file = folder + "/" + year + a + ".stac";
    if (!fs.existsSync(file)) {
      const r = await fetch(
        "https://earth-search.aws.element84.com/v1/search?collections=sentinel-2-l2a&bbox=153.538,-28.153,153.542,-28.149&limit=100&datetime=" +
          year +
          "-" +
          a +
          "T00:00:00Z/" +
          year +
          "-" +
          b +
          "T23:59:59Z",
      );
      if (!r.ok) throw Error("catalog " + r.status);
      fs.writeFileSync(file, await r.text());
    }
    const catalog = JSON.parse(fs.readFileSync(file));
    if (catalog.numberMatched > catalog.features.length)
      throw Error("incomplete catalog");
    console.log(file, catalog.features.length);
    queue.push(...catalog.features);
  }
let done = 0;
async function worker() {
  while (queue.length) {
    const f = queue.shift();
    if (
      !/^S2[ABC]_56JNP_\d{8}_\d_L2A$/.test(f.id) ||
      f.properties.datetime > "2026-12-16"
    )
      continue;
    const file = folder + "/" + f.id + ".json";
    if (fs.existsSync(file)) continue;
    try {
      const result = await scene(f);
      fs.writeFileSync(
        file,
        JSON.stringify({ id: f.id, time: f.properties.datetime, result }),
      );
      if (++done % 10 === 0) console.log(done, queue.length);
    } catch (e) {
      console.error(f.id, e.message);
    }
  }
}
await Promise.all(Array.from({ length: 3 }, worker));
const scenes = fs
  .readdirSync(folder)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(fs.readFileSync(folder + "/" + f)))
  .filter((x) => x.result)
  .sort((a, b) => a.time.localeCompare(b.time))
  .map((x) => [x.id, x.time, ...x.result]);
fs.writeFileSync(folder + "/pairs.txt", JSON.stringify(scenes));
