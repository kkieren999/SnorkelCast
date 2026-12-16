import { useState, useMemo } from "react";
import { ChartNoAxesCombined, ClipboardList, FlaskConical } from "lucide-react";
import { components, experience, type Trial, bedVelocity } from "./experience";
import {
  assess,
  calibration,
  paired,
  tuned,
  bands,
  type Report,
} from "./validation";
import { local, type Data } from "./provider";
import { asUTC, type Coast } from "./coast";
import type { Day, Hour } from "./model";
import type { Site } from "./sites";
import { clock, span } from "./chart";
import { plan } from "./planning";
import { tideStation } from "./tides";
import { shiftDate } from "./runoff";
import pumping from "../docs/pumping.csv?raw";
import "./trial.css";
const storage = "sc-field-v1";
const units = (x: number | null | undefined, d = 1, u = "") =>
  x == null || !Number.isFinite(x) ? "Unavailable" : x.toFixed(d) + u;
const months = pumping
  .trim()
  .split("\n")
  .slice(1)
  .reverse()
  .map((line) => line.split(","));
function Sand() {
  const [i, choose] = useState(0);
  const row = months[i];
  return (
    <div className="sandlog">
      <b>Tweed bypass archive</b>
      <label>
        Delivery month
        <select value={i} onChange={(e) => choose(+e.target.value)}>
          {months.map((v, j) => (
            <option key={v[0]} value={j}>
              {v[0]}
            </option>
          ))}
        </select>
      </label>
      <p>
        {Number(row[6]).toLocaleString("en-AU")} m³ pumped ·{" "}
        {["Duranbah", "Snapper East", "Kirra", "Greenmount", "Snapper West"]
          .flatMap((name, j) =>
            Number(row[j + 1]) > 0
              ? [
                  name +
                    " " +
                    Number(row[j + 1]).toLocaleString("en-AU") +
                    " m³",
                ]
              : [],
          )
          .join(" · ") || "No outlet volume listed"}
      </p>
      <small>
        March 2001 to January 2024. Dredging excluded. Monthly volumes cannot
        establish plume arrival.{" "}
        <a href="https://www.tweedsandbypass.nsw.gov.au/">
          Check operator updates
        </a>
      </small>
    </div>
  );
}
function Factors({ t, s }: { t: Trial; s: Site }) {
  const [depth, setDepth] = useState(3);
  const station = tideStation(s);
  const sample = t.scene?.latest;
  return (
    <details className="physics">
      <summary>Light, sediment and water movement</summary>
      <div className="process">
        <div>
          <b>Light below the surface</b>
          <p>
            Sun {units(t.angle, 0, "°")} above horizon ·{" "}
            {units(t.radiation, 0, " W/m²")}{" "}
            {t.solarFlux == null ? "cloud estimate" : "shortwave"} ·{" "}
            {units(t.diffuse, 0, " W/m²")} diffuse. Cloud{" "}
            {units(t.cloud, 0, "%")} overall, {units(t.low, 0, "%")} low.
          </p>
          <label>
            Depth scenario · {depth} m
            <input
              type="range"
              aria-label="Trial depth"
              min="1"
              max="10"
              value={depth}
              onChange={(e) => setDepth(+e.target.value)}
            />
          </label>
          <p>
            {Math.round(100 * Math.exp(-depth * t.attenuation))}% blue light
            remaining at {depth} m. Scores always use 3 m. Horizontal visibility
            is unknown.
          </p>
        </div>
        <div>
          <b>Seasonal ocean colour</b>
          <p>
            Offshore Kd490 {units(t.kd, 3, " m⁻¹")} · chlorophyll-a{" "}
            {units(t.chl, 2, " mg/m³")}. NOAA VIIRS historical medians around
            this month. Algae blooms are unverified.
          </p>
          <p>
            {sample
              ? "Sentinel-2 · " +
                local(sample.at).slice(0, 10) +
                " · " +
                sample.coverage +
                "% usable · red/green index " +
                sample.index +
                (t.elevated ? " · elevated colour signal" : " · context only")
              : "No usable Sentinel-2 scene in the current sample."}
          </p>
          <small>
            {t.z.basin} reference waters · {t.z.lat}, {t.z.lon}. Clouds, shallow
            bottoms and glint can bias colour.
          </small>
        </div>
        <div>
          <b>Wind, swell and seabed</b>
          <p>
            Upwind open water {t.reach === 6000 ? "≥ " : ""}
            {units(t.reach / 1000, 2, " km")} · ESA WorldCover.{" "}
            {s.tidal
              ? "Sheltered channels exclude offshore waves from scoring."
              : "NOAA offshore reference depth " +
                t.z.geo.depth +
                " m. Approximate bed motion " +
                units(t.orbital, 2, " m/s") +
                " · " +
                (t.mobile ? "higher" : "standard") +
                " sand sensitivity scenario."}
          </p>
          {!s.tidal && (
            <p>
              At {depth} m, untransformed grid waves give{" "}
              {units(
                t.rawHeight != null && t.period
                  ? bedVelocity(t.rawHeight, t.period, depth)
                  : null,
                2,
                " m/s",
              )}{" "}
              bed motion. This is a sensitivity check. Local depths, sediment
              and breakers are unverified.
            </p>
          )}
        </div>
        <div>
          <b>Water movement</b>
          <p>
            {station.name} reference level change {units(t.change, 2, " m/h")}.
            Offshore model {units(t.current, 2, " km/h")} towards{" "}
            {units(t.towards, 0, "°")}.{" "}
            {s.tidal && t.change == null ? "Tidal mixing unavailable. " : ""}
            Local flow and slack timing are unknown.
          </p>
          <p>
            {t.z.basin === "Fingal" ? "Tweed" : t.z.basin} outlet ·{" "}
            {units(t.z.mouthKm, 1, " km")} away.{" "}
            {s.tidal
              ? "Tide changes screen mixing only."
              : t.along != null && t.along > 0.1
                ? "Current projects towards this spot. Approximate transport lag " +
                  t.travel +
                  " h (limited to 36 h)."
                : "No reliable travel time."}
          </p>
        </div>
        <div>
          <b>Rain and runoff</b>
          <p>
            Selected hour {units(t.rain, 1, " mm")} · prior local 72 h{" "}
            {units(t.local, 1, " mm")} · inland 72 h{" "}
            {units(t.upstream, 1, " mm")} · soil moisture{" "}
            {units(t.soil, 2, " m³/m³")}.{" "}
            {t.flow != null
              ? "Uki discharge " + units(t.flow, 1, " m³/s") + ". "
              : ""}
            {t.upstream == null ? "Local rain fallback. " : ""}Runoff pressure{" "}
            {Math.round(t.plume * 100)}/100. This does not measure bacteria,
            stormwater or salinity.
          </p>
        </div>
        <div>
          <b>Local activity</b>
          <p>
            Live dredging, pumping, jellyfish, debris and seaweed are
            unverified. Check local notices and record sightings under Log a
            visit.
          </p>
          {["Tweed", "Fingal"].includes(t.z.basin) && <Sand />}
        </div>
      </div>
      <a href="https://github.com/kkieren999/SnorkelCast/blob/main/docs/experience.md">
        Research, assumptions and sources
      </a>
    </details>
  );
}
function read(): Report[] {
  try {
    const x = JSON.parse(localStorage.getItem(storage) ?? "[]");
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
}
const options = (items: string[]) =>
  items.map((x) => <option key={x}>{x}</option>);
export function TrialPanel({
  s,
  day,
  a,
  data,
  coast,
  now,
  pick,
}: {
  s: Site;
  day: Day;
  a: Hour;
  data: Data;
  coast: Coast;
  now: number;
  pick: (h: number) => void;
}) {
  const [tab, go] = useState(0),
    [reports, set] = useState(read),
    [message, note] = useState("");
  const today = local(now).slice(0, 10);
  const [date, select] = useState(today),
    [hour, choose] = useState(+local(now).slice(11, 13));
  const target = date + "T" + String(hour).padStart(2, "0") + ":00";
  const f = paired(coast.trials?.[s.name]?.[target], target);
  const entries = reports.filter((r) => r.site === s.name);
  const recent = entries
    .filter((r) => r.time <= local(now) && asUTC(r.time) > now - 48 * 3600000)
    .sort((a, b) => b.time.localeCompare(a.time))
    .find(
      (r) =>
        ["Pumping", "Dredging", "Both"].includes(r.works) ||
        !["Unknown", "None seen"].includes(r.hazard),
    );
  const stats = useMemo(() => assess(reports, s.name), [reports, s.name]);
  const bias = calibration(reports, s.name, now);
  const trials = useMemo(
    () =>
      day.hours.flatMap((v) => {
        const t = experience(
          s,
          v,
          data.rows[data.rows.indexOf(v.r) + 1],
          coast,
          now,
        );
        return t ? [{ h: v.h, t, score: t.score, points: [], inputs: [] }] : [];
      }),
    [day, s, data, coast, now],
  );
  const top = plan(trials).peak;
  const item =
    trials.find((r) => r.h === a.h) ?? trials.find((r) => r.h === top?.start);
  const t = item?.t;
  const save = (list: Report[]) => {
    try {
      localStorage.setItem(storage, JSON.stringify(list));
      set(list);
      return true;
    } catch {
      note("Browser storage unavailable. Report was not saved.");
      return false;
    }
  };
  return (
    <section className="trial card">
      <div className="trialHead">
        <h2>
          <FlaskConical />
          Forecast lab
        </h2>
        <small>Experimental · {s.name}</small>
      </div>
      <div className="labtabs">
        {["Compare models", "Log a visit", "Accuracy"].map((title, i) => (
          <button
            key={title}
            aria-pressed={tab === i}
            onClick={() => {
              go(i);
              note("");
            }}
          >
            {title}
          </button>
        ))}
      </div>
      {recent && (
        <p>
          Recent personal report · {recent.time.replace("T", " ")} AEST · Works{" "}
          {recent.works} · Sightings {recent.hazard}. Current activity is
          unverified.
        </p>
      )}
      {tab === 0 &&
        (t && item ? (
          <>
            <div className="labHead">
              <b>
                {item.h !== a.h ? "Daylight example · " : ""}
                {clock(item.h)} AEST
              </b>
              {top && (
                <button onClick={() => pick(top.start)}>
                  V2 peak · {span(top.start)}
                </button>
              )}
            </div>
            <div className="duel">
              <div>
                <span>V1 · {s.tidal ? "Wind & rain" : "Original"}</span>
                <strong>
                  {t.baseline}
                  <small>/100</small>
                </strong>
              </div>
              <div>
                <span>V2 · Experience</span>
                <strong>
                  {t.score}
                  <small>/100</small>
                </strong>
              </div>
              <div className="components">
                {components.map((label, i) => (
                  <div key={label}>
                    <span>{label}</span>
                    <progress max={100} value={t.parts[i] ?? 0} />
                    <b>{t.parts[i] ?? "—"}</b>
                  </div>
                ))}
              </div>
            </div>
            <p>
              V1 still sets your main window.{" "}
              {t.used === 100
                ? "V2 uses all six components."
                : "Available components cover " +
                  t.used +
                  "% of V2 weights, rescaled to 100."}{" "}
              {s.tidal
                ? "V1 measures weather only. V2 uses offshore temperature and optical references. Local waves and current speed are unresolved. "
                : ""}
              These scores describe different features of a visit. Neither
              confirms safe entry.
            </p>
            {bias != null && (
              <p>
                Personal trial · {tuned(t.score, bias)}/100 after a {bias} point
                adjustment.
              </p>
            )}
            <Factors t={t} s={s} />
          </>
        ) : (
          <p>No scored daylight forecast available for this date.</p>
        ))}
      {tab === 1 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const value = (k: string) => String(fields.get(k));
            if (!(
              asUTC(target) <= Date.now() && date >= shiftDate(today, -14)
            )) {
              note(
                "Choose an hour that has already started within the past 14 days.",
              );
              return;
            }
            if (entries.some((r) => r.time === target)) {
              note(
                "This hour already has a report. Remove it under Accuracy to replace it.",
              );
              return;
            }
            const entry: Report = {
              site: s.name,
              time: target,
              logged: Date.now(),
              visibility: +value("vis"),
              rating: +value("rating"),
              colour: value("colour"),
              surface: value("surface"),
              works: value("works"),
              hazard: value("hazard"),
              forecast: f,
              adjustment: f ? calibration(reports, s.name, f.issue) : undefined,
            };
            if (save([...reports, entry])) {
              go(2);
              note(
                f
                  ? "Visit matched to both saved forecasts."
                  : "Visit saved without a pre-visit forecast. Excluded from accuracy.",
              );
            }
          }}
        >
          <h3>
            <ClipboardList />
            What did you see at {s.name}?
          </h3>
          <p>
            Use AEST, including in NSW. Reports stay in this browser. Enter only
            visits you made.
          </p>
          <div className="fieldGrid">
            <label>
              Visit date
              <input
                required
                type="date"
                min={shiftDate(today, -14)}
                max={today}
                value={date}
                onChange={(e) => select(e.target.value)}
              />
            </label>
            <label>
              Hour · AEST
              <select value={hour} onChange={(e) => choose(+e.target.value)}>
                {Array.from({ length: 24 }, (_, i) => (
                  <option key={i} value={i}>
                    {clock(i)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Horizontal visibility
              <select required name="vis" defaultValue="">
                <option value="" disabled>
                  Select distance
                </option>
                {bands.map((b, i) => (
                  <option key={b} value={i}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Overall experience · 0–100
              <input
                name="rating"
                type="number"
                required
                min={0}
                max={100}
                placeholder="0 poor to 100 excellent"
              />
            </label>
            <label>
              Water colour
              <select name="colour" required defaultValue="">
                <option disabled value="">
                  Select colour
                </option>
                {options([
                  "Clear blue",
                  "Green",
                  "Sandy",
                  "Murky brown",
                  "Other",
                ])}
              </select>
            </label>
            <label>
              Surface
              <select name="surface" required defaultValue="">
                <option disabled value="">
                  Select surface
                </option>
                {options(["Glassy", "Slight chop", "Choppy", "Rough"])}
              </select>
            </label>
            <label>
              Works observed
              <select name="works">
                {options([
                  "Unknown",
                  "Pumping",
                  "Dredging",
                  "Both",
                  "None seen",
                ])}
              </select>
            </label>
            <label>
              Other sightings
              <select name="hazard">
                {options([
                  "Unknown",
                  "Jellyfish",
                  "Bluebottles",
                  "Seaweed",
                  "Debris",
                  "Stormwater",
                  "None seen",
                ])}
              </select>
            </label>
          </div>
          <p>
            {f
              ? "Forecast recorded " +
                local(f.issue).replace("T", " ") +
                " AEST."
              : "No advance forecast pair for this hour yet. You can still log the visit."}
          </p>
          <button className="saveVisit">Save visit</button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {tab === 2 && (
        <>
          <h3>
            <ChartNoAxesCombined /> {stats.count} matched{" "}
            {stats.count === 1 ? "visit" : "visits"} · {entries.length} logged
          </h3>
          <p>
            Mean absolute error against your overall ratings. Lower is better.
            Only forecasts recorded 1–36 hours beforehand count.{" "}
            {s.tidal
              ? "V1 measures weather only, so this comparison tests how well it predicts the whole experience."
              : ""}
          </p>
          <div className="errors">
            <b>V1 · {units(stats.v1, 1, " points")}</b>
            <b>V2 · {units(stats.v2, 1, " points")}</b>
          </div>
          <p>
            Visibility ordering ·{" "}
            {s.tidal
              ? "V1 has no clarity estimate."
              : "V1 " + units(stats.base.percent, 0, "%") + "."}{" "}
            V2 {units(stats.trial.percent, 0, "%")} across {stats.trial.pairs}{" "}
            pairs of visits with different visibility bands. Ties earn half
            credit.
          </p>
          <p>
            {stats.n
              ? "Personal adjustment error " +
                units(stats.adapted, 1) +
                " vs unadjusted " +
                units(stats.untuned, 1) +
                " over " +
                stats.n +
                " later visits."
              : "Personal calibration begins after 12 different matched days at this spot. Only later visits test the adjustment."}
          </p>
          {entries.length > 0 && (
            <>
              <a
                download="snorkelcast-visits.json"
                href={
                  "data:application/json;charset=utf-8," +
                  encodeURIComponent(JSON.stringify(entries, null, 2))
                }
              >
                Export site reports
              </a>
              {entries
                .slice()
                .reverse()
                .map((r) => (
                  <details key={r.time}>
                    <summary>
                      {r.time.replace("T", " ")} · {bands[r.visibility]} ·{" "}
                      {r.rating}/100
                    </summary>
                    <p>
                      {r.colour} · {r.surface} · Works {r.works} · Sightings{" "}
                      {r.hazard}
                    </p>
                    <p>
                      {r.forecast
                        ? "V1 " +
                          r.forecast.v1 +
                          " · V2 " +
                          r.forecast.v2 +
                          " · Recorded " +
                          local(r.forecast.issue).replace("T", " ") +
                          " AEST"
                        : "Unmatched visit"}
                    </p>
                    <button
                      onClick={() => {
                        if (
                          confirm("Remove this visit from this browser?") &&
                          save(reports.filter((v) => v !== r))
                        )
                          note("Visit removed.");
                      }}
                    >
                      Remove visit
                    </button>
                  </details>
                ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
