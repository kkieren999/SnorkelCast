import {
  CloudRain,
  Waves,
  Eye,
  Activity,
  ChartNoAxesCombined,
} from "lucide-react";
import type { Site } from "./sites";
import type { Coast } from "./coast";
import type { Day, Hour } from "./model";
import type { Data } from "./provider";
import { evidence, rainfall } from "./runoff";
import { clock } from "./chart";

const influences: Record<string, string> = {
  "Palm Beach Reef":
    "Plumes from Currumbin and Tallebudgera creeks can reach the reef.",
  "Mudjimba Island":
    "Wave exposure varies around the island. Conditions on the sheltered side can differ from the offshore grid.",
  "La Balsa Park":
    "Mooloolah River outflow can carry sediment past the river wall.",
  "Point Arkwright":
    "Breaking waves can stir sediment along the exposed headland.",
  "Kings Beach": "Surge can resuspend sand along the rocky margins.",
  "Little Cove":
    "Headland shelter can make local conditions different from the offshore forecast.",
  "Point Cartwright":
    "Water from the Mooloolah entrance can mix with coastal water around the point.",
  "Wave Break Island":
    "Broadwater tidal streams can move sediment around the island.",
  "Gold Coast Seaway":
    "The tide exchanges water between the Broadwater and the ocean. Clarity can change quickly.",
  "Tallebudgera Creek":
    "Rain upstream can affect the creek even when the beach stays dry.",
  "Snapper Rocks":
    "Breaking waves and mobile sand near the Tweed entrance can reduce visibility.",
  "Cook Island Aquatic Reserve":
    "Wave exposure varies around the island. River readings on the mainland cannot establish clarity here.",
  "Jack Evans Boat Harbour":
    "Tweed River outflow and tidal exchange can change harbour clarity.",
  "Cudgen Creek":
    "Outgoing water can carry sediment from upstream through the creek mouth.",
};
export function RegionalClarity({
  s,
  a,
  data,
  coast,
  now,
}: {
  s: Site;
  a: Hour;
  data: Data;
  coast: Coast;
  now: number;
}) {
  const rain =
    a.p?.rain72 ??
    a.outlook?.mm ??
    rainfall(
      Object.fromEntries(
        data.rows.flatMap((r) =>
          r.rain != null && r.rain >= 0 ? [[r.time, r.rain]] : [],
        ),
      ),
      a.r.time,
    );
  const tweed = [
    "Snapper Rocks",
    "Cook Island Aquatic Reserve",
    "Jack Evans Boat Harbour",
  ].includes(s.name)
    ? evidence(coast, a.r.time, now, null)
    : null;
  return (
    <section className="card runoff">
      <div className="row">
        <h2>{s.name} water clarity</h2>
        <b>{a.p ? "Model estimate" : "Visibility unverified"}</b>
      </div>
      <p>{influences[s.name]}</p>
      <div className="observations">
        <div>
          <h3>
            <CloudRain />
            Previous 72 hours
          </h3>
          <strong>
            {rain == null ? "Unavailable" : rain.toFixed(1) + " mm"}
          </strong>
          <small>
            Modelled rain before {clock(a.h)} AEST · Includes forecast hours for
            future dates
          </small>
        </div>
        <div>
          <h3>
            <Waves />
            {tweed
              ? "Tweed River at Uki"
              : s.tidal
                ? "Local flow"
                : "Wave history"}
          </h3>
          <strong>
            {tweed
              ? tweed.flow != null
                ? tweed.flow + " m³/s"
                : "Unavailable"
              : s.tidal
                ? "Unmeasured"
                : a.p
                  ? a.p.parts[1] < 60
                    ? "Disturbed"
                    : "Less disturbed"
                  : "Unavailable"}
          </strong>
          <small>
            {tweed
              ? tweed.flow != null
                ? "Upstream daily mean · " + tweed.last
                : "No recent upstream daily mean"
              : s.tidal
                ? "Offshore currents do not describe local flow."
                : "Modelled recovery over " + s.recovery + " hours"}
          </small>
        </div>
        <div>
          <h3>
            <Eye />
            Clarity potential
          </h3>
          <strong>
            {a.p
              ? a.p.clarity + "/100"
              : s.tidal
                ? "Unverified"
                : "Unavailable"}
          </strong>
          <small>
            {s.tidal
              ? "The weather index excludes visibility and tidal flow."
              : "Based on waves and rain. No measured visibility distance."}
          </small>
        </div>
      </div>
      <details>
        <summary>What affects this estimate?</summary>
        <p>
          Rain at the forecast grid can differ from rainfall upstream. Runoff,
          local sediment and water movement may change visibility.{" "}
          {s.tidal
            ? "No reef score is calculated here."
            : "Wave exposure and recovery are estimates for this spot."}{" "}
          Satellite colour is unavailable here.
        </p>
      </details>
    </section>
  );
}

export function WeatherHistory({
  day,
  a,
  data,
}: {
  day: Day;
  a: Hour;
  data: Data;
}) {
  const end = data.rows.indexOf(a.r);
  const groups = Array.from({ length: 28 }, (_, i) => {
    const start = end - 168 + i * 6;
    const rows = start < 0 ? [] : data.rows.slice(start, start + 6);
    if (
      rows.length !== 6 ||
      rows.some((r) => r.wave_height == null || !Number.isFinite(r.wave_height))
    )
      return null;
    return rows.reduce((sum, r) => sum + r.wave_height!, 0) / 6;
  });
  const peak = Math.max(0, ...groups.map((n) => n ?? 0));
  const lit = day.hours.filter((v) => v.light);
  const values = lit.flatMap((v) => (v.outlook ? [v.outlook.value] : []));
  return (
    <>
      <section className="card more">
        <h2>
          <Activity />
          Offshore wave history
        </h2>
        <p>Previous seven days · 6-hour averages</p>
        <div className="bars">
          {groups.map((v, i) => (
            <i
              key={i}
              title={v == null ? "Unavailable" : v.toFixed(2) + " m"}
              style={{
                height:
                  v == null ? 0 : Math.max(1, (100 * v) / (peak || 1)) + "%",
                background: "var(--line)",
              }}
            />
          ))}
        </div>
        <div className="row">
          <small>7 days ago</small>
          <small>Selected hour</small>
        </div>
        <p>
          {groups.every((n) => n == null)
            ? "Offshore waves unavailable."
            : "Highest available average " + peak.toFixed(2) + " m."}{" "}
          Offshore waves cannot establish disturbance inside a tidal waterway.
        </p>
      </section>
      <section className="card more">
        <h2>
          <ChartNoAxesCombined />
          Daylight summary
        </h2>
        <div className="stats">
          {[
            ["Peak", day.weatherPeak],
            [
              "Average",
              values.length
                ? Math.round(values.reduce((v, n) => v + n, 0) / values.length)
                : null,
            ],
            ["Hours", values.length + "/" + lit.length],
          ].map(([label, value]) => (
            <div key={label}>
              {label}
              <b>{value ?? "—"}</b>
            </div>
          ))}
        </div>
        <p>Wind &amp; rain index · Weather only</p>
        <details>
          <summary>How the index works</summary>
          <p>
            Wind contributes 45%, gusts 20% and recent rain 35%. The weather
            window compares consecutive daylight hours. Check local flow,
            visibility and boat traffic separately.
          </p>
        </details>
      </section>
    </>
  );
}
