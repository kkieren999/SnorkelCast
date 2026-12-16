// 10 am AEST hindcasts for the professional monitoring visits in docs/optics.md.
import { score } from "../app/model.ts";
import { sites } from "../app/sites.ts";
import { shiftDate } from "../app/runoff.ts";
const windows = [
  ["2017-05-16", 1],
  ["2018-05-29", 1],
  ["2019-05-24", 1],
  ["2020-07-06", 5],
  ["2021-05-17", 3],
  ["2022-06-01", 2],
  ["2023-05-02", 2],
  ["2023-06-08", 1],
];
async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw Error("HTTP " + response.status);
  return (await response.json()).hourly;
}
for (const [date, days] of windows) {
  try {
    const query =
      "?latitude=-28.163635&longitude=153.540308&timezone=Australia%2FBrisbane&start_date=" +
      shiftDate(date, -7) +
      "&end_date=" +
      shiftDate(date, days - 1) +
      "&hourly=";
    const sea = await get(
      "https://marine-api.open-meteo.com/v1/marine" +
        query +
        "wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_direction,swell_wave_period",
    );
    const weather = await get(
      "https://archive-api.open-meteo.com/v1/archive" + query + "rain",
    );
    const rows = sea.time.map((time, i) => {
      if (weather.time[i] !== time) throw Error("Misaligned series");
      // Only clarity components are used, which are independent of wind.
      return {
        ...Object.fromEntries(Object.entries(sea).map(([k, v]) => [k, v[i]])),
        rain: weather.rain[i],
        wind_direction_10m: 0,
        wind_speed_10m: 0,
      };
    });
    for (let i = 178; i < rows.length; i += 24) {
      const p = score(sites[0], rows.slice(i - 168, i + 1));
      console.log(rows[i].time, p?.clarity ?? "Unavailable");
    }
  } catch (error) {
    console.warn(date, error.message);
    process.exitCode = 1;
  }
}
