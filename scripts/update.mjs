import { discharge, catchmentRain, pair } from "./catchment.mjs";
import fs from "node:fs";
import { warnings, tides, buoyHistory } from "./coastal.mjs";
import { satellite } from "./satellite.mjs";
const path = process.argv[2];
const coast = fs.existsSync(path)
  ? JSON.parse(fs.readFileSync(path, "utf8"))
  : {};
const now = Date.now();
async function update(key, load, interval) {
  if (interval && key in coast && now - (coast[key + "At"] ?? 0) < interval)
    return;
  try {
    coast[key] = await load();
    coast[key + "At"] = Date.now();
    console.log("Updated", key);
  } catch (e) {
    console.error(key, e.message);
    process.exitCode = 1;
  }
}
await Promise.all([
  update("marine", warnings, 0),
  update("nswMarine", () => warnings(true), 0),
  update("discharge", discharge, 6 * 3600000),
  update("catchmentRain", catchmentRain, 2 * 3600000),
  update("pair", pair, 6 * 3600000),
  update("buoys", buoyHistory, 1500000),
  update("tides", () => tides(now), 86400000),
  update("samples", () => satellite(coast.samples), 43200000),
]);
fs.writeFileSync(path, JSON.stringify(coast, null, 2) + "\n");
