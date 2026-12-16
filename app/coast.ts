import type { Offshore } from "./tides.ts";
import type { Catchment } from "./runoff.ts";
import type { Data } from "./provider.ts";
export type Sample = {
  at: number;
  id: string;
  index: number;
  coverage: number;
};
export type Tide = {
  levels?: number[];
  hours: number[];
  turns: { minute: number; height: number; high: boolean }[];
  range: number;
};
export type Bulletin = {
  at: number;
  items: {
    title: string;
    link: string;
    wind?: { label: string; areas: string }[];
    unresolved?: boolean;
  }[];
};
export type Coast = Catchment & {
  trials?: import("./validation.ts").Archive;
  offshore?: Record<string, Offshore>;
  buoys?: Record<string, [number, number][]>;
  marine?: Bulletin;
  nswMarine?: Bulletin;
  tides?: Record<string, Tide>;
  mooloolaba?: Record<string, Tide>;
  noosa?: Record<string, Tide>;
  tweedLevel?: { at: number; height: number; previous?: number };

  samples?: Sample[];
  regional?: Record<string, Sample[]>;
  inlandAt?: number;
  inland?: Record<
    string,
    { rain: Record<string, number>; soil: Record<string, number> }
  >;
};
export type Waves = Map<number, number>;
export const hourMs = 3600000;
export const asUTC = (time: string) => Date.parse(time + "+10:00");
// BOM can keep cancellation notices in the current RSS channel. Classify
// each headline independently, never clear other items by product or state.
export function isCancellation({ title }: Bulletin["items"][number]) {
  const headline = title
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:\d{1,2}\/)?\d{1,2}:\d{2} (?:A?E[SD]T|UTC|GMT) /i, "");
  return (
    /^Cancellation of (?:the )?(?:[a-z-]+ ){0,8}Warning\b/i.test(headline) &&
    headline.match(/\bwarnings?\b/gi)?.length === 1 &&
    !/\b(?:partial|except|continues?|remains?|current|active|reissued|renewed|watch|alert|summary|still)\b/i.test(
      headline,
    )
  );
}
export function marineStatus(feed: Bulletin | undefined, now: number) {
  if (
    !feed ||
    !Array.isArray(feed.items) ||
    !Number.isFinite(feed.at) ||
    feed.at > now + 60000
  )
    return "unknown";
  if (feed.items.some((item) => !isCancellation(item)))
    return now - feed.at <= 20 * 60000 ? "alert" : "unconfirmed";
  return now - feed.at <= 20 * 60000 ? "quiet" : "unknown";
}
export function claritySignal(samples: Sample[], at: number) {
  const [latest, ...past] = samples.filter(
    (x) =>
      x.coverage >= 80 &&
      Number.isFinite(x.index) &&
      Math.abs(x.index) <= 1 &&
      x.at <= at &&
      at - x.at <= 120 * 24 * hourMs,
  );
  if (!latest) return null;
  const sorted = past.map((x) => x.index).sort((a, b) => a - b);
  const fresh = at - latest.at <= 48 * hourMs;
  const enough = sorted.length >= 5;
  const elevated =
    fresh && enough && latest.index > sorted[Math.floor(0.75 * sorted.length)];
  return { latest, fresh, enough, elevated, count: past.length };
}
export function parseWaves(csv: string, now: number) {
  const lines = csv.trim().split(/\r?\n/);
  if (
    lines[1]?.replaceAll(" ", "").split(",").slice(0, 7).join() !==
    "Site,SiteNumber,Seconds,DateTime,Latitude,Longitude,Hs"
  )
    throw Error("Unexpected buoy schema");
  const maps: Record<string, Waves> = { "4224": new Map(), "4221": new Map() };
  const duplicates = new Set<string>();
  for (const line of lines.slice(2)) {
    const [name, station, epoch, time, lat, lon, hs] = line
      .split(",")
      .map((v) => v.trim());
    const at = asUTC(time),
      key = station + time;
    if (
      !Object.hasOwn(maps, station) ||
      !Number.isFinite(at) ||
      at !== Number(epoch) * 1000 ||
      at % hourMs !== 0 ||
      at > now ||
      now - at > 8 * 24 * hourMs
    )
      continue;
    const kirra = station === "4224";
    if (
      !name.startsWith(kirra ? "Bilinga" : "Palm Beach") ||
      !(
        Math.abs(Number(lat) - (kirra ? -28.142 : -28.1)) < 0.02 &&
        Math.abs(Number(lon) - (kirra ? 153.514 : 153.486)) < 0.02
      )
    )
      continue;
    if (maps[station].has(at)) {
      duplicates.add(key);
      maps[station].delete(at);
    }
    if (!duplicates.has(key) && Number(hs) > 0 && Number(hs) < 30)
      maps[station].set(at, Number(hs));
  }
  return maps;
}
export function correction(errors: number[], lead: number) {
  if (
    errors.length !== 3 ||
    !errors.every(Number.isFinite) ||
    lead <= 0 ||
    lead > 12
  )
    return 0;
  return (
    Math.min(0.6, Math.max(-0.6, [...errors].sort((a, b) => a - b)[1])) *
    Math.exp(-lead / 6)
  );
}
export function refine(data: Data, obs: Waves | undefined, now: number) {
  const times = data.rows.map((r) => asUTC(r.time));
  const last = times.findLastIndex((t) => t <= now && obs?.has(t));
  const at = times[last];
  const live = last >= 2 && now - at <= 3 * hourMs;
  const errors = live
    ? [0, 1, 2].map((i) => {
        const h = data.rows[last - i].wave_height,
          v = obs?.get(at - i * hourMs);
        return h != null && v != null && times[last - i] === at - i * hourMs
          ? v - h
          : NaN;
      })
    : [];
  const ready = live && errors.every(Number.isFinite);
  const rows = data.rows.map((r, i) => {
    const base = r.wave_height,
      t = times[i];
    if (base == null) return r;
    const observed = t <= now ? obs?.get(t) : undefined;
    const delta = ready ? correction(errors, (t - at) / hourMs) : 0;
    if (observed == null && !delta) return r;
    const height = observed ?? Math.max(0.05, base + delta);
    return {
      ...r,
      wave_height: +height.toFixed(3),
      offshore: base,
      origin: observed != null ? "buoy" : "adjusted",
    };
  });
  return { data: { ...data, rows }, at, value: obs?.get(at), ready, live };
}
