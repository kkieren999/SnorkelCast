import terrain from "../docs/terrain.json" with { type: "json" };
import seasonal from "../docs/seasonal.json" with { type: "json" };
import basins from "../docs/waters.json" with { type: "json" };
import locations from "../docs/spot-waters.json" with { type: "json" };
import type { Site } from "./sites.ts";
import type { Hour } from "./model.ts";
import type { Reading } from "./provider.ts";
import { asUTC, claritySignal, hourMs, type Coast } from "./coast.ts";
import { tideAt } from "./tides.ts";
import { rainfall, evidence } from "./runoff.ts";

const rad = Math.PI / 180;
const cap = (v: number) => Math.max(0, Math.min(1, v));
const pct = (v: number) => Math.round(100 * cap(v));
export const weightsV2 = [35, 20, 15, 15, 5, 10];
export const components = [
  "Clarity",
  "Waves",
  "Surface",
  "Light at 3 m",
  "Comfort",
  "Offshore current",
];
export function solar(lat: number, lon: number, time: string) {
  const t = asUTC(time) + hourMs / 2;
  const n =
    1 +
    Math.floor(
      (t + 10 * hourMs - Date.UTC(+time.slice(0, 4), 0, 1)) / 86400000,
    );
  const g = (2 * Math.PI * (n - 1)) / 365;
  const eq =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const ha =
    ((Number(time.slice(11, 13)) + 0.5 - 12) * 15 + lon - 150 + eq / 4) * rad;
  return (
    Math.asin(
      Math.sin(lat * rad) * Math.sin(decl) +
        Math.cos(lat * rad) * Math.cos(decl) * Math.cos(ha),
    ) / rad
  );
}
// Linear wave dispersion with finite depth. Height is significant wave height,
// so this is a relative bed-motion screen rather than measured bottom flow.
export function bedVelocity(height: number, period: number, depth: number) {
  if (!(height >= 0 && period > 0 && depth > 0)) return null;
  const w = (2 * Math.PI) / period;
  let k = (w * w) / 9.81;
  for (let i = 0; i < 10; i++) {
    const x = k * depth,
      th = Math.tanh(x);
    k -= (k * th - (w * w) / 9.81) / (th + x * (1 - th * th));
  }
  return (Math.PI * height) / (period * Math.sinh(k * depth));
}
export function fetchDistance(fetch: number[], direction: number) {
  const u = direction / 22.5,
    i = Math.floor(u),
    f = u - i;
  return Math.round(fetch[i % 16] * (1 - f) + fetch[(i + 1) % 16] * f);
}
export function profile(s: Site) {
  const basin = locations[
    s.name as keyof typeof locations
  ] as keyof typeof basins;
  const [lat, lon, , , mouthLat, mouthLon] = basins[basin];
  const dx = 111 * (s.lon - mouthLon) * Math.cos(s.lat * rad),
    dy = 111 * (s.lat - mouthLat);
  const geo = terrain[s.name as keyof typeof terrain];
  return {
    basin,
    lat,
    lon,
    geo,
    ref: seasonal[basin],
    mouthKm: Math.hypot(dx, dy),
    bearing: Math.atan2(dx, dy) / rad,
  };
}
export function experience(
  s: Site,
  a: Hour,
  next: Reading | undefined,
  c: Coast,
  now: number,
) {
  const { r, h } = a,
    time = r.time,
    at = asUTC(time);
  const baseline = s.tidal ? a.outlook?.value : a.p?.value;
  if (
    !a.light ||
    baseline == null ||
    r.wind_speed_10m == null ||
    r.wind_direction_10m == null
  )
    return;
  const z = profile(s),
    m = Number(time.slice(5, 7)) - 1;
  const kd = z.ref.kd490.months[m],
    chl = z.ref.chla.months[m];
  const reach = fetchDistance(z.geo.fetch, r.wind_direction_10m);
  const angle = solar(s.lat, s.lon, time);
  // Open-Meteo returns preceding-hour totals and irradiance means.
  const end = next && asUTC(next.time) === at + hourMs ? next : undefined;
  const rain = end?.rain ?? null;
  const solarFlux = end?.shortwave_radiation ?? null;
  const radiation =
    solarFlux ??
    (r.cloud_cover == null
      ? null
      : 1000 *
        cap(Math.sin(angle * rad)) *
        (1 - 0.75 * cap(r.cloud_cover / 100) ** 3.4));
  const wind = r.wind_speed_10m;
  const chop = cap((wind - 3) / 30) * (0.32 + 0.68 * Math.sqrt(reach / 6000));
  const tide = tideAt(s, c, time.slice(0, 10), h);
  const change = tide.change;
  const tideStress = change == null ? null : cap(Math.abs(change) / 0.45);
  const current = r.ocean_current_velocity;
  const towards = r.ocean_current_direction;
  const along =
    current != null && towards != null
      ? current * Math.cos((towards - z.bearing) * rad)
      : null;
  const inland =
    c.inlandAt && c.inlandAt <= now + 60000 && now - c.inlandAt < 6 * hourMs
      ? c.inland?.[z.basin === "Fingal" ? "Tweed" : z.basin]
      : undefined;
  const local = a.p?.rain72 ?? a.outlook?.mm ?? 0;
  const tweed = ["Tweed", "Fingal"].includes(z.basin)
    ? evidence(c, time, now, local)
    : null;
  const travel = s.tidal
    ? 0
    : along != null && along > 0.1
      ? Math.min(36, Math.round(z.mouthKm / along))
      : 0;
  const lag = new Date(at + (10 - travel) * hourMs).toISOString().slice(0, 16);
  const upstream =
    (inland ? rainfall(inland.rain, lag) : null) ?? tweed?.rain ?? null;
  const soil = inland?.soil[lag] ?? null;
  const runoff = cap(
    Math.max(
      ((upstream ?? local) / 45) *
        (soil == null ? 1 : 0.7 + cap(soil / 0.5) * 0.6),
      (tweed?.flow ?? 0) / 25,
    ),
  );
  const transport = s.tidal
    ? Math.exp(-z.mouthKm / 10)
    : Math.exp(-z.mouthKm / 10) *
      (along == null ? 0.65 : 0.4 + 0.6 * cap(along / 1.2));
  const plume = cap(
    runoff * transport * (change == null ? 1 : change < 0 ? 1.1 : 0.9),
  );
  const scene = claritySignal(
    (z.basin === "Tweed" ? c.samples : c.regional?.[z.basin]) ?? [],
    Math.min(now, at),
  );
  const elevated = scene?.elevated && at - scene.latest.at <= 48 * hourMs;
  const waterDepth = z.geo.depth;
  const height = s.tidal ? null : r.wave_height;
  const period = r.wave_period;
  const ray =
    r.wave_direction == null
      ? null
      : fetchDistance(z.geo.fetch, r.wave_direction);
  const heightHere =
    height != null && ray != null
      ? height * (0.55 + 0.45 * Math.sqrt(ray / 6000))
      : null;
  const orbital =
    heightHere != null && period && waterDepth
      ? bedVelocity(heightHere, period, waterDepth)
      : null;
  const breaking = heightHere != null ? cap(heightHere / (0.78 * 3)) : null;
  const mobile = ["Tweed", "Pumicestone", "Tallebudgera"].includes(z.basin);
  const sediment =
    orbital == null ? null : cap(orbital / (mobile ? 0.42 : 0.65));
  const bed = s.tidal
    ? (tideStress ?? 0) * (0.35 + 0.2 * Math.exp(-z.mouthKm / 2))
    : (sediment ?? 0);
  const memory = a.p ? 1 - a.p.parts[1] / 100 : 0;
  const attenuation =
    kd +
    (0.16 * bed +
      0.25 * plume +
      0.12 * cap(local / 45) +
      0.08 * memory +
      (elevated ? 0.06 : 0));
  const transmission = Math.exp(-3 * attenuation);
  const clarity = pct(Math.exp(-3 * (attenuation - 0.04)));
  const light =
    radiation == null ? null : pct((radiation * transmission) / 560);
  const wave =
    heightHere == null
      ? null
      : pct(1 - 0.7 * cap((heightHere - 0.2) / 1.6) - 0.3 * (breaking ?? 0));
  const comfort =
    r.sea_surface_temperature == null
      ? null
      : pct(1 - Math.max(0, Math.abs(r.sea_surface_temperature - 25) - 2) / 9);
  const gust = r.wind_gusts_10m;
  const surface = pct(
    1 -
      0.65 * chop -
      0.15 * cap(((gust ?? wind) - 12) / 40) -
      0.2 * cap((rain ?? 0) / 4),
  );
  const flow = s.tidal || current == null ? null : pct(1 - current / 3);
  const parts = [clarity, wave, surface, light, comfort, flow];
  const used = parts.reduce<number>(
    (sum, v, i) => sum + (v == null ? 0 : weightsV2[i]),
    0,
  );
  const score = Math.round(
    parts.reduce<number>((sum, v, i) => sum + (v ?? 0) * weightsV2[i], 0) /
      used,
  );
  return {
    time,
    period,
    baseline,
    baseClarity: a.p?.clarity ?? null,
    score,
    parts,
    used,
    angle,
    radiation,
    solarFlux,
    transmission,
    attenuation,
    kd,
    chl,
    reach,
    orbital,
    breaking,
    sediment,
    mobile,
    plume,
    upstream,
    local,
    soil,
    travel,
    along,
    change,
    tideStress,
    scene,
    elevated,
    current,
    towards,
    rain,
    flow: tweed?.flow,
    cloud: r.cloud_cover,
    low: r.cloud_cover_low,
    diffuse: end?.diffuse_radiation,
    z,
    rawHeight: r.wave_height,
  };
}
export type Trial = NonNullable<ReturnType<typeof experience>>;
