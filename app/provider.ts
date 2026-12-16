import { zone, type Site } from "./sites.ts";
const weather = {
  shortwave_radiation: "W/m²",
  diffuse_radiation: "W/m²",
  cloud_cover_low: "%",
  cloud_cover_mid: "%",
  cloud_cover_high: "%",
  temperature_2m: "°C",
  rain: "mm",
  wind_speed_10m: "km/h",
  wind_direction_10m: "°",
  wind_gusts_10m: "km/h",
  uv_index: "",
  cloud_cover: "%",
};
const marine = {
  wave_height: "m",
  wave_direction: "°",
  wave_period: "s",
  swell_wave_height: "m",
  swell_wave_direction: "°",
  swell_wave_period: "s",
  wind_wave_height: "m",
  sea_surface_temperature: "°C",
  ocean_current_velocity: "km/h",
  ocean_current_direction: "°",
  sea_level_height_msl: "m",
};
export type Reading = Record<
  | Exclude<
      keyof typeof weather,
      | "shortwave_radiation"
      | "diffuse_radiation"
      | "cloud_cover_low"
      | "cloud_cover_mid"
      | "cloud_cover_high"
    >
  | keyof typeof marine,
  number | null
> &
  Partial<
    Record<
      | "shortwave_radiation"
      | "diffuse_radiation"
      | "cloud_cover_low"
      | "cloud_cover_mid"
      | "cloud_cover_high",
      number | null
    >
  > & { time: string; offshore?: number; origin?: string };
export type Data = {
  at: number;
  rows: Reading[];
  sun: Record<string, [string, string]>;
  marinePoint?: string;
  grid: string;
};
export const interval = 30 * 60000;
export const stale = (data: Data, now: number) => now - data.at >= 2 * interval;
export function local(now: number) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute;
}
async function request(group: Site[], sea: boolean) {
  const fields = sea ? marine : weather;
  const params = new URLSearchParams({
    latitude: group.map((s) => s.lat).join(","),
    longitude: group.map((s) => s.lon).join(","),
    hourly: Object.keys(fields).join(","),
    ...(!sea && { daily: "sunrise,sunset" }),
    past_days: "7",
    forecast_days: "7",
    timezone: zone,
  });
  const url =
    (sea
      ? "https://marine-api.open-meteo.com/v1/marine"
      : "https://api.open-meteo.com/v1/forecast") +
    "?" +
    params;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(16000),
    cache: "no-store",
  });
  if (!res.ok)
    throw Error(
      res.status === 429
        ? "Request limit reached. Please wait before retrying."
        : "Open-Meteo returned " + res.status,
    );
  const payload = await res.json();
  const values = Array.isArray(payload) ? payload : [payload];
  if (values.length !== group.length) throw Error("Incomplete location batch");
  return values.map((j, i) => {
    if (j.location_id != null && j.location_id !== i)
      throw Error("Unexpected site order");
    return parse(j, fields);
  });
}
function parse(j: any, fields: typeof weather | typeof marine) {
  if (j.timezone !== zone || !Array.isArray(j.hourly?.time))
    throw Error("Unexpected forecast format");
  const map = new Map<string, Record<string, number | null>>();
  j.hourly.time.forEach((time: string, i: number) => {
    if (map.has(time)) throw Error("Conflicting forecast timestamps");
    map.set(
      time,
      Object.fromEntries(
        Object.entries(fields).map(([k, unit]) => {
          const v = j.hourly[k]?.[i];
          const signed = [
            "sea_level_height_msl",
            "sea_surface_temperature",
            "temperature_2m",
          ].includes(k);
          return [
            k,
            j.hourly_units?.[k] === unit &&
            Number.isFinite(v) &&
            (signed || v >= 0) &&
            (unit !== "°" || v <= 360)
              ? v
              : null,
          ];
        }),
      ),
    );
  });
  return {
    map,
    daily: j.daily,
    point: j.latitude.toFixed(3) + ", " + j.longitude.toFixed(3),
  };
}
export async function retrieve(s: Site): Promise<Data> {
  return (await retrieveGroup([s]))[0]();
}
export async function retrieveGroup(group: Site[]) {
  const tidal = group[0].tidal;
  if (group.some((s) => s.tidal !== tidal)) throw Error("Mixed forecast types");
  const [w, m] = await Promise.all([
    request(group, false),
    request(group, true).catch(() => undefined),
  ]);
  return w.map((weather, i) => () => combine(weather, m?.[i], tidal));
}
function combine(
  w: ReturnType<typeof parse>,
  m?: ReturnType<typeof parse>,
  tidal = false,
): Data {
  const sun: Data["sun"] = {};
  w.daily.time.forEach((d: string, i: number) => {
    const a = w.daily.sunrise[i],
      b = w.daily.sunset[i];
    if (a?.startsWith(d) && b?.startsWith(d) && a < b) sun[d] = [a, b];
  });
  const today = local(Date.now()).slice(0, 10);
  if (!sun[today]) throw Error("Missing daylight hours for today");
  const rows = Array.from(
    w.map,
    ([time, r]) => ({ time, ...r, ...m?.map.get(time) }) as Reading,
  ).sort((a, b) => a.time.localeCompare(b.time));
  if (
    !rows.some(
      (r) =>
        (tidal || !m || r.wave_height != null) &&
        r.wind_speed_10m != null &&
        r.time.startsWith(today),
    )
  )
    throw Error("No current forecast data");
  return {
    at: Date.now(),
    rows,
    sun,
    marinePoint: m?.point,
    grid: "Weather " + w.point + (m ? " · Marine " + m.point : ""),
  };
}
