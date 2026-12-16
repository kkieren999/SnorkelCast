// Rebuild docs/kd490.json from NOAA CoastWatch. Run from the project root.
import fs from "node:fs";
const cache = process.argv[2];
if (!cache) throw Error("Provide a scratch directory");
const results = [];
// By default re-fetch only the dates in the study. For a new study pass
// --full for all days in Jan 2023 to Oct 2026. Monthly requests can be slow.
const windows = process.argv.includes("--full")
  ? Array.from({ length: 46 }, (_, i) => {
      const date = (d) =>
        new Date(Date.UTC(2023, i + d, 1)).toISOString().slice(0, 10);
      const start = date(0),
        end = new Date(Date.UTC(2023, i + 1, 0)).toISOString().slice(0, 10);
      return [start, end];
    })
  : JSON.parse(fs.readFileSync("docs/kd490.json")).map(([day]) => [day, day]);
for (const [start, end] of windows) {
  const file = cache + "/" + start + "-" + end + ".csv";
  if (!fs.existsSync(file)) {
    const query =
      "kd_490[(" +
      start +
      "T12:00:00Z):1:(" +
      end +
      "T12:00:00Z)][0][(-28.145)][(153.545)]";
    const r = await fetch(
      "https://coastwatch.noaa.gov/erddap/griddap/noaacwNPPVIIRSSQkd490Daily.csv?" +
        encodeURIComponent(query),
      { signal: AbortSignal.timeout(320000) },
    );
    if (!r.ok) throw Error(start + " HTTP " + r.status);
    const csv = await r.text();
    if (!csv.startsWith("time,altitude,latitude,longitude,kd_490"))
      throw Error(start);
    fs.writeFileSync(file, csv);
  }
  for (const row of fs
    .readFileSync(file, "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(2)) {
    const [time, alt, lat, lon, k] = row.split(",");
    const day = time.slice(0, 10);
    if (day < start || day > end || day <= results.at(-1)?.[0])
      throw Error(row);
    if (k === "NaN") continue;
    if (!(
      Number(alt) === 0 &&
      Math.abs(Number(lat) + 28.14375) < 0.0001 &&
      Math.abs(Number(lon) - 153.54375) < 0.0001 &&
      Number(k) >= 0.01 &&
      Number(k) <= 6
    ))
      throw Error(row);
    results.push([time.slice(0, 10), Math.round(Number(k) * 100000)]);
  }
}
fs.writeFileSync(cache + "/kd490.json", JSON.stringify(results) + "\n");
