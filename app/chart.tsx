import { useState } from "react";
import { Sunrise, Sunset, ChartSpline } from "lucide-react";
import { type Day, colors, band, labels } from "./model";
export const clock = (h: number) => (h % 12 || 12) + (h < 12 ? " am" : " pm");
export const span = (h: number) => clock(h) + " – " + clock(h + 2);
export const stamp = (t: string) =>
  clock(+t.slice(11, 13)).replace(" ", t.slice(13, 16) + " ");
const x = (h: number) => (h * 100) / 23 + "%";
const sol = (t: string) => +t.slice(11, 13) + +t.slice(14) / 60;
export function Chart({
  day,
  hour,
  pick,
  now,
  tidal,
  weather,
}: {
  day: Day;
  hour: number;
  pick: (i: number) => void;
  now?: number;
  tidal: boolean;
  weather?: { start: number };
}) {
  const [over, hover] = useState<number>();
  const hours = day.hours.map((a) => ({
    ...a,
    point: tidal ? a.outlook : a.p,
  }));
  const active = over ?? hour,
    selected = hours.find((a) => a.h === active);
  const w = tidal ? weather : day.window;
  let path = "";
  hours.forEach((a, i) => {
    if (!a.point) return;
    const prev = hours[i - 1];
    const y = 100 - a.point.value;
    path +=
      prev?.point && prev.h === a.h - 1
        ? " C" +
          (a.h - 0.5) +
          " " +
          (100 - prev.point.value) +
          " " +
          (a.h - 0.5) +
          " " +
          y +
          " " +
          a.h +
          " " +
          y
        : " M" + a.h + " " + y;
  });
  return (
    <section className="card chart">
      <div className="row">
        <h2>
          <ChartSpline />
          {tidal ? "Hourly weather" : "Hourly suitability"}
        </h2>
        <div className="solar">
          <Sunrise />
          {stamp(day.rise)} <Sunset />
          {stamp(day.set)}
        </div>
      </div>
      <div className="plot" onPointerLeave={() => hover(undefined)}>
        <div className="night" style={{ left: 0, width: x(sol(day.rise)) }} />
        <div className="night" style={{ left: x(sol(day.set)), right: 0 }} />
        {w && (
          <div className="zone" style={{ left: x(w.start), width: x(2) }} />
        )}
        {[0, 25, 50, 75, 100].map((v) => (
          <div key={v} className="gridline" style={{ bottom: v + "%" }}>
            <small>{v}</small>
          </div>
        ))}
        <svg className="curve" viewBox="0 0 23 100" preserveAspectRatio="none">
          <defs>
            <linearGradient id="sea" x2="0" y2="1">
              <stop stopColor="#00c7bc" stopOpacity=".34" />
              <stop offset="1" stopColor="#11cbc1" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {hours.length === 24 && hours.every((a) => a.point) && (
            <path d={path + " L23 100 H0Z"} fill="url(#sea)" />
          )}
          <path
            d={path}
            stroke="var(--line)"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
            fill="none"
          />
        </svg>
        {now != null && <div className="now" style={{ left: x(now) }} />}
        {hours.map((a) => (
          <button
            key={a.h}
            style={{ left: x(a.h) }}
            className={"hit " + (active === a.h ? "active" : "")}
            aria-label={clock(a.h) + ", " + (a.point?.value ?? "unavailable")}
            aria-pressed={a.h === hour}
            onPointerEnter={(e) => {
              if (e.pointerType !== "touch") hover(a.h);
            }}
            onClick={() => {
              pick(a.h);
              hover(undefined);
            }}
            onFocus={(e) => {
              if (e.target.matches(":focus-visible")) hover(a.h);
            }}
            onBlur={() => hover(undefined)}
          >
            {a.point && (
              <b
                style={{
                  bottom: a.point.value + "%",
                  borderColor:
                    active === a.h
                      ? undefined
                      : tidal
                        ? "var(--line)"
                        : colors[band(a.point.value)],
                }}
              />
            )}
            {(a.h % 3 === 0 || a.h === 23) && <small>{clock(a.h)}</small>}
          </button>
        ))}
        <div className="marker" style={{ left: x(active) }}>
          <strong
            style={{
              transform:
                "translateX(-" +
                Math.min(100, Math.max(0, (active - 9) * 20)) +
                "%)",
            }}
          >
            {active === now ? "Now" : clock(active)} <em>·</em>{" "}
            {selected?.point?.value ?? "—"}
            {!tidal && over != null && selected?.point
              ? " " + labels[band(selected.point.value)]
              : ""}
          </strong>
        </div>
      </div>
      <div className="legend">
        <span style={{ visibility: w ? "visible" : "hidden" }}>
          <i />
          {tidal ? "Weather window" : "Selected window"}
        </span>
        <span>
          <i />
          Nighttime
        </span>
        <span>All times AEST</span>
      </div>
      <div className="bands">
        {tidal ? (
          <small>
            Wind &amp; rain index · Higher means calmer, drier weather
          </small>
        ) : (
          labels.map((l, i) => (
            <small key={l}>
              <i style={{ background: colors[i] }} />
              {l}
            </small>
          ))
        )}
      </div>
    </section>
  );
}
