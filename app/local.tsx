import { offshoreReadings, buoyKey, km } from "./tides";
import { useEffect, useState, useRef } from "react";
import { Satellite, RadioTower, Anchor, ShieldAlert } from "lucide-react";
import {
  type Coast,
  type Waves,
  type Bulletin,
  marineStatus,
  isCancellation,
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
function validBulletin(feed?: Bulletin) {
  return (
    !!feed &&
    Number.isFinite(feed.at) &&
    feed.at <= Date.now() + 60000 &&
    Array.isArray(feed.items) &&
    feed.items.every(
      (x) =>
        x &&
        typeof x.title === "string" &&
        x.title.trim() &&
        /^https?:\/\/(www\.|reg\.)?bom\.gov\.au\//.test(x.link) &&
        (x.wind === undefined ||
          (Array.isArray(x.wind) &&
            x.wind.every(
              (w) =>
                w && typeof w.label === "string" && typeof w.areas === "string",
            ))),
    )
  );
}
export function useCoast() {
  const [coast, set] = useState<Coast>({});
  const [observations, save] = useState<Record<string, Waves>>({});
  const [pending, wait] = useState(true);
  const checking = useRef(false);
  async function refreshWarnings() {
    if (checking.current) return;
    checking.current = true;
    const minute = Math.floor(Date.now() / 60000);
    try {
      const res = await fetch(
        remote.replace("coast.json", "warnings.json") + "?minute=" + minute,
        { cache: "no-store", signal: AbortSignal.timeout(10000) },
      );
      if (!res.ok) throw Error("Warning snapshot unavailable");
      const fresh: Coast = await res.json();
      set((old) => {
        const next = { ...old };
        for (const key of ["marine", "nswMarine"] as const) {
          const f = fresh[key];
          if (validBulletin(f) && f && f.at >= (old[key]?.at ?? 0))
            next[key] = f;
        }
        return next;
      });
    } catch {
      // The coastal snapshot supplies a second copy. Both expire by issue time.
    } finally {
      checking.current = false;
      wait(false);
    }
  }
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
        for (const key of ["marine", "nswMarine"] as const)
          if (!validBulletin(data[key])) delete data[key];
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
          for (const [id, v] of Object.entries(old.offshore ?? {})) {
            if (v.at > (data.offshore?.[id]?.at ?? 0))
              latest.offshore = { ...latest.offshore, [id]: v };
          }
          for (const key of ["marine", "nswMarine"] as const) {
            const previous = old[key],
              next = data[key];
            if (previous && (!next || previous.at >= next.at))
              latest[key] = previous;
          }
          return latest;
        });
      } catch {
        // Keep timestamped observations until expiry.
      }
    };
    const waves = async () => {
      try {
        const csv = await (await get(waveUrl)).text();
        merge(parseWaves(csv, Date.now()));
        const o = offshoreReadings(csv, Date.now());
        set((old) => ({ ...old, offshore: { ...old.offshore, ...o } }));
      } catch {
        /* Keep timestamped history until replaced. */
      }
    };
    await Promise.all([read(), buoys && waves()]);
    loading.current = false;
  }
  useEffect(() => {
    refresh();
    refreshWarnings();
    const poll = setInterval(() => {
      if (!document.hidden) refreshWarnings();
    }, 60000);
    let i = 0;
    const id = setInterval(() => refresh(++i % 3 === 0), 600000);
    const resume = () => {
      if (!document.hidden) {
        refreshWarnings();
        refresh(false);
      }
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(id);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
  return {
    coast,
    observations,
    refresh: () => {
      refreshWarnings();
      refresh();
    },
    pending,
  };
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
  area,
}: {
  area: string;
  feed?: Bulletin;
  now: number;
}) {
  if (!feed?.items?.length) return null;
  const active = feed.items.filter((item) => !isCancellation(item));
  const cancelled = feed.items.filter(isCancellation);
  const uncertain = active.some((x) => x.unresolved);
  const status = marineStatus(feed, now);
  return (
    <>
      {active.length > 0 && (
        <aside role="alert" className="alert">
          <ShieldAlert />
          <div>
            <b>
              {status === "alert"
                ? area +
                  (uncertain
                    ? " · Check warning coverage"
                    : " · Marine warning")
                : area + " · Previous marine bulletin · current status unknown"}
            </b>
            <p>
              {uncertain
                ? "Warning coverage is uncertain. Do not rely on the predicted window for safety."
                : "The forecast window does not account for this warning."}{" "}
              Check the affected areas and times directly with the Bureau of
              Meteorology.
            </p>
            {active.map((item, i) => (
              <a key={i} href={item.link}>
                {item.title}
              </a>
            ))}
            <small>Feed issued {dateTime(feed.at)} AEST</small>
          </div>
        </aside>
      )}
      {cancelled.length > 0 && (
        <details className="cancellations">
          <summary>
            {area} ·{" "}
            {cancelled.length === 1
              ? "Warning cancelled"
              : cancelled.length + " warnings cancelled"}
            {status === "unknown" || status === "unconfirmed"
              ? " · Current status unknown"
              : ""}
          </summary>
          {cancelled.map((item, i) => (
            <a key={i} href={item.link}>
              {item.title}
            </a>
          ))}
          <small>
            Bureau of Meteorology · Feed issued {dateTime(feed.at)} AEST. Other
            warnings may apply.
          </small>
        </details>
      )}
    </>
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
  const obs = coast.offshore?.[buoyKey(s)];
  const live = obs && now >= obs.at && now - obs.at <= 10800000 ? obs : null;
  const signal =
    s.station === "4224"
      ? claritySignal(
          coast.samples ?? [],
          Math.max(asUTC(r.time), Math.min(now, asUTC(r.time) + 3599999)),
        )
      : null;
  const scene = signal?.latest;
  return (
    <div className="card localpanel">
      {!s.station ? (
        <div>
          <h3>
            <RadioTower />
            {live
              ? live.name + " buoy · " + km(s, live.lat, live.lon) + " km away"
              : "Offshore buoy"}
          </h3>
          <strong>{live ? live.hs.toFixed(2) + " m" : "Unavailable"}</strong>
          <small>
            {live
              ? "Measured " +
                dateTime(live.at) +
                " AEST" +
                (live.sst != null ? " · " + live.sst.toFixed(1) + " °C" : "")
              : "No reading within the past three hours"}
          </small>
        </div>
      ) : (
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
      )}
      {s.station !== "4224" ? (
        <div>
          <h3>
            <Satellite />
            Nearshore colour
          </h3>
          <strong>No local imagery</strong>
          <small>
            Satellite colour and offshore comparisons are unavailable for this
            spot.
          </small>
        </div>
      ) : (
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
