// Rebuild docs/kd490.json from NOAA CoastWatch. Run from the project root.
import fs from "node:fs";
const cache = process.argv[2];
if (!cache) throw Error("Provide a scratch directory");
const results = [];
for (let i = 0; i < 46; i++) {
  const date = (d) =>
    new Date(Date.UTC(2023, i + d, 1)).toISOString().slice(0, 10);
  const start = date(0),
    end = new Date(Date.UTC(2023, i + 1, 0)).toISOString().slice(0, 10);
  const file = cache + "/" + start + ".csv";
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
      { signal: AbortSignal.timeout(180000) },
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
