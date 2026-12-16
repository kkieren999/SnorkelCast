import { windAreas } from "./wind.mjs";
import { XMLParser, XMLValidator } from "fast-xml-parser";
export const rss =
  "https://reg.bom.gov.au/fwo/IDZ00070.warnings_marine_qld.xml";
export const nswRSS =
  "https://reg.bom.gov.au/fwo/IDZ00068.warnings_marine_nsw.xml";
export const gauges = {
  seaway: ["gold-coast-seaway", "045044A", "GOLD COAST SEAWAY"],
  mooloolaba: ["mooloolaba", "011008A", "MOOLOOLABA STORM SURGE"],
  noosa: ["noosa-head", "012023A", "NOOSA HEAD"],
};
async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw Error("Provider HTTP " + res.status);
  return res.text();
}
export function parseMarine(xml, now, nsw = false) {
  if (xml.includes("<!DOCTYPE") || XMLValidator.validate(xml) !== true)
    throw Error("Invalid RSS");
  const channel = new XMLParser({ isArray: (name) => name === "item" }).parse(
    xml,
  )?.rss?.channel;
  const at = Date.parse(channel?.lastBuildDate);
  if (
    !channel?.title?.includes(
      nsw
        ? "New South Wales / Australian Capital Territory - marine areas"
        : "Queensland - marine areas",
    ) ||
    channel.link !== (nsw ? nswRSS : rss) ||
    !Number.isFinite(at) ||
    at > now + 60000 ||
    now - at > 3600000
  )
    throw Error("Unverified marine feed");
  const items = (channel.item ?? []).map(({ title, link, pubDate }) => {
    const url = new URL(link);
    if (
      typeof title !== "string" ||
      !title.trim() ||
      !["http:", "https:"].includes(url.protocol) ||
      !["www.bom.gov.au", "reg.bom.gov.au", "bom.gov.au"].includes(url.hostname)
    )
      throw Error("Malformed warning");
    return {
      title,
      link,
      ...(pubDate && Number.isFinite(Date.parse(pubDate))
        ? { issued: Date.parse(pubDate) }
        : {}),
    };
  });
  return { at, items };
}
export async function warnings(nsw = false) {
  const feed = parseMarine(await get(nsw ? nswRSS : rss), Date.now(), nsw);
  for (const item of feed.items) {
    if (!/Marine Wind Warning Summary/i.test(item.title)) continue;
    const path = (nsw ? "/nsw" : "/qld") + "/warnings/marinewind.shtml";
    if (new URL(item.link).pathname !== path) continue;
    try {
      item.wind = windAreas(
        await get("https://reg.bom.gov.au" + path),
        item,
        nsw,
      );
    } catch (e) {
      console.warn("Unresolved wind summary", e.message);
    }
  }
  return feed;
}
export function parseTides(csv, key = "seaway") {
  if (
    ![
      gauges[key][1],
      gauges[key][2],
      "1000E",
      "LOWEST ASTRONOMICAL TIDE",
      "Data Type is Prediction",
    ].every((x) => csv.includes(x))
  )
    throw Error("Unrecognised tide source");
  const series = new Map();
  for (const line of csv.split(/\r?\n/)) {
    const [date, time, , v] = line.split(",").map((x) => x.trim());
    if (!/^\d\d\/\d\d\/\d{4}$/.test(date) || !v || !/^\d\d:\d\d$/.test(time))
      continue;
    const at = Date.parse(
      date.split("/").reverse().join("-") + "T" + time + ":00+10:00",
    );
    if (Number.isFinite(at) && Number.isFinite(+v) && +v > -2 && +v < 5)
      series.set(at, +v);
  }
  return series;
}
export async function tides(now, key = "seaway") {
  const station = gauges[key][0] + "-tide-gauge-predicted-interval-data";
  const day = 86400000;
  const base = Math.floor((now + 36000000) / day) * day - 36000000;
  const first = base - day,
    last = base + 15 * day;
  const catalog = JSON.parse(
    await get(
      "https://www.data.qld.gov.au/api/3/action/package_show?id=" + station,
    ),
  );
  const series = new Map();
  for (const year of new Set(
    [first, last].map((t) => new Date(t + 36000000).getUTCFullYear()),
  )) {
    const asset = catalog.result.resources.find(
      (a) => a.name.startsWith(String(year)) && a.url.endsWith(".csv"),
    );
    if (!asset || new URL(asset.url).origin !== "https://www.data.qld.gov.au")
      continue;
    for (const [at, h] of parseTides(await get(asset.url), key))
      series.set(at, h);
  }
  const days = {};
  for (let t = base; t < last; t += day) {
    const levels = Array.from({ length: 144 }, (_, i) =>
      series.get(t + i * 600000),
    );
    if (!levels.every(Number.isFinite)) continue;
    const turns = [];
    for (let i = 0; i < 144; i++) {
      const h = levels[i],
        before = series.get(t + (i - 1) * 600000);
      let j = i + 1;
      while (j < 150 && series.get(t + j * 600000) === h) j++;
      const after = series.get(t + j * 600000);
      if ((before < h && after < h) || (before > h && after > h))
        turns.push({ minute: i * 10, height: h, high: before < h });
      i = j - 1;
    }
    days[new Date(t + 36000000).toISOString().slice(0, 10)] = {
      turns,
      levels: levels.map((h) => Math.round(h * 1000)),
      hours: levels.filter((_, i) => i % 6 === 0),
      range: +(Math.max(...levels) - Math.min(...levels)).toFixed(3),
    };
  }
  if (!Object.keys(days).length) throw Error("No complete tide predictions");
  return days;
}

export async function buoyHistory(onReadings = () => {}) {
  const { parseWaves } = await import("../app/coast.ts");
  const csv = await get(
    "https://apps.des.qld.gov.au/data-sets/waves/wave-7dayopdata.csv",
  );
  const data = parseWaves(csv, Date.now());
  const { offshoreReadings } = await import("../app/tides.ts");
  onReadings(offshoreReadings(csv, Date.now()));
  if (!data["4224"].size) throw Error("No Bilinga readings");
  return Object.fromEntries(
    Object.entries(data).map(([id, m]) => [id, [...m]]),
  );
}

export function gaugeReading(csv, now) {
  const lines = csv.trim().split(/\r?\n/);
  if (
    lines[1]?.replaceAll(" ", "") !==
    "Site,Seconds,DateTime,WaterLevel,Prediction,Residual,Latitude,Longitude"
  )
    throw Error("Unknown level schema");
  const values = new Map();
  for (const l of lines.slice(2)) {
    const [station, seconds, time, measured, predicted, residual, lat, lon] =
      l.split(",");
    if (station !== "tweedsbj") continue;
    const at = Number(seconds) * 1000;
    if (
      at !== Date.parse(time + "+10:00") ||
      at > now ||
      now - at > 4 * 3600000 ||
      !(Math.abs(Number(lat) + 28.1721) <= 0.001) ||
      !(Math.abs(Number(lon) - 153.5577) <= 0.001)
    )
      continue;
    if (
      ![measured, predicted, residual].every(
        (v) => v?.trim() && Number.isFinite(+v) && +v > -2 && +v < 5,
      ) ||
      Math.abs(+measured - predicted - residual) > 0.005
    )
      continue;
    values.set(at, +measured);
  }
  const at = Math.max(...values.keys());
  if (!Number.isFinite(at)) throw Error("No recent Tweed level");
  return { at, height: values.get(at), previous: values.get(at - 3600000) };
}
export async function tweedLevel() {
  return gaugeReading(
    await get(
      "https://apps.des.qld.gov.au/data-sets/storm-tides/stdtide-7dayopdata.csv",
    ),
    Date.now(),
  );
}
