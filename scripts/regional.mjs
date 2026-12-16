import waters from "../docs/waters.json" with { type: "json" };
import { scene } from "./satellite.mjs";
import { hourlyRain } from "../app/runoff.ts";
async function read(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(35000) });
  if (!r.ok) throw Error("Regional provider " + r.status);
  return r.json();
}
export async function inland() {
  const names = Object.keys(waters).filter((k) => k !== "Fingal");
  const q = new URLSearchParams({
    latitude: names.map((k) => waters[k][6]).join(),
    longitude: names.map((k) => waters[k][7]).join(),
    hourly: "rain,soil_moisture_0_to_7cm",
    past_days: "7",
    forecast_days: "7",
    timezone: "Australia/Brisbane",
    cell_selection: "land",
  });
  const result = await read("https://api.open-meteo.com/v1/forecast?" + q);
  if (result.length !== names.length) throw Error("Incomplete catchments");
  const data = {};
  result.forEach((j, i) => {
    const k = names[i];
    if (
      (j.location_id != null && j.location_id !== i) ||
      !(
        Math.abs(j.latitude - waters[k][6]) < 0.18 &&
        Math.abs(j.longitude - waters[k][7]) < 0.18
      )
    )
      throw Error("Catchment mismatch");
    const rain = hourlyRain(j),
      soil = {};
    if (j.hourly_units.soil_moisture_0_to_7cm === "m³/m³")
      j.hourly.time.forEach((t, i) => {
        const v = j.hourly.soil_moisture_0_to_7cm[i];
        if (Number.isFinite(v) && v >= 0 && v <= 1) soil[t] = v;
      });
    data[k] = { rain, soil };
  });
  return data;
}
export async function regional(previous = {}) {
  const output = { ...previous };
  const keys = Object.keys(waters).filter((k) => k !== "Tweed");
  let ok = 0;
  async function run() {
    while (keys.length) {
      const k = keys.shift(),
        [lat, lon, x, y] = waters[k];
      try {
        const features = (
          await read(
            "https://earth-search.aws.element84.com/v1/search?collections=sentinel-2-l2a&bbox=" +
              [lon - 0.002, lat - 0.002, lon + 0.002, lat + 0.002].join() +
              "&limit=8",
          )
        ).features;
        const list = previous[k] ?? [];
        for (const f of features
          .sort((a, b) =>
            b.properties.datetime.localeCompare(a.properties.datetime),
          )
          .slice(0, 4)) {
          const at = Date.parse(f.properties.datetime);
          if (!(at <= Date.now() && at > Date.now() - 30 * 86400000)) continue;
          if (list.some((s) => s.at >= at)) break;
          const result = await scene(f, [x, y]);
          if (result) {
            output[k] = [{ at, id: f.id, ...result }, ...list].slice(0, 10);
            break;
          }
        }
        ok++;
        console.log(k, output[k]?.[0]?.id ?? "no clear water scene");
      } catch (e) {
        console.warn(k, e.message);
      }
    }
  }
  await Promise.all([run(), run(), run()]);
  if (!ok) throw Error("Satellite check incomplete");
  return output;
}
