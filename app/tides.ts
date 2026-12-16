import type { Coast, Tide } from "./coast.ts";
import type { Site } from "./sites.ts";
import type { Reading } from "./provider.ts";
import type { Day } from "./model.ts";

const stations = {
  tides: {
    name: "Gold Coast Seaway",
    lat: -27 - 56 / 60,
    lon: 153 + 25 / 60,
    slug: "gold-coast-seaway",
  },
  mooloolaba: {
    name: "Mooloolaba",
    lat: -26 - 41 / 60,
    lon: 153 + 8 / 60,
    slug: "mooloolaba",
  },
  noosa: {
    name: "Noosa Head",
    lat: -26 - 23 / 60,
    lon: 153.1,
    slug: "noosa-head",
  },
};
export function km(s: Site, lat: number, lon: number) {
  return Math.round(
    111 *
      Math.hypot(
        s.lat - lat,
        (s.lon - lon) * Math.cos((s.lat * Math.PI) / 180),
      ),
  );
}
export function tideStation(s: Site) {
  const key =
    s.region !== 0
      ? "tides"
      : s.name === "Little Cove"
        ? "noosa"
        : "mooloolaba";
  const t = stations[key];
  return { ...t, key, distance: km(s, t.lat, t.lon) } as const;
}
function valid(t?: Tide) {
  return t?.hours?.length === 24 &&
    t.hours.every((v) => Number.isFinite(v) && v > -2 && v < 5) &&
    Array.isArray(t.turns) &&
    t.turns.every(
      (v) =>
        Number.isInteger(v.minute) &&
        v.minute >= 0 &&
        v.minute < 1440 &&
        Number.isFinite(v.height),
    ) &&
    Number.isFinite(t.range)
    ? t
    : undefined;
}
export function tideAt(s: Site, coast: Coast, date: string, h: number) {
  const ref = tideStation(s);
  const series = coast[ref.key];
  const day = valid(series?.[date]);
  const nextDate = new Date(Date.parse(date) + 86400000)
    .toISOString()
    .slice(0, 10);
  const tomorrow = valid(series?.[nextDate]);
  const height = day?.hours[h];
  const following = h === 23 ? tomorrow?.hours[0] : day?.hours[h + 1];
  const next = day?.turns.find((t) => t.minute > h * 60);
  const turn = day ? (next ?? tomorrow?.turns[0]) : undefined;
  return {
    ref,
    day,
    height,
    turn,
    tomorrow: !next,
    change: height != null && following != null ? following - height : null,
  };
}
export function phase(change: number | null) {
  return change == null
    ? "No trend"
    : Math.abs(change) < 0.005
      ? "Little change"
      : change > 0
        ? "Rising"
        : "Falling";
}
// This describes wind and recent rain, never tidal current or swim safety.
export function outlook(rows: Reading[], i: number) {
  const r = rows[i];
  if (
    !r ||
    i < 72 ||
    !Number.isFinite(r.wind_speed_10m) ||
    !Number.isFinite(r.wind_gusts_10m)
  )
    return null;
  let mm = 0,
    mm24 = 0,
    weighted = 0;
  for (let lag = 1; lag <= 72; lag++) {
    const prior = rows[i - lag];
    if (
      !prior ||
      !Number.isFinite(prior.rain) ||
      prior.rain! < 0 ||
      Date.parse(r.time + "Z") - Date.parse(prior.time + "Z") !== lag * 3600000
    )
      return null;
    mm += prior.rain!;
    if (lag <= 24) mm24 += prior.rain!;
    weighted += prior.rain! * Math.exp(-lag / 36);
  }
  const grade = (x: number) => 100 * (1 - Math.min(1, Math.max(0, x)));
  const wind = grade((r.wind_speed_10m! - 4) / 31),
    gust = grade((r.wind_gusts_10m! - 10) / 40),
    rain = grade(weighted / 35);
  return {
    value: Math.round(0.45 * wind + 0.2 * gust + 0.35 * rain),
    parts: [0.45 * wind, 0.2 * gust, 0.35 * rain],
    mm,
    mm24,
  };
}
export function weatherWindow(day: Day, after: number) {
  return day.hours
    .flatMap((a, i) => {
      const b = day.hours[i + 1];
      return a.h >= after &&
        a.light &&
        b?.light &&
        b.h === a.h + 1 &&
        a.outlook &&
        b.outlook
        ? [{ start: a.h, value: (a.outlook.value + b.outlook.value) / 2 }]
        : [];
    })
    .sort((a, b) => b.value - a.value)[0];
}
export type Offshore = {
  at: number;
  name: string;
  lat: number;
  lon: number;
  hs: number;
  sst: number | null;
};
export function buoyKey(s: Site) {
  if (s.region === 0) return s.name === "Kings Beach" ? "54" : "4";
  if (s.region === 2 || s.name === "Snapper Rocks") return "4225";
  if (s.name === "Kirra Reef") return "4224";
  return s.name === "Tallebudgera Creek" || s.name === "Palm Beach Reef"
    ? "4221"
    : "4217";
}
const buoySites: Record<string, [string, number, number]> = {
  "4": ["Mooloolaba", -26.57, 153.18],
  "54": ["Caloundra", -26.85, 153.15],
  "4217": ["Gold Coast", -27.966, 153.442],
  "4221": ["Palm Beach", -28.1, 153.486],
  "4224": ["Bilinga", -28.142, 153.514],
  "4225": ["Tweed Heads", -28.177, 153.578],
};
export function offshoreReadings(csv: string, now: number) {
  const lines = csv.split(/\r?\n/);
  if (
    lines[1]?.replaceAll(" ", "").split(",").slice(0, 11).join() !==
    "Site,SiteNumber,Seconds,DateTime,Latitude,Longitude,Hs,Hmax,Tp,Tz,SST"
  )
    throw Error("Unexpected buoy format");
  const result: Record<string, Offshore> = {};
  for (const l of lines.slice(2)) {
    const [name, id, epoch, time, lat, lon, hs, , , , sst] = l
      .split(",")
      .map((x) => x.trim());
    if (!Object.hasOwn(buoySites, id)) continue;
    const [label, y, x] = buoySites[id],
      at = Number(epoch) * 1000;
    if (
      !name.startsWith(label) ||
      !(Math.abs(+lat - y) < 0.04 && Math.abs(+lon - x) < 0.04) ||
      at !== Date.parse(time + "+10:00") ||
      at > now ||
      now - at > 10800000 ||
      !(+hs > 0 && +hs < 30) ||
      result[id]?.at >= at
    )
      continue;
    result[id] = {
      at,
      name: label,
      lat: +lat,
      lon: +lon,
      hs: +hs,
      sst: sst && +sst > 0 && +sst < 45 ? +sst : null,
    };
  }
  return result;
}
