import type { Coast } from "./coast";
import type { Site } from "./sites";
import type { Day, Hour } from "./model";
import { tideAt, phase, km } from "./tides";
import { clock } from "./chart";
import { ArrowUp, ArrowDown } from "lucide-react";
import "./water.css";
const num = (v: number | null | undefined, unit: string, n = 1) =>
  v == null || !Number.isFinite(v) ? "Unavailable" : v.toFixed(n) + " " + unit;
const time = (minute: number) =>
  clock(Math.floor(minute / 60)).replace(
    " ",
    ":" + String(minute % 60).padStart(2, "0") + " ",
  );
const observedAt = (at: number) =>
  new Date(at).toLocaleString("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    weekday: "short",
    timeZone: "Australia/Brisbane",
  }) + " AEST";
type Selection = { s: Site; coast: Coast; day: Day; a: Hour };
export function Water({
  s,
  coast,
  day,
  a,
  now,
  pick,
  point,
}: Selection & { now: number; pick: (h: number) => void; point?: string }) {
  const {
    ref,
    day: t,
    height,
    change,
    turn,
    tomorrow,
  } = tideAt(s, coast, day.date, a.h);
  const fine =
    t?.levels?.length === 144 &&
    t.levels.every((v) => Number.isInteger(v) && v > -2000 && v < 5000);
  const values = fine ? t!.levels!.map((v) => v / 1000) : (t?.hours ?? []);
  const lo = Math.min(...values),
    range = Math.max(...values) - lo;
  const y = (v: number) => 85 - (70 * (v - lo)) / (range || 1);
  const x = (minute: number) => (minute / 1440) * 720;
  const curve = values
    .map((v, i) => x(i * (fine ? 10 : 60)) + "," + y(v))
    .join(" ");
  const gauge = coast.tweedLevel;
  const [lat, lon] = point?.split(",").map(Number) ?? [];
  const r = a.r;
  return (
    <section className="water card">
      <div className="row">
        <h2>{ref.name} tide</h2>
        <b>
          {num(height, "m", 2)} · {clock(a.h)} AEST
        </b>
      </div>
      <small>
        {ref.distance < 2
          ? "Nearby gauge"
          : ref.distance + " km from this spot"}{" "}
        · MSQ prediction above lowest astronomical tide
      </small>
      {t && height != null ? (
        <>
          <div className="tideCurve">
            <svg
              viewBox="0 0 720 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="waterFill" x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".31" />
                  <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
                </linearGradient>
              </defs>
              <polygon
                points={"0,100 " + curve + " " + x(fine ? 1430 : 1380) + ",100"}
                fill="url(#waterFill)"
              />
              <polyline
                points={curve}
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={x(a.h * 60)}
                x2={x(a.h * 60)}
                y2="100"
                stroke="currentColor"
                strokeDasharray="5 4"
              />
            </svg>
            <i style={{ left: (a.h / 24) * 100 + "%", top: y(height) + "%" }} />
            <input
              aria-label="Reference tide hour"
              type="range"
              min="0"
              max="23"
              value={a.h}
              onChange={(e) => pick(+e.target.value)}
              aria-valuetext={clock(a.h) + " AEST"}
            />
          </div>
          <div className="tideAxis">
            <span>Midnight</span>
            <span>6 am</span>
            <span>Noon</span>
            <span>6 pm</span>
            <span>12 am</span>
          </div>
          <div className="turns">
            {t.turns.map((v) => (
              <div key={v.minute}>
                {v.high ? <ArrowUp /> : <ArrowDown />}
                <div>
                  <b>
                    {v.high ? "High" : "Low"} · {time(v.minute)}
                  </b>
                  <small>{num(v.height, "m", 2)}</small>
                </div>
              </div>
            ))}
          </div>
          <p>
            {phase(change)}
            {change != null &&
              " · " +
                (change > 0 ? "+" : "") +
                num(change, "m", 2) +
                " over the next hour"}{" "}
            · Daily range {num(t.range, "m", 2)}
          </p>
        </>
      ) : (
        <p>No complete tide record for this date.</p>
      )}
      <small>
        {s.tidal && turn && (
          <>
            Next {turn.high ? "high" : "low"} {tomorrow ? "tomorrow " : ""}at{" "}
            {time(turn.minute)}.{" "}
          </>
        )}
        Times in AEST. Drag the chart to change hour. Water levels and timing
        can differ locally. High and low tides do not predict slack water.
      </small>
      {s.tidal && (
        <>
          <h3>Offshore forecast · {clock(a.h)} AEST</h3>
          <small>
            {Number.isFinite(lat) && Number.isFinite(lon)
              ? "Marine grid about " + km(s, lat, lon) + " km away. "
              : "Marine grid unavailable. "}
            Wave period {num(r.wave_period, "s")}. Currents in channels and
            creeks can differ sharply.
          </small>
        </>
      )}
      {(s.region === 2 || s.name === "Snapper Rocks") && (
        <p>
          {gauge &&
          Number.isFinite(gauge.height) &&
          now >= gauge.at &&
          now - gauge.at < 4 * 3600000 ? (
            <>
              <b>Tweed entrance gauge</b> · {observedAt(gauge.at)}
              <br />
              Measured {num(gauge.height, "m", 2)} relative to its own datum
              {gauge.previous != null
                ? " · " +
                  phase(gauge.height - gauge.previous) +
                  " over the prior hour"
                : ""}
            </>
          ) : (
            "Recent Tweed entrance level unavailable."
          )}
        </p>
      )}
      <a
        href={
          "https://www.data.qld.gov.au/dataset/" +
          ref.slug +
          "-tide-gauge-predicted-interval-data"
        }
      >
        View station predictions
      </a>
    </section>
  );
}
