import { TrialPanel } from "./TrialPanel";
import { localFeed, warningGroups } from "./areas";
import { usePlans } from "./usePlans";
import { Planning } from "./Planning";
import { tideAt, phase } from "./tides";
import { RegionalClarity, WeatherHistory } from "./Regional";
import { Water } from "./Water";
import { Explorer, lastSite, save, SiteNote } from "./Explorer";
import { unsettled } from "./optics";
import { RunoffPanel } from "./RunoffPanel";
import { evidence } from "./runoff";
import { Alert, LocalPanel, useCoast } from "./local";
import { refine, marineStatus, claritySignal, asUTC } from "./coast";
import { useEffect, useState, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  RefreshCw,
  Moon,
  Sun,
  Signal,
  Clock3,
  ArrowRight,
  MapPin,
  Sunrise,
  Check,
  LoaderCircle,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import logo from "./wave.svg";
import { sites, regions, forecastGroups } from "./sites";
import { retrieveGroup, local, interval, stale, type Data } from "./provider";
import {
  forecast,
  labels,
  colors,
  band,
  confidence,
  best,
  type Day,
  type Hour,
} from "./model";
import { Chart, span, clock, stamp } from "./chart";
import { Safety, Method, History, Conditions } from "./details";
const fmt = (
  d: string,
  opts: Intl.DateTimeFormatOptions = {
    weekday: "long",
    day: "numeric",
    month: "long",
  },
) =>
  new Date(d + "T12:00Z").toLocaleDateString("en-AU", {
    ...opts,
    timeZone: "UTC",
  });
const short = (d: string) => fmt(d, { weekday: "short", day: "numeric" });
const nav = ["Forecast", "Compare", "How it works"];
// The old sc7 keys used array indexes, which change when a spot is removed.
const cacheKey = (i: number) => "sc8:" + sites[i].name;
function cache(i: number): Data | undefined {
  try {
    const d = JSON.parse(localStorage.getItem(cacheKey(i)) || "null");
    if (
      d?.rows?.length &&
      d.sun &&
      Date.now() >= d.at &&
      Date.now() - d.at < 86400000
    )
      return d;
  } catch {}
}
function useFeeds() {
  const [feeds, set] = useState(() =>
    sites.map((_, i) => ({
      data: cache(i),
      error: "",
      busy: false,
      cached: true,
    })),
  );
  const loading = useRef(false),
    last = useRef(Date.now());
  async function refresh(force = true) {
    if (loading.current) return;
    loading.current = true;
    last.current = Date.now();
    await Promise.all(
      forecastGroups.map(async (group) => {
        const indexes = group.map((s) => sites.indexOf(s));
        if (
          !force &&
          indexes.every(
            (i) => feeds[i].data && Date.now() - feeds[i].data!.at < interval,
          )
        )
          return;
        set((old) =>
          old.map((v, i) =>
            indexes.includes(i) ? { ...v, busy: true, error: "" } : v,
          ),
        );
        const result = await retrieveGroup(group).catch((e) =>
          e instanceof Error ? e : new Error("Forecast unavailable"),
        );
        const updates = indexes.map((i, k) => {
          try {
            if (result instanceof Error) throw result;
            const data = result[k]();
            if (
              !data.marinePoint &&
              feeds[i].data?.marinePoint &&
              !stale(feeds[i].data!, Date.now())
            )
              throw Error("Marine refresh failed.");
            if (data.marinePoint) {
              try {
                localStorage.setItem(cacheKey(i), JSON.stringify(data));
              } catch {}
            }
            return {
              data,
              busy: false,
              cached: false,
              error: data.marinePoint
                ? ""
                : "Offshore data unavailable. Tide and weather still shown.",
            };
          } catch (e) {
            return {
              busy: false,
              cached: true,
              error: e instanceof Error ? e.message : "Forecast unavailable",
            };
          }
        });
        set((old) =>
          old.map((v, i) => ({ ...v, ...updates[indexes.indexOf(i)] })),
        );
      }),
    );
    loading.current = false;
  }
  useEffect(() => {
    refresh(false);
    const id = setInterval(() => refresh(), interval);
    const resume = () => {
      if (!document.hidden && Date.now() - last.current >= interval) {
        refresh();
      }
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
  return { feeds, refresh };
}
function summary({ r, p }: Hour) {
  if (!p) return "Essential inputs are missing for this hour.";
  const waves =
    p.parts[0] >= 65
      ? "Lower waves"
      : p.parts[0] >= 40
        ? "Some swell"
        : "Larger waves";
  const wind =
    r.wind_speed_10m! < 12
      ? "light winds"
      : r.wind_speed_10m! < 22
        ? "moderate winds"
        : "strong winds";
  return (
    waves +
    " and " +
    wind +
    ". " +
    (p.parts[3] < 65
      ? "Recent rain may cloud the water."
      : p.parts[1] < 60
        ? "Recent swell may still be stirring up sand."
        : p.clarity >= 75
          ? "Recent conditions favour clearer water."
          : "Some suspended sand may limit clarity.")
  );
}
function Score({ n }: { n: number | null }) {
  return (
    <b className="score">
      {n != null && <i style={{ background: colors[band(n)] }} />}
      {n ?? "—"}
    </b>
  );
}
function opportunity(days: Day[], today: string, h: number) {
  return days
    .filter((d) => d.complete)
    .map((d) => ({
      d,
      w:
        d.window && (d.date !== today || d.window.start > h)
          ? d.window
          : best(d.hours, d.date === today ? h + 1 : 0),
    }))
    .filter((v) => v.w)
    .sort((a, b) => b.w.avg - a.w.avg)[0];
}
function readTheme() {
  try {
    return localStorage.getItem("theme") === "dark";
  } catch {
    return false;
  }
}
function App() {
  const [now, tick] = useState(Date.now),
    [index, site] = useState(lastSite),
    [selected, select] = useState(""),
    [chosen, pick] = useState<number>(),
    [page, go] = useState(0),
    [dark, theme] = useState(() => readTheme()),
    [sort, order] = useState("Best window");
  const { feeds, refresh: refreshBase } = useFeeds();
  const { coast, observations, refresh: refreshLocal, pending } = useCoast();
  const refresh = () => {
    refreshBase();
    refreshLocal();
  };
  const nsw = sites[index].region === 2;
  const localWarnings = sites.map((site) =>
    localFeed(site.region === 2 ? coast.nswMarine : coast.marine, site),
  );
  const feed = localWarnings[index];
  const status = marineStatus(feed, now);
  const blocked = status === "alert" || status === "unconfirmed";
  const verified = status === "quiet";
  const marineText = pending
    ? "Checking warnings…"
    : blocked
      ? status === "unconfirmed"
        ? "Previous warning · check Bureau"
        : "Local warning · check Bureau"
      : verified
        ? "No local warnings listed · " + stamp(local(feed!.at)) + " AEST"
        : feed
          ? "Warnings overdue · " +
            stamp(local(feed.at)) +
            " AEST · check Bureau"
          : "Warning feed unavailable · check Bureau";
  const adjusted = useMemo(
    () =>
      feeds.map((v, i) =>
        v.data
          ? refine(v.data, observations[sites[i].station], now)
          : undefined,
      ),
    [feeds, observations, now],
  );

  const time = local(now),
    today = time.slice(0, 10),
    hour = +time.slice(11, 13),
    s = sites[index],
    f = feeds[index],
    data = adjusted[index]?.data;
  const date = selected >= today ? selected : today;
  const calendar = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  const previous = useRef(today);
  useEffect(() => {
    if (previous.current !== today) {
      previous.current = today;
      select("");
      pick(undefined);
      refresh();
    }
  }, [today]);
  const raw = useMemo(
    () => adjusted.map((v, i) => (v ? forecast(sites[i], v.data, today) : [])),
    [adjusted, today],
  );
  const times = useMemo(() => feeds.map((f) => f.data?.at ?? 0), [feeds]);
  const { plans, memory } = usePlans(raw, today, times);
  const lists = raw.map((days, i) =>
    !feeds[i].data || now - feeds[i].data!.at >= 86400000
      ? []
      : days.map((d, j) => ({
          ...d,
          window: sites[i].tidal ? undefined : plans[i][j].result.pick,
        })),
  );
  const eligible = (i: number) =>
    !!feeds[i].data &&
    !stale(feeds[i].data!, now) &&
    !!feeds[i].data?.marinePoint &&
    !sites[i].tidal;
  const explorer = (
    <Explorer
      index={index}
      choose={change}
      compare={() => go(1)}
      days={lists}
      paused={sites.map((_, i) => !eligible(i))}
    />
  );
  const days = lists[index],
    day = days.find((d) => d.date === date) ?? days[0],
    pos = days.indexOf(day),
    h =
      chosen ??
      (day?.date === today
        ? hour
        : (plans[index]?.[pos]?.result.pick?.start ?? 12)),
    a = day?.hours.find((v) => v.h === h),
    p = a?.p,
    n = s.tidal ? a?.outlook?.value : p?.value;
  const age = data ? Math.max(0, Math.floor((now - data.at) / 60000)) : 0,
    old = data && stale(data, now);
  const tide = s.tidal && a ? tideAt(s, coast, day.date, h) : null;
  const selectedPlan = plans[index]?.[pos];
  const weather = s.tidal ? selectedPlan?.result.pick : undefined;
  const signal =
    s.station === "4224" && a
      ? claritySignal(
          coast.samples ?? [],
          Math.max(asUTC(a.r.time), Math.min(now, asUTC(a.r.time) + 3599999)),
        )
      : null;
  const info =
    s.station === "4224" && a
      ? evidence(coast, a.r.time, now, p?.rain72 ?? null)
      : null;
  const next = eligible(index) ? opportunity(days, today, hour) : undefined;
  function choose(d?: Day, h?: number) {
    select(d?.date ?? "");
    pick(h);
  }
  function change(i: number, d?: Day) {
    site(i);
    choose(d);
    save("lastSpot", sites[i].name);
    go(0);
    window.scrollTo(0, 0);
  }
  const active = day?.date === today && hour === h;
  const win = s.tidal ? weather : day?.window;
  const elapsed = day?.date === today && win && win.start + 2 <= hour;
  const ongoing = day?.date === today && win && win.start <= hour && !elapsed;
  const rows = lists.map((list, i) => ({
    list,
    i,
    top: eligible(i) ? opportunity(list, today, hour) : undefined,
    current: list.find((d) => d.date === today)?.hours.find((a) => a.h === hour)
      ?.p,
  }));
  const rank = (v: (typeof rows)[number]) =>
    !eligible(v.i)
      ? undefined
      : sort === "Now"
        ? v.current?.value
        : sort === "Today"
          ? v.list[0]?.peak
          : v.top?.w.avg;
  return (
    <div className={dark ? "app dark" : "app"}>
      <header>
        <div className="wrap top">
          <button className="brand" onClick={() => change(index)}>
            <img src={logo} />
            Snorkel<span>Cast</span>
          </button>
          <nav>
            {nav.map((l, i) => (
              <button
                key={l}
                className={page === i ? "on" : ""}
                onClick={() => go(i)}
              >
                {l}
              </button>
            ))}
          </nav>
          <div className="tools">
            {data && (
              <small>
                <i />
                Updated {stamp(local(data.at))} AEST
              </small>
            )}
            <button
              aria-label="Refresh forecast"
              title="Refresh forecast"
              onClick={() => {
                tick(Date.now());
                refresh();
              }}
              disabled={f.busy}
            >
              <RefreshCw className={f.busy ? "spin" : ""} />
            </button>
            <button
              aria-label="Toggle theme"
              onClick={() => {
                theme(!dark);
                try {
                  localStorage.setItem("theme", dark ? "light" : "dark");
                } catch {}
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {page === 1 ? (
          <>
            {warningGroups(localWarnings).map(({ area, feed }) => (
              <Alert key={area} area={area} feed={feed} now={now} />
            ))}
          </>
        ) : (
          <Alert area={sites[index].name} feed={feed} now={now} />
        )}
        {page === 2 ? (
          <Method />
        ) : page === 1 ? (
          <section className="card compare">
            <div className="row">
              <h2>Compare locations</h2>
              <label>
                Sort by{" "}
                <select value={sort} onChange={(e) => order(e.target.value)}>
                  {["Best window", "Today", "Now"].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </label>
            </div>
            <p>
              Daylight peaks in AEST. Scores use experimental exposure
              assumptions and may share offshore grids. Only Kirra and Palm
              Beach use buoy corrections. Stale or unverified forecasts are
              excluded from ranking.
            </p>
            {rows
              .sort((a, b) => (rank(b) ?? -1) - (rank(a) ?? -1))
              .map(({ list, i, top, current }) => (
                <section key={i}>
                  <button onClick={() => change(i)}>
                    <h2>
                      {sites[i].name}
                      <ArrowRight />
                    </h2>
                  </button>
                  <small>
                    {regions[sites[i].region]} · {sites[i].access}
                  </small>
                  {marineStatus(localWarnings[i], now) !== "quiet" && (
                    <p>
                      {marineStatus(localWarnings[i], now) === "alert"
                        ? "Local warning · check Bureau"
                        : "Local warnings unverified · check Bureau"}
                    </p>
                  )}
                  {sites[i].tidal ? (
                    <>
                      <p>
                        Wind &amp; rain index · Separate from reef suitability
                      </p>
                      <div className="week heat">
                        {list.map((d) => (
                          <button key={d.date} onClick={() => change(i, d)}>
                            {d.date === today ? "Today" : short(d.date)}
                            <b>
                              {stale(feeds[i].data!, now)
                                ? "—"
                                : (d.weatherPeak ?? "—")}
                            </b>
                          </button>
                        ))}
                      </div>
                      {!list.length && (
                        <p>{feeds[i].error || "Waiting for data"}</p>
                      )}
                    </>
                  ) : !eligible(i) ? (
                    <p>
                      {feeds[i].error ||
                        (!list.length
                          ? "Waiting for data"
                          : "Incomplete or stale forecast. Ranking paused.")}
                    </p>
                  ) : list.length ? (
                    <>
                      <p>
                        Now {current?.value ?? "—"} · Clarity{" "}
                        {current?.clarity ?? "—"} ·{" "}
                        {confidence(
                          list[0],
                          today,
                          stale(feeds[i].data!, now) ||
                            !adjusted[i]?.ready ||
                            (i === 0 && unsettled(current ?? null)) ||
                            (i === 0 &&
                              evidence(
                                coast,
                                time.slice(0, 13) + ":00",
                                now,
                                current?.rain72 ?? null,
                              ).concern) ||
                            (i === 0 &&
                              !!claritySignal(coast.samples ?? [], now)
                                ?.elevated),
                        )}{" "}
                        confidence · Updated{" "}
                        {Math.max(
                          0,
                          Math.floor((now - feeds[i].data!.at) / 60000),
                        )}{" "}
                        min ago {stale(feeds[i].data!, now) && "· Stale"}
                      </p>
                      <div className="week heat">
                        {list.map((d) => (
                          <button
                            disabled={d.peak == null}
                            key={d.date}
                            onClick={() => change(i, d)}
                            style={{
                              background:
                                d.peak == null ? "#ccc" : colors[band(d.peak)],
                            }}
                          >
                            {d.date === today ? "Today" : short(d.date)}
                            <b>{d.peak ?? "—"}</b>
                          </button>
                        ))}
                      </div>
                      {top && (
                        <p>
                          Best window · {fmt(top.d.date)}, {span(top.w.start)} ·{" "}
                          {top.w.avg}/100
                        </p>
                      )}
                    </>
                  ) : (
                    <p>{feeds[i].error || "Waiting for data"}</p>
                  )}
                </section>
              ))}
          </section>
        ) : (
          <>
            {(f.error || (f.cached && data) || old) && (
              <aside role="alert">
                {f.error}{" "}
                {data && age < 1440
                  ? (old ? "Stale forecast" : "Cached forecast") +
                    " · " +
                    age +
                    " min old"
                  : ""}{" "}
                {f.error && <button onClick={() => refresh()}>Retry</button>}
              </aside>
            )}
            {!day || !a || !data ? (
              <section className="hero">
                <div>{explorer}</div>
                <div className="loading">
                  {f.busy || (!f.error && !data) ? (
                    <>
                      <LoaderCircle className="spin" /> Loading {s.name}{" "}
                      forecast…
                    </>
                  ) : (
                    <>
                      <h2>Forecast unavailable</h2>
                      <button onClick={() => refresh()}>Try again</button>
                    </>
                  )}
                </div>
              </section>
            ) : (
              <>
                <section className="hero">
                  {explorer}
                  <div className="regionLine">
                    {regions[s.region]} · {s.access}
                  </div>
                  <div className="sub">
                    {fmt(day.date)} <span>·</span>{" "}
                    {active ? "Now, " + stamp(time) : clock(h)} AEST{" "}
                    {nsw && (
                      <>
                        {" "}
                        ·{" "}
                        {new Date(a.r.time + "+10:00").toLocaleString("en-AU", {
                          timeZone: "Australia/Sydney",
                          weekday: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })}{" "}
                        NSW
                      </>
                    )}
                  </div>
                  <div className="reading">
                    <div className="ring">
                      <svg viewBox="0 0 120 120">
                        <circle cx="60" cy="60" r="54" stroke="#ffffff36" />
                        <circle
                          cx="60"
                          cy="60"
                          r="54"
                          pathLength="100"
                          strokeDasharray={(n ?? 0) + " 100"}
                          stroke={
                            s.tidal
                              ? "#48e1da"
                              : n != null
                                ? colors[band(n)]
                                : "none"
                          }
                        />
                      </svg>
                      <b>{n ?? "—"}</b>
                      <small>out of 100</small>
                    </div>
                    <div>
                      <h1>
                        {s.tidal
                          ? "Wind & rain"
                          : n != null
                            ? labels[band(n)]
                            : "Unavailable"}
                      </h1>
                      <p>
                        {tide ? (
                          <>
                            Weather index only. Check local flow and boat
                            traffic.
                            <br />
                            {tide.ref.name} ·{" "}
                            {tide.height == null
                              ? "Tide unavailable"
                              : tide.height.toFixed(2) +
                                " m · " +
                                phase(tide.change)}
                          </>
                        ) : info?.concern ? (
                          info.message
                        ) : signal?.elevated ? (
                          "Satellite colour suggests possible turbidity. Clarity may be lower than modelled."
                        ) : info && p ? (
                          (p.parts[1] < 60 || unsettled(p)
                            ? "Recent waves may keep sand suspended."
                            : p.parts[2] < 60
                              ? "Wind may make the surface choppy."
                              : "Wave and wind scores are separate from clarity.") +
                          " " +
                          (info.incomplete
                            ? "Runoff data is incomplete."
                            : "Clarity remains uncertain.")
                        ) : (
                          summary(a)
                        )}
                      </p>
                      <div className="confidence">
                        <Signal />
                        {s.tidal ? (
                          "Tidal site · Local currents unknown"
                        ) : (
                          <>
                            {confidence(
                              day,
                              today,
                              !!old ||
                                !!signal?.elevated ||
                                !!info?.concern ||
                                (!!info && unsettled(a.p)) ||
                                !adjusted[index]?.ready,
                            )}{" "}
                            confidence
                          </>
                        )}
                        {!a.light && " · Night or twilight"}
                      </div>
                    </div>
                  </div>
                  <button
                    className="window"
                    disabled={!win}
                    onClick={() => win && pick(win.start)}
                  >
                    <div>
                      <Sunrise />{" "}
                      {selectedPlan?.result.peak?.start !== win?.start
                        ? s.tidal
                          ? "Selected weather"
                          : "Selected window"
                        : s.tidal
                          ? "Best weather"
                          : "Best predicted window"}
                      {old
                        ? " · Stale"
                        : elapsed
                          ? " · Past"
                          : ongoing
                            ? " · Now"
                            : ""}
                    </div>
                    <b>
                      {win ? span(win.start) : "Insufficient data"}
                      {win && <ArrowRight />}
                    </b>
                  </button>
                </section>
                <p className="windowNote">
                  {s.tidal
                    ? "Wind and rain only."
                    : "Predicted conditions only."}{" "}
                  {old
                    ? "Forecast overdue. "
                    : win &&
                        !(s.tidal
                          ? day.hours.length === 24 &&
                            day.hours.every((v) => v.outlook)
                          : day.complete)
                      ? "Partial forecast. "
                      : ""}
                  {blocked
                    ? "Check the Bureau warning before making plans."
                    : !verified
                      ? "Warnings unverified. Check the Bureau before making plans."
                      : "Always check local hazards before entry."}
                </p>
                {selectedPlan && (
                  <Planning
                    key={selectedPlan.key}
                    result={selectedPlan.result}
                    history={selectedPlan.history}
                    tidal={s.tidal}
                    pick={pick}
                    memory={memory}
                  />
                )}
                <div className="row dates">
                  <h2>7-day forecast</h2>
                  <a className="warning" href="#safety">
                    {marineText}
                  </a>
                  <div className="controls">
                    <button
                      disabled={pos <= 0}
                      aria-label="Previous day"
                      onClick={() => choose(days[pos - 1])}
                    >
                      <ChevronLeft />
                    </button>
                    <button onClick={() => choose()}>Today</button>
                    <button
                      aria-label="Next day"
                      disabled={!days[pos + 1]}
                      onClick={() => choose(days[pos + 1])}
                    >
                      <ChevronRight />
                    </button>
                    <button
                      aria-label="Calendar"
                      onClick={() =>
                        calendar.current?.showPicker
                          ? calendar.current.showPicker()
                          : calendar.current?.focus()
                      }
                    >
                      <CalendarDays />
                      <input
                        aria-label="Choose date"
                        ref={calendar}
                        type="date"
                        min={today}
                        max={days.at(-1)?.date}
                        value={day.date}
                        onChange={(e) =>
                          choose(days.find((d) => d.date === e.target.value))
                        }
                      />
                    </button>
                  </div>
                </div>
                {s.tidal && (
                  <small>
                    Daylight peak · Wind &amp; rain index out of 100
                  </small>
                )}
                <div className="week">
                  {days.map((d, i) => (
                    <button
                      key={d.date}
                      title={
                        s.tidal
                          ? "Wind and rain index · " +
                            (d.weatherPeak ?? "Unavailable")
                          : "Daylight peak · " + (d.peak ?? "Unavailable")
                      }
                      aria-pressed={pos === i}
                      disabled={
                        !s.tidal && d.peak == null && !!data.marinePoint
                      }
                      onClick={() => choose(d)}
                    >
                      <span>{d.date === today ? "Today" : short(d.date)}</span>
                      {s.tidal ? (
                        <b>{d.weatherPeak ?? "—"}</b>
                      ) : (
                        <Score n={d.peak} />
                      )}
                    </button>
                  ))}
                </div>
                <div className="dashboard">
                  <Chart
                    key={s.name + day.date}
                    tidal={s.tidal}
                    weather={weather}
                    day={day}
                    hour={h}
                    pick={pick}
                    now={day.date === today ? hour : undefined}
                  />
                  <Conditions
                    a={a}
                    day={day}
                    kirra={!!info}
                    tidal={s.tidal}
                    prev={data.rows[data.rows.indexOf(a.r) - 1]}
                  />
                </div>
                <TrialPanel
                  key={s.name}
                  s={s}
                  day={day}
                  a={a}
                  data={data}
                  coast={coast}
                  now={now}
                  pick={pick}
                />
                <LocalPanel
                  s={s}
                  r={a.r}
                  coast={coast}
                  buoy={adjusted[index]!}
                  now={now}
                />
                <Water
                  s={s}
                  day={day}
                  a={a}
                  coast={coast}
                  now={now}
                  pick={pick}
                  point={data.marinePoint}
                />
                <SiteNote index={index} />
                {info ? (
                  <RunoffPanel conditions={a.p} info={info} time={a.r.time} />
                ) : (
                  <RegionalClarity
                    s={s}
                    a={a}
                    data={data}
                    coast={coast}
                    now={now}
                  />
                )}
                <Safety s={s} marine={marineText} />
                {next && !old && (
                  <button
                    className="opportunity card"
                    onClick={() => {
                      choose(next.d, next.w.start);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    <Clock3 />{" "}
                    <div>
                      Best upcoming forecast
                      <b>
                        {fmt(next.d.date)}{" "}
                        <span style={{ whiteSpace: "nowrap" }}>
                          · {span(next.w.start)}
                        </span>
                      </b>
                    </div>
                    <Score n={Math.round(next.w.avg)} />
                    <ArrowRight />
                  </button>
                )}
                <div className="lower">
                  {s.tidal ? (
                    <WeatherHistory day={day} a={a} data={data} />
                  ) : (
                    <History a={a} day={day} s={s} grid={data.grid} />
                  )}
                </div>
              </>
            )}
          </>
        )}
        {(page !== 0 || !a) && <Safety s={s} marine={marineText} />}
        <footer>
          Region artwork is illustrative · Times use AEST throughout
          <br />
          Uki flow via{" "}
          <a href="https://www.bom.gov.au/waterdata/">
            Bureau of Meteorology Water Data Online
          </a>{" "}
          · Station 201900 · WaterNSW ·{" "}
          <a href="https://creativecommons.org/licenses/by/3.0/au/">
            CC BY 3.0 AU
          </a>
          <br />
          Queensland Government buoy and MSQ tide data · CC BY 4.0 · Contains
          modified Copernicus Sentinel data via Earth Search · Marine RSS ©
          Commonwealth of Australia, Bureau of Meteorology
          <br />
          Model data from <a href="https://open-meteo.com/">Open-Meteo</a> ·
          ECMWF, NOAA, DWD and E.U. Copernicus Marine Service Information (
          <a href="https://doi.org/10.48670/moi-00017">waves</a>,{" "}
          <a href="https://doi.org/10.48670/moi-00016">ocean</a>) ·{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> ·
          Scores by SnorkelCast
          <br />
          {data && "Retrieved " + local(data.at).replace("T", " ") + " AEST · "}
          Suitability only. Check local warnings and closures.
        </footer>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
