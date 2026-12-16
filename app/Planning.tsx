import { Clock3, History } from "lucide-react";
import { comparePair, margin, type Plan, type Revision } from "./planning";
import { clock, span } from "./chart";
import { factors } from "./model";
import "./planning.css";

const stamp = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});
const signed = (v: number) => (v > 0 ? "+" : "") + Number(v.toFixed(2));
function Change({
  current,
  previous,
  tidal,
}: {
  current: Revision;
  previous: Revision;
  tidal: boolean;
}) {
  const moved = current.pick.start !== previous.pick.start;
  const old = comparePair(
    previous.samples,
    current.samples,
    previous.pick.start,
  );
  const names = tidal ? ["Wind", "Gusts", "Recent rain"] : factors;
  const units = tidal
    ? ["Wind (km/h)", "Gusts (km/h)", "72 h rain (mm)"]
    : ["Waves (m)", "Wind (km/h)", "72 h rain (mm)"];
  const starts = [
    ...new Set([previous.pick.start, current.pick.start, current.peak.start]),
  ];
  return (
    <div className="change">
      <p>
        {moved
          ? old
            ? "The new window now leads the previous one by " +
              Number((current.pick.avg - old.b.avg).toFixed(1)) +
              " points."
            : "The previous window no longer has two scored daylight hours."
          : current.peak.start !== current.pick.start
            ? "Kept the previous window. The difference is " +
              (current.peak.avg - current.pick.avg) +
              " out of 100."
            : "The selected window still has the highest average."}
      </p>
      {starts.map((start) => {
        const diff = comparePair(previous.samples, current.samples, start);
        if (!diff)
          return (
            <p key={start}>
              {span(start)} · These hours weren’t scored in both forecasts.
            </p>
          );
        const { a, b, delta } = diff;
        const moves = delta
          .map((d, i) => ({ d, i }))
          .filter(({ d }) => Math.abs(d) >= 0.005)
          .sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
        return (
          <div key={start} className="diff">
            <b>
              {span(start)} · {a.avg} → {b.avg}/100
            </b>
            <div>
              {moves.length
                ? moves
                    .map(({ d, i }) => names[i] + " " + signed(d))
                    .join(" · ") + " pts"
                : "Score contributions were unchanged."}
            </div>
            <small>
              {units
                .map(
                  (unit, i) =>
                    unit +
                    " " +
                    Number(a.inputs[i].toFixed(2)) +
                    " → " +
                    Number(b.inputs[i].toFixed(2)),
                )
                .join(" · ")}
            </small>
          </div>
        );
      })}
    </div>
  );
}
export function Planning({
  result: r,
  history,
  tidal,
  memory,
  pick,
}: {
  result: Plan;
  history: Revision[];
  tidal: boolean;
  memory: boolean;
  pick: (h: number) => void;
}) {
  if (!r.pick || !r.peak) return null;
  const held = r.pick.start !== r.peak.start;
  const close = r.close.length > 1;
  return (
    <section className="plan card">
      <div className="planBody">
        <div>
          <h3>
            <Clock3 />
            Near-peak {tidal ? "weather" : "conditions"}
          </h3>
          <div className="ranges">
            {r.ranges.map((v) => (
              <button key={v.start} onClick={() => pick(v.start)}>
                {clock(v.start)} – {clock(v.end)}
              </button>
            ))}
          </div>
          <small>
            Within {margin} points of the daylight high of {r.high}/100 · AEST
          </small>
        </div>
        <div>
          <h3>
            {close
              ? "Close call"
              : r.pairs.length === 1
                ? "Limited data"
                : "Distinct peak"}
          </h3>
          <p>
            {close
              ? r.close.length +
                " two-hour windows are less than 3 points apart."
              : r.pairs.length === 1
                ? "Only one two-hour window has enough data."
                : "The next best window trails by " +
                  (r.peak.avg - r.pairs[1].avg) +
                  " points."}
          </p>
          <small>
            {held
              ? "Selected " + span(r.pick.start) + " · " + r.pick.avg + "/100. "
              : ""}
            Highest average ·{" "}
            <button onClick={() => pick(r.peak!.start)}>
              {span(r.peak.start)}
            </button>{" "}
            · {r.peak.avg}/100
          </small>
        </div>
      </div>
      <details>
        <summary>
          <History />
          Forecast history{" "}
          <span>
            {history.length} {history.length === 1 ? "version" : "versions"}
          </span>
        </summary>
        <p>
          {memory
            ? "Storage unavailable. Changes are kept in this tab only."
            : "Up to 12 distinct forecasts for this date on this device."}{" "}
          Times show when this dashboard recorded a change, in AEST. The
          selected window moves only when another window leads by at least 3
          points or the previous window loses data.
        </p>
        {close && (
          <p>
            Similar windows ·{" "}
            {r.close.map((v) => span(v.start) + " (" + v.avg + ")").join(" · ")}
          </p>
        )}
        {history.length < 2 && (
          <p>Changes will appear here after a different forecast arrives.</p>
        )}
        {history.map((entry, i) => (
          <div key={entry.at} className="revision">
            <small>{stamp.format(entry.at)} AEST</small>
            <b>
              {span(entry.pick.start)} · {entry.pick.avg}/100
            </b>
            {history[i + 1] && (
              <Change current={entry} previous={history[i + 1]} tidal={tidal} />
            )}
          </div>
        ))}
        <small>
          Each comparison uses the same hours in both versions. Component
          changes are weighted points before rounding. Inputs are two-hour
          means.
        </small>
      </details>
    </section>
  );
}
