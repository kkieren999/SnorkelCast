import { archive } from "./archive.mjs";
import { regional, inland } from "./regional.mjs";
import { discharge, catchmentRain, pair } from "./catchment.mjs";
import fs from "node:fs";
import { warnings, tides, buoyHistory, tweedLevel } from "./coastal.mjs";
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
  update("inland", inland, 2 * 3600000),
  update("regional", () => regional(coast.regional), 12 * 3600000),
  update("marine", warnings, 0),
  update("nswMarine", () => warnings(true), 0),
  update("discharge", discharge, 6 * 3600000),
  update("catchmentRain", catchmentRain, 2 * 3600000),
  update("pair", pair, 6 * 3600000),
  update(
    "buoys",
    () =>
      buoyHistory((obs) => {
        coast.offshore = obs;
      }),
    coast.offshore ? 1500000 : 0,
  ),
  update(
    "tides",
    () => tides(now),
    coast.tides && Object.values(coast.tides)[0]?.levels ? 86400000 : 0,
  ),
  update("mooloolaba", () => tides(now, "mooloolaba"), 86400000),
  update("noosa", () => tides(now, "noosa"), 86400000),
  update("tweedLevel", tweedLevel, 1500000),
  update("samples", () => satellite(coast.samples), 43200000),
]);
await update("trials", () => archive(coast), 3600000);
fs.writeFileSync(path, JSON.stringify(coast, null, 2) + "\n");
