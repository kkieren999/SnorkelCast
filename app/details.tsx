import { unsettled, alternateClarity } from "./optics";
import {
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  Waves,
  Wind,
  Thermometer,
  Eye,
  CloudRain,
  Navigation,
  Sun,
  ArrowRightLeft,
  Activity,
  Anchor,
  ChartNoAxesCombined,
  Info,
  ShieldAlert,
  ThermometerSun,
  Cloud,
  Timer,
  ChevronDown,
} from "lucide-react";
import {
  type Day,
  type Hour,
  factors,
  weights,
  band,
  labels,
  colors,
} from "./model";
import { clock, span } from "./chart";
import {
  mapLink,
  type Site,
  unsupported,
  sites as sitesForMethod,
} from "./sites";
import type { Reading } from "./provider";
const dir = (d: number | null) =>
  d == null
    ? ""
    : "N NE E SE S SW W NW".split(" ")[Math.round(d / 45) % 8] +
      " · " +
      d +
      "°";
export function Conditions({
  kirra,
  tidal,
  a,
  prev,
  day,
}: {
  kirra?: boolean;
  tidal: boolean;
  day: Day;
  a: Hour;
  prev?: Reading;
}) {
  const { r, p, h } = a;
  const levels = day.hours.map((v) => v.r.sea_level_height_msl);
  const full =
    levels.length === 24 && levels.every((v): v is number => v != null);
  const high = full ? Math.max(...levels) : null,
    low = full ? Math.min(...levels) : null;
  function item(
    Icon: typeof Wind,
    label: string,
    key: Exclude<keyof Reading, "time" | "origin" | "offshore">,
    unit: string,
    note = "",
    direction = false,
  ) {
    const n = r[key],
      last = prev?.[key];
    return (
      <div className="metric">
        <Icon />
        <div>
          {label}
          {note && n != null && <small>{note}</small>}
        </div>
        <b>
          {n == null
            ? "Unavailable"
            : direction
              ? dir(n)
              : (key === "wave_height" ? n.toFixed(2) : n) + " " + unit}
        </b>
        {!direction && n != null && last != null && (
          <small title="Change from previous hour">
            {n > last ? (
              <ArrowUpRight aria-label="Rising" />
            ) : n < last ? (
              <ArrowDownRight aria-label="Falling" />
            ) : (
              <ArrowRight aria-label="Steady" />
            )}
          </small>
        )}
      </div>
    );
  }
  return (
    <section className="card metrics">
      <div className="row">
        <h2>Conditions</h2>
        <strong>{clock(h)}</strong>
      </div>
      {item(
        Waves,
        "Wave height",
        "wave_height",
        "m",
        r.origin === "buoy"
          ? "Buoy observation"
          : r.origin === "adjusted"
            ? "Buoy-adjusted"
            : "Offshore model",
      )}
      {item(
        Wind,
        "Wind speed",
        "wind_speed_10m",
        "km/h",
        dir(r.wind_direction_10m),
      )}
      {item(
        Thermometer,
        "Water temp",
        "sea_surface_temperature",
        "°C",
        tidal
          ? "Offshore model"
          : r.sea_surface_temperature! >= 25
            ? "Warm"
            : r.sea_surface_temperature! >= 21
              ? "Mild"
              : "Cool",
      )}
      {tidal ? (
        item(CloudRain, "Rain", "rain", "mm", "Hourly model")
      ) : (
        <div className="metric">
          <Eye />
          <div>
            Clarity potential
            <small>{kirra ? "Low confidence" : "Model estimate"}</small>
          </div>
          <b>
            {p ? labels[band(p.clarity)] + " · " + p.clarity : "Unavailable"}
          </b>
        </div>
      )}
      {item(
        ArrowRightLeft,
        tidal ? "Offshore current" : "Current",
        "ocean_current_velocity",
        "km/h",
        r.ocean_current_direction != null
          ? "Towards " + dir(r.ocean_current_direction)
          : "Offshore",
      )}
      <details>
        <summary>
          More conditions <ChevronDown />
        </summary>
        {item(Waves, "Swell height", "swell_wave_height", "m")}
        {item(Timer, "Swell period", "swell_wave_period", "s")}
        {item(Navigation, "Swell from", "swell_wave_direction", "", "", true)}
        {item(Waves, "Wind waves", "wind_wave_height", "m")}
        {item(Wind, "Wind gusts", "wind_gusts_10m", "km/h")}
        {item(ThermometerSun, "Air temp", "temperature_2m", "°C")}
        {item(Sun, "UV index", "uv_index", "")}
        {item(Cloud, "Cloud cover", "cloud_cover", "%")}
        <div className="metric">
          <CloudRain />
          Past 24h rain
          <b>
            {a.outlook
              ? a.outlook.mm24.toFixed(1) + " mm"
              : p
                ? p.rain24.toFixed(1) + " mm"
                : "Unavailable"}
          </b>
        </div>
        {item(
          Anchor,
          "Sea level",
          "sea_level_height_msl",
          "m",
          "Relative to mean",
        )}
        <p>
          {high != null && low != null && (
            <>
              Offshore daily high {clock(levels.indexOf(high))}, low{" "}
              {clock(levels.indexOf(low))}, range {(high - low).toFixed(2)}{" "}
              m.{" "}
            </>
          )}
          Includes tidal effects. Local tide times and reef currents are
          unknown. Arrows compare the previous hour.
        </p>
      </details>
    </section>
  );
}
export function Safety({ s, marine }: { s: Site; marine: string }) {
  return (
    <aside id="safety">
      <ShieldAlert />
      <div>
        <b>Suitability only. {marine}. Closure status unknown.</b> Check{" "}
        <a
          href={
            s.region === 2
              ? "https://www.bom.gov.au/nsw/warnings/"
              : "https://www.bom.gov.au/qld/warnings/"
          }
        >
          BOM marine warnings
        </a>{" "}
        and{" "}
        <a
          href={
            s.beach
              ? "https://beachsafe.org.au/beach/qld/gold-coast/" + s.beach
              : "https://beachsafe.org.au/"
          }
        >
          Beachsafe
        </a>{" "}
        before going. Respect closures, check currents, breaking surf, entry and
        exit in person and snorkel with a buddy.
      </div>
    </aside>
  );
}
export function History({
  a,
  day,
  s,
  grid,
}: {
  a: Hour;
  day: Day;
  s: Site;
  grid: string;
}) {
  const p = a.p;
  if (!p)
    return (
      <section className="card">
        This hour lacks required weather, wave or history data. No score is
        available.
      </section>
    );
  const hist = Array.from({ length: 28 }, (_, i) =>
    Math.round(
      (p.history.slice(i * 6, i * 6 + 6).reduce((a, b) => a + b) * 100) / 6,
    ),
  );
  return (
    <>
      <section className="card more">
        <h2>
          <Activity />
          Wave disturbance
        </h2>
        <p>Previous seven days · 6-hour averages</p>
        <div className="bars">
          {hist.map((n, i) => (
            <i
              key={i}
              title={n + "% disturbance"}
              style={{
                height: Math.max(1, n) + "%",
                background: n > 60 ? "#eba54e" : "var(--line)",
              }}
            />
          ))}
        </div>
        <div className="row">
          <small>7 days ago</small>
          <small>Selected hour</small>
        </div>
        <p>
          {p.parts[1] < 60 || (s.station === "4224" && unsettled(p))
            ? "Recent wave energy may still be keeping sand suspended."
            : "Recent wave energy suggests less disruption to clarity."}{" "}
          Each disturbance loses about 63% of its influence after {s.recovery}{" "}
          hours.
        </p>
        {s.station === "4224" && (
          <p>
            Clarity potential is {p.clarity}/100 with 24-hour recovery and{" "}
            {alternateClarity(p) ?? "—"}/100 with 48-hour recovery. A slower
            response can delay both clearing and clouding.
          </p>
        )}
      </section>
      <section className="card more">
        <h2>
          <ChartNoAxesCombined />
          Daylight summary
        </h2>
        <div className="stats">
          {[
            ["Peak", day.peak],
            ["Average", day.average],
            ["Trend", day.trend],
          ].map(([l, n]) => (
            <div key={l}>
              {l}
              <b>{n}</b>
            </div>
          ))}
        </div>
        <p>
          {day.window && "Selected two hours · " + span(day.window.start)}
          <br />
          Largest average reduction · {day.limit}
        </p>
        <p>
          {day.complete
            ? "Complete hourly scores"
            : "Partial daylight coverage"}{" "}
          · Local effects remain unresolved.
        </p>
      </section>
      <details className="card breakdown">
        <summary>
          <Info /> Why this score? <ChevronDown />
        </summary>
        {factors.map((f, i) => (
          <div className="factor" key={f}>
            <b>
              {f} · {weights[i]}%
            </b>
            <div>
              <i
                style={{
                  width: p.parts[i] + "%",
                  background: colors[band(p.parts[i])],
                }}
              />
            </div>
            {p.parts[i]}/100
          </div>
        ))}
        <p>
          Surface {p.surface}/100 · Clarity potential {p.clarity}/100.{" "}
          {factors[p.limit]} costs the most points. Strongest factor grade comes
          from {factors[p.parts.indexOf(Math.max(...p.parts))].toLowerCase()}.
        </p>
        <p>
          {s.description} Directional adjustment reduces wave height and wind
          speed by up to {Math.round(s.shelter * 100)}%. No direct turbidity or
          discharge readings. {grid}.
        </p>
      </details>
    </>
  );
}
export function Method() {
  return (
    <article className="card more">
      <h1>How it works</h1>
      <p>
        SnorkelCast estimates recreational suitability, not safety or visibility
        in metres. It has not been validated against observed visibility. The
        forecast blends models with recent buoy observations.
      </p>
      <h2>From sea state to a score</h2>
      <p>
        Each factor starts at 100. Penalties rise linearly to the limits below.
        Grades are rounded and bounded at 0–100 before weighting.
      </p>
      <ul>
        <li>30% wave height, from 0.25 to 1.9 m after directional shelter.</li>
        <li>
          30% disturbance over 168 prior hours. Use the larger of total sea or
          swell height squared times period, capped at 22 m²s, then average with
          exponential decay. This proxy captures long swell without adding it
          twice.
        </li>
        <li>25% wind, from 4 to 35 km/h after shelter.</li>
        <li>
          15% prior rain, up to 35 mm with a 36-hour exponential decay time.
          Local rain is a weak proxy for runoff.
        </li>
      </ul>
      <p>
        Clarity combines history and rain. Surface combines wind and waves. Each
        is rescaled to 100. Comfort is a separate temperature guide. Daylight
        windows start with the highest average of two consecutive full daylight
        hours. The earliest wins a tie. On later updates the selected window
        stays unless it loses a usable hour or another pair beats it by at least
        three points on the new forecast. Near-peak periods group consecutive
        hours within three points of the highest individual daylight score. A
        close call means multiple pairs are less than three points below the top
        average. This describes timing uncertainty, separate from data
        confidence. Night scores describe environmental conditions only.
      </p>
      <p>
        {labels
          .map(
            (l, i) =>
              l +
              " " +
              ["0–24", "25–44", "45–59", "60–74", "75–89", "90–100"][i],
          )
          .join(" · ")}
      </p>
      <h2>Local assumptions</h2>
      {sitesForMethod.map((s) => (
        <p key={s.name}>
          <a
            href={
              s.slug
                ? "https://experiencegoldcoast.com/places-to-go/" + s.slug
                : mapLink(s)
            }
          >
            {s.name}
          </a>{" "}
          ({s.lat}, {s.lon}). {s.description}{" "}
          {s.tidal ? (
            "Tide and offshore forecasts with a separate wind and rain index. Local flow is unresolved."
          ) : (
            <>
              Assumed open bearing {s.facing}°, maximum reduction{" "}
              {Math.round(s.shelter * 100)}% from the opposite direction,
              interpolated by cosine. Wave memory decays over {s.recovery}{" "}
              hours.
            </>
          )}
        </p>
      ))}
      <p>
        Unsupported pending local current, access and exposure evidence ·{" "}
        {unsupported}.
      </p>
      <h2>Local observations</h2>
      <p>
        Queensland’s{" "}
        <a href="https://www.data.qld.gov.au/dataset/coastal-data-system-near-real-time-wave-data">
          wave buoys
        </a>{" "}
        supply significant wave height on the hour. Kirra uses Bilinga, about
        3.5 km away. Palm Beach uses its own buoy. Three recent hourly
        differences from the offshore model give a median correction capped at
        ±0.6 m. It fades with a six-hour decay time and stops after 12 hours.
        Gaps in the last three readings or a reading older than three hours
        disable forward correction and lower confidence. Swell and period remain
        modelled.
      </p>
      <p>
        <a href="https://www.data.qld.gov.au/dataset/gold-coast-seaway-tide-gauge-predicted-interval-data">
          Maritime Safety Queensland
        </a>{" "}
        provides Gold Coast Seaway, Mooloolaba and Noosa Head tide predictions
        every ten minutes above lowest astronomical tide (LAT). The Seaway is a
        regional reference for the Gold Coast and northern NSW. Creek and
        harbour levels can lag or differ from coastal predictions. Wind and rain
        scores for tidal locations describe weather only. Local levels, currents
        and timing may differ. Tides do not change the score.
      </p>
      <p>
        At Kirra, Sentinel-2 measures water colour over a 400 m square about 1.4
        km north of the site pin. We compare the median red minus green
        reflectance divided by their sum with earlier usable scenes. At least
        80% of pixels must pass water and brightness checks. An index above the
        upper quartile of at least five earlier scenes flags possible turbidity
        and reduces confidence for up to 48 hours. Colour alone never increases
        the score. Clouds, bottom reflectance and glare limit interpretation.
      </p>
      <p>
        The <a href="https://reg.bom.gov.au/rss/">Bureau of Meteorology</a>{" "}
        Queensland and NSW marine feeds are scheduled for checks every five
        minutes. This page requests updates every minute while visible. Warnings
        are matched by coastal waters, council or forecast district. A warning
        for part of an area can cover fewer spots than shown. Warning status
        never changes predicted windows or rankings. Feeds older than 20 minutes
        cannot clear warnings. Updates can be delayed. Always check the Bureau
        directly.
      </p>
      <h2>Kirra clarity validation</h2>
      <p>
        We compared 164 dates with paired Sentinel-2 water samples in 2023–26.
        On 40 withheld dates in 2026, adding catchment rain and river discharge
        did not consistently improve agreement with the two water-colour
        measures. The clarity component therefore keeps its existing weights and
        has low confidence. Satellite contrast above either historical upper
        quartile, 20 mm of modelled rain in 72 hours at Kirra or near Uki, or a
        Tweed daily mean of 10 m³/s at Uki lowers overall confidence. We also
        lower confidence when a slower recovery model disagrees about whether
        wave history is good. Monthly sand records end in January 2024. Today's
        pumping status is unknown.{" "}
        <a href="https://github.com/kkieren999/SnorkelCast/blob/main/docs/clarity.md">
          See the audit and limitations
        </a>
        .
      </p>
      <h2>Data quality and confidence</h2>
      <p>
        <a href="https://open-meteo.com/en/docs">Weather</a> and{" "}
        <a href="https://open-meteo.com/en/docs/marine-weather-api">marine</a>{" "}
        model grids can be many kilometres away. Hourly values can include
        interpolation. Moderate confidence means complete scores today or the
        next two days. Later, partial or stale forecasts have low confidence.
        Missing required inputs suppress scores. Tides, currents, temperatures
        and UV are contextual only.
      </p>
      <p>
        All weights, thresholds and local adjustments are experimental. Access
        and closures remain unverified.
      </p>
    </article>
  );
}
