// Rebuild docs/kd490.json from NOAA CoastWatch. Run from the project root.
import fs from "node:fs";
const cache = process.argv[2];
if (!cache) throw Error("Provide a scratch directory");
const results = [];
// A ten-day stride on the ERDDAP time axis, reset each year.
const scenes = process.argv.includes("--scenes");
const windows = scenes
  ? JSON.parse(fs.readFileSync("docs/matches.json"))
      .filter(
        ({ date }, i) =>
          date <= "2026-11-06" && (date >= "2026" || i % 3 === 0),
      )
      .map(({ date }) => [date, date, 1])
  : [2023, 2024, 2025, 2026].map((year) => [
      year + "-01-01",
      year + (year === 2026 ? "-10-31" : "-12-31"),
      10,
    ]);
for (const [start, end, stride] of windows) {
  const file = cache + "/" + start + "-" + end + "-" + stride + ".csv";
  if (!fs.existsSync(file)) {
    const query =
      "kd_490[(" +
      start +
      "T12:00:00Z):" +
      stride +
      ":(" +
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
    if (scenes && day !== start) continue;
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
fs.writeFileSync(
  cache + (scenes ? "/coincident.json" : "/kd490.json"),
  JSON.stringify(results) + "\n",
);
