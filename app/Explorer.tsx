import { useEffect, useState, useRef, lazy, Suspense } from "react";
import {
  Search,
  Star,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  MapPin,
  Map as MapIcon,
  X,
  Check,
  LocateFixed,
  ArrowRight,
} from "lucide-react";
import { sites, regions, matches, mapLink } from "./sites";
import { band, colors, type Day } from "./model";
import { clock, stamp } from "./chart";
import "./explorer.css";
const CoastMap = lazy(() => import("./CoastMap"));
function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function lastSite() {
  return Math.max(
    0,
    sites.findIndex((s) => s.name === read("lastSpot")),
  );
}
function savedNames(): string[] {
  const a = read("savedSpots");
  return Array.isArray(a)
    ? a.filter((x) => sites.some((s) => s.name === x))
    : [];
}
export function Explorer({
  index,
  choose,
  compare,
  days,
  paused,
}: {
  index: number;
  choose: (i: number, d?: Day) => void;
  compare: () => void;
  days: Day[][];
  paused: boolean[];
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    start = useRef<number | undefined>(undefined);
  const [region, setRegion] = useState(-1),
    [q, search] = useState(""),
    [filter, setFilter] = useState(""),
    [fav, setFav] = useState(savedNames),
    [notice, setNotice] = useState(""),
    [distance, setDistance] = useState<number[]>([]),
    [open, setOpen] = useState(false);
  const selected = sites[index];
  const weekend = filter === "Weekend",
    map = filter === "Map",
    home = region === -1 && !q && !filter;
  const rows = sites.map((s, i) => {
    const day = weekend
      ? days[i]
          .filter((d) =>
            [0, 6].includes(new Date(d.date + "T12:00Z").getUTCDay()),
          )
          .sort((a, b) => (b.peak ?? -1) - (a.peak ?? -1))[0]
      : days[i][0];
    return { s, i, day, value: !paused[i] && day?.complete ? day.peak : null };
  });
  const group = rows.filter(
    ({ s }) =>
      (region < 0 || region === s.region) &&
      matches(s, q) &&
      (filter !== "Boat" || /boat/i.test(s.access)) &&
      (filter !== "Shore" || !/^(boat)/i.test(s.access)) &&
      (filter !== "Saved" || fav.includes(s.name)),
  );
  if (filter === "Near me" && distance.length)
    group.sort((a, b) => distance[a.i] - distance[b.i]);
  if (filter === "Best today" || weekend)
    group.sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  function reset() {
    setRegion(-1);
    search("");
    setFilter("");
    setNotice("");
  }
  function close() {
    dialog.current?.close();
  }
  function visit(i: number, d?: Day) {
    close();
    choose(i, d);
  }
  function toggle(name: string) {
    const next = fav.includes(name)
      ? fav.filter((n) => n !== name)
      : [name, ...fav];
    setFav(next);
    if (!save("savedSpots", next)) setNotice("Saved for this session only.");
  }
  function locate() {
    if (!navigator.geolocation)
      return setNotice("Location unavailable. Browse by region.");
    setNotice("Finding nearby spots…");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        setDistance(
          sites.map((s) =>
            Math.round(
              111 *
                Math.hypot(
                  s.lat - c.latitude,
                  (s.lon - c.longitude) *
                    Math.cos((c.latitude * Math.PI) / 180),
                ),
            ),
          ),
        );
        setNotice("");
      },
      () => setNotice("Location unavailable. Browse by region."),
      { timeout: 9000 },
    );
  }
  function row({ s, i, value, day }: (typeof rows)[number]) {
    const liked = fav.includes(s.name);
    return (
      <div className="spot" key={i}>
        <button
          onClick={() => visit(i, weekend ? day : undefined)}
          aria-label={s.name}
        >
          <span>
            {s.name} {i === index && <Check size={14} />}
            <small>
              {filter === "Near me" && distance.length > 0
                ? distance[i] + " km · "
                : ""}
              {s.access} · {s.kind}
              {weekend && day
                ? " · " +
                  new Date(day.date + "T12:00Z").toLocaleDateString("en-AU", {
                    weekday: "short",
                    timeZone: "UTC",
                  })
                : ""}
            </small>
          </span>
          {s.tidal ? (
            <small>Tides</small>
          ) : (
            <b className="peak">
              {value != null && (
                <i style={{ background: colors[band(value)] }} />
              )}
              {value ?? "—"}
            </b>
          )}
        </button>
        <button
          aria-label={(liked ? "Unsave " : "Save ") + s.name}
          aria-pressed={liked}
          onClick={() => toggle(s.name)}
        >
          <Star fill={liked ? "currentColor" : "none"} />
        </button>
      </div>
    );
  }
  useEffect(() => {
    if (open) {
      const old = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = old;
      };
    }
  }, [open]);
  return (
    <>
      <div className="location">
        <button
          ref={trigger}
          aria-label={selected.name}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            reset();
            const d = dialog.current!,
              r = trigger.current!.getBoundingClientRect();
            d.style.setProperty(
              "--left",
              Math.max(12, Math.min(r.left, innerWidth - 480)) + "px",
            );
            d.style.setProperty(
              "--top",
              Math.max(12, Math.min(r.bottom + 8, innerHeight - 666)) + "px",
            );
            d.showModal();
            setOpen(true);
          }}
        >
          <MapPin />
          {selected.name}
          <ChevronDown />
        </button>
      </div>
      <dialog
        className="explorer"
        ref={dialog}
        aria-label="Explore snorkelling spots"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="sheet">
          <div
            className="sheetTop"
            onTouchStart={(e) => (start.current = e.touches[0].clientY)}
            onTouchEnd={(e) => {
              if (
                e.changedTouches[0].clientY - (start.current ?? Infinity) >
                60
              )
                close();
            }}
          >
            {!home && (
              <button aria-label="Back to regions" onClick={reset}>
                <ChevronLeft />
              </button>
            )}
            <h2>
              {region >= 0
                ? regions[region]
                : home
                  ? "Explore the coast"
                  : filter || "Search locations"}
            </h2>
            <button aria-label="Close locations" onClick={close}>
              <X />
            </button>
          </div>
          <label className="find">
            <Search />
            <input
              type="search"
              aria-label="Search locations"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                setRegion(-1);
              }}
              placeholder="Search spots or regions"
            />
          </label>
          <div className="chips">
            {[
              "Saved",
              "Shore",
              "Boat",
              "Best today",
              "Weekend",
              "Near me",
              "Map",
            ].map((f) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => {
                  setFilter(filter === f ? "" : f);
                  setNotice("");
                  if (f === "Near me" && !distance.length && filter !== f)
                    locate();
                }}
              >
                {f === "Saved" ? (
                  <Star />
                ) : f === "Near me" ? (
                  <LocateFixed />
                ) : f === "Map" ? (
                  <MapIcon />
                ) : null}
                {f}
              </button>
            ))}
          </div>
          <div className="spotList" key={region + filter + q}>
            {notice && <small role="status">{notice}</small>}
            {home ? (
              <>
                {fav.length > 0 && (
                  <>
                    <div className="caption">
                      Favourites{" "}
                      <button onClick={() => setFilter("Saved")}>
                        All {fav.length} <ChevronRight />
                      </button>
                    </div>
                    {fav
                      .slice(0, 2)
                      .map((n) => row(rows.find((r) => r.s.name === n)!))}
                  </>
                )}
                <div className="caption">
                  Regions <small>Today’s daylight peak</small>
                </div>
                {regions.map((name, id) => {
                  const items = rows.filter((r) => r.s.region === id),
                    peak = Math.max(...items.map((r) => r.value ?? -1));
                  return (
                    <button
                      key={name}
                      className={"region region" + id}
                      onClick={() => setRegion(id)}
                    >
                      <span>
                        {name}
                        <small>
                          {items.length} spots
                          {peak >= 0
                            ? " · Top score " + peak + "/100"
                            : " · Scores paused"}
                        </small>
                      </span>
                      <ChevronRight />
                    </button>
                  );
                })}
              </>
            ) : (
              <>
                <div className="caption">
                  {group.length} spots{" "}
                  <small>
                    {weekend
                      ? "Weekend daylight peak"
                      : "Today’s daylight peak"}
                  </small>
                </div>
                {group.some((r) => r.value == null && !r.s.tidal) && (
                  <small>
                    Scores pause for missing or stale data and state marine
                    bulletins.
                  </small>
                )}
                {map && group.length > 0 && (
                  <Suspense fallback={<small>Loading map…</small>}>
                    {open && <CoastMap rows={group} visit={visit} />}
                  </Suspense>
                )}
                {!group.length ? (
                  <p>
                    {filter === "Saved"
                      ? "Tap a star beside a spot to save it here."
                      : "No matching spots. Try another name or filter."}
                  </p>
                ) : (
                  group.map(row)
                )}
              </>
            )}
          </div>
          <button
            className="allSpots"
            onClick={() => {
              close();
              compare();
            }}
          >
            Compare all 15 spots <ArrowRight />
          </button>
        </div>
      </dialog>
    </>
  );
}

export function SiteNote({ index }: { index: number }) {
  const s = sites[index];
  return (
    <section className="card spotNote">
      <div className="row">
        <h2>
          {s.kind} · {s.access}
        </h2>
        <a href={mapLink(s)} target="_blank" rel="noreferrer">
          Area map
        </a>
      </div>
      <p>{s.description}</p>
      {!s.station && (
        <small>
          {s.tidal
            ? "Local currents and slack water are unresolved."
            : "Experimental offshore model. Reef depth, shore break and local currents are unresolved."}{" "}
          Area pins are approximate. Check entry and access locally.
        </small>
      )}
    </section>
  );
}
export function TidalDay({
  day,
  h,
  pick,
}: {
  day: Day;
  h: number;
  pick: (h: number) => void;
}) {
  const { r, outlook } = day.hours.find((v) => v.h === h)!;
  const n = (x: number | null, u: string) =>
    x == null ? "Unavailable" : x + " " + u;
  return (
    <section className="card tidal">
      <div className="row">
        <h2>Weather at {clock(h)} AEST</h2>
        <select
          aria-label="Weather hour"
          value={h}
          onChange={(e) => pick(+e.target.value)}
        >
          {day.hours.map((a) => (
            <option value={a.h} key={a.h}>
              {clock(a.h)}
            </option>
          ))}
        </select>
      </div>
      <div className="observations">
        <div>
          <h3>Wind</h3>
          <strong>{n(r.wind_speed_10m, "km/h")}</strong>
          <small>Gusts {n(r.wind_gusts_10m, "km/h")}</small>
        </div>
        <div>
          <h3>Rain</h3>
          <strong>{n(r.rain, "mm")}</strong>
          <small>Air {n(r.temperature_2m, "°C")}</small>
        </div>
        <div>
          <h3>Daylight</h3>
          <strong>
            {stamp(day.rise)} – {stamp(day.set)}
          </strong>
          <small>UV index {r.uv_index ?? "—"}</small>
        </div>
      </div>
      <p>
        Prior 24 h · {n(outlook ? +outlook.mm24.toFixed(1) : null, "mm")} ·
        Prior 72 h · {n(outlook ? +outlook.mm.toFixed(1) : null, "mm")}
      </p>
      <small>
        Modelled rain includes forecast hours. Runoff may affect clarity. Water
        quality is unverified.
      </small>
      <details>
        <summary>How the wind &amp; rain index works</summary>
        <p>
          Higher values mean lighter winds and less recent rainfall. Wind
          contributes 45%, gusts 20% and recent rain 35%. The weather window
          compares consecutive daylight hours. Local flow, vessel traffic and
          visibility are outside this index. Confirm conditions locally before
          entering.
        </p>
      </details>
    </section>
  );
}
