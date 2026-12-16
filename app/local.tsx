import { useEffect, useState, useRef } from "react";
import { Satellite, RadioTower, Anchor, ShieldAlert } from "lucide-react";
import {
  type Coast,
  type Waves,
  type Bulletin,
  marineStatus,
  parseWaves,
  refine,
  claritySignal,
  asUTC,
} from "./coast";

import { stamp } from "./chart";
import type { Reading } from "./provider";
import type { Site } from "./sites";
const remote =
  "https://raw.githubusercontent.com/kkieren999/SnorkelCast/coastal-data/coast.json";
const waveUrl =
  "https://apps.des.qld.gov.au/data-sets/waves/wave-7dayopdata.csv";
export function useCoast() {
  const [coast, set] = useState<Coast>({});
  const [observations, save] = useState<Record<string, Waves>>({});
  const [failed, fail] = useState(false);
  const [pending, wait] = useState(true);
  function merge(incoming: Record<string, Waves>) {
    save((prev) =>
      Object.fromEntries(
        ["4221", "4224"].map((id) => {
          const readings = new Map(prev[id]);
          for (const [at, v] of incoming[id] ?? [])
            if (Number.isFinite(at) && at <= Date.now() && v > 0 && v < 30)
              readings.set(at, v);
          return [id, readings];
        }),
      ),
    );
  }
  const loading = useRef(false);
  async function refresh(buoys = true) {
    if (loading.current) return;
    loading.current = true;
    const get = async (url: string) => {
      const r = await fetch(url, {
        signal: AbortSignal.timeout(20000),
        cache: "no-store",
      });
      if (!r.ok) throw Error("Unavailable");
      return r;
    };
    const read = async () => {
      try {
        const data: Coast = await (await get(remote)).json();
        if (
          [data.marine, data.nswMarine].some(
            (feed) =>
              feed &&
              !feed.items.every(
                (x) =>
                  typeof x.title === "string" &&
                  /^https?:\/\/(www\.|reg\.)?bom\.gov\.au\//.test(x.link),
              ),
          )
        )
          throw Error();
        if (data.buoys)
          merge(
            Object.fromEntries(
              Object.entries(data.buoys).map(([id, pairs]) => [
                id,
                new Map(pairs),
              ]),
            ),
          );
        set((old) => {
          const latest = { ...data };
          for (const key of ["marine", "nswMarine"] as const) {
            const previous = old[key],
              next = data[key];
            if (previous && (!next || previous.at > next.at))
              latest[key] = previous;
          }
          return latest;
        });
        fail(false);
      } catch {
        fail(true);
      } finally {
        wait(false);
      }
    };
    const waves = async () => {
      try {
        merge(parseWaves(await (await get(waveUrl)).text(), Date.now()));
      } catch {
        /* Keep timestamped history until replaced. */
      }
    };
    await Promise.all([read(), buoys && waves()]);
    loading.current = false;
  }
  useEffect(() => {
    refresh();
    let i = 0;
    const id = setInterval(() => refresh(++i % 3 === 0), 600000);
    const resume = () => {
      if (!document.hidden) refresh(false);
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
  return { coast, observations, refresh, failed, pending };
}
const dateTime = (at: number) =>
  new Date(at).toLocaleString("en-AU", {
    timeZone: "Australia/Brisbane",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
export function Alert({
  feed,
  now,
  nsw,
}: {
  nsw?: boolean;
  feed?: Bulletin;
  now: number;
}) {
  if (!feed?.items?.length) return null;
  return (
    <aside role="alert" className="alert">
      <ShieldAlert />
      <div>
        <b>
          {marineStatus(feed, now) === "alert"
            ? nsw
              ? "NSW marine bulletin"
              : "Queensland marine bulletin"
            : "Previous marine bulletin · current status unknown"}
        </b>
        <p>
          Recommendations paused for this state. Check the affected areas and
          times directly with the Bureau of Meteorology.
        </p>
        {feed.items.map((item, i) => (
          <a key={i} href={item.link}>
            {item.title}
          </a>
        ))}
        <small>Feed issued {dateTime(feed.at)} AEST</small>
      </div>
    </aside>
  );
}
export function LocalPanel({
  s,
  r,
  coast,
  buoy,
  now,
}: {
  s: Site;
  r: Reading;
  coast: Coast;
  buoy: ReturnType<typeof refine>;
  now: number;
}) {
  const date = r.time.slice(0, 10),
    h = +r.time.slice(11, 13);
  const t = coast.tides?.[date];
  const level = t?.hours[h],
    prior = h ? t?.hours[h - 1] : undefined;
  const signal = claritySignal(
    coast.samples ?? [],
    Math.max(asUTC(r.time), Math.min(now, asUTC(r.time) + 3599999)),
  );
  const scene = signal?.latest;
  return (
    <div className="card localpanel">
      <div>
        <h3>
          <RadioTower />
          {s.buoy} buoy · Latest hour
        </h3>
        <strong>
          {buoy.value != null ? buoy.value.toFixed(2) + " m" : "Unavailable"}{" "}
          {buoy.value != null && !buoy.live && "· stale"}
        </strong>
        <small>
          {buoy.value != null && "Measured " + dateTime(buoy.at) + " AEST · "}
          {r.origin === "buoy"
            ? "Observed hour"
            : r.origin === "adjusted"
              ? "Corrected from " + r.offshore + " m offshore"
              : "Offshore model for this hour"}
        </small>
      </div>
      <div>
        <h3>
          <Anchor />
          Seaway tide · {stamp(r.time)}
        </h3>
        <strong>
          {level != null ? level.toFixed(2) + " m LAT" : "Unavailable"}{" "}
          {prior != null &&
            level != null &&
            (prior < level
              ? "· Rising"
              : prior > level
                ? "· Falling"
                : "Level")}
        </strong>
        <small>MSQ prediction at Gold Coast Seaway</small>
        {t && (
          <details>
            <summary>Highs and lows · {t.range.toFixed(2)} m range</summary>
            {t.turns.map((v) => (
              <small key={v.minute}>
                {v.high ? "High" : "Low"} ·{" "}
                {stamp(
                  date +
                    "T" +
                    String(Math.floor(v.minute / 60)).padStart(2, "0") +
                    ":" +
                    String(v.minute % 60).padStart(2, "0"),
                )}{" "}
                · {v.height.toFixed(2)} m
              </small>
            ))}
          </details>
        )}
      </div>
      {s.station === "4224" && (
        <div>
          <h3>
            <Satellite />
            Nearshore colour
          </h3>
          <strong>
            {!signal
              ? "Unavailable"
              : !signal.fresh
                ? "Older observation"
                : !signal.enough
                  ? "Limited history"
                  : signal.elevated
                    ? "Possible turbidity"
                    : "No index spike"}
          </strong>
          {scene && (
            <>
              <small>Sentinel-2 · {dateTime(scene.at)} AEST</small>
              <details>
                <summary>Water colour index {scene.index.toFixed(3)}</summary>
                <small>
                  {scene.coverage}% usable water pixels · {signal.count} earlier
                  scenes. Atmospheric haze, shallow bottoms and sun glare can
                  distort colour. No visibility estimate.
                </small>
              </details>
            </>
          )}
          {!scene && <small>No screened image available for this time.</small>}
        </div>
      )}
    </div>
  );
}
