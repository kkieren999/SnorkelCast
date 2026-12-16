import { unsettled } from "./optics";
import { RunoffPanel } from "./RunoffPanel";
import { evidence } from "./runoff";
import { Alert, LocalPanel, useCoast } from "./local";
import { refine, marineStatus, claritySignal, asUTC } from "./coast";
import { useEffect, useState, useRef } from "react";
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
import { sites } from "./sites";
import { retrieve, local, interval, stale, type Data } from "./provider";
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
function cache(i: number): Data | undefined {
  try {
    const d = JSON.parse(localStorage.getItem("sc3" + i) || "null");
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
      sites.map(async (s, i) => {
        if (
          !force &&
          feeds[i].data &&
          Date.now() - feeds[i].data!.at < interval
        )
          return;
        function update(changes: Partial<(typeof feeds)[number]>) {
          set((old) => old.map((v, j) => (j === i ? { ...v, ...changes } : v)));
        }
        update({ busy: true, error: "" });
        try {
          const data = await retrieve(s);
          update({ data, busy: false, cached: false });
          try {
            localStorage.setItem("sc3" + i, JSON.stringify(data));
          } catch {}
        } catch (e) {
          update({
            busy: false,
            cached: true,
            error:
              e instanceof Error && e.name === "TimeoutError"
                ? "Forecast request timed out."
                : e instanceof Error
                  ? e.message
                  : "Forecast unavailable.",
          });
        }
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
    .map((d) => ({ d, w: best(d.hours, d.date === today ? h + 1 : 0) }))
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
    [index, site] = useState(0),
    [selected, select] = useState(""),
    [chosen, pick] = useState<number>(),
    [menu, show] = useState(false),
    [page, go] = useState(0),
    [dark, theme] = useState(() => readTheme()),
    [sort, order] = useState("Best window");
  const { feeds, refresh: refreshBase } = useFeeds();
  const {
    coast,
    observations,
    refresh: refreshLocal,
    pending,
    failed,
  } = useCoast();
  const refresh = () => {
    refreshBase();
    refreshLocal();
  };
  const status = marineStatus(coast.marine, now);
  const blocked = status === "alert" || status === "unconfirmed";
  const verified = !failed && status === "quiet";
  const marineText = blocked
    ? "Marine bulletin · windows paused"
    : verified
      ? "No QLD marine items · " + stamp(local(coast.marine!.at)) + " AEST"
      : "Marine status unknown";
  const adjusted = feeds.map((v, i) =>
    v.data ? refine(v.data, observations[sites[i].station], now) : undefined,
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
  const lists = feeds.map((v, i) =>
    v.data && now - v.data.at < 86400000
      ? forecast(sites[i], adjusted[i]!.data, today).map((d) =>
          blocked || pending ? { ...d, window: undefined } : d,
        )
      : [],
  );
  const days = lists[index],
    day = days.find((d) => d.date === date) ?? days[0],
    pos = days.indexOf(day),
    h = chosen ?? (day?.date === today ? hour : (day?.window?.start ?? 12)),
    a = day?.hours.find((v) => v.h === h),
    p = a?.p,
    n = p?.value;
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
  const age = data ? Math.max(0, Math.floor((now - data.at) / 60000)) : 0,
    old = data && stale(data, now);
  const next = opportunity(days, today, hour);
  function choose(d?: Day, h?: number) {
    select(d?.date ?? "");
    pick(h);
  }
  function change(i: number, d?: Day) {
    site(i);
    choose(d);
    show(false);
    go(0);
    window.scrollTo(0, 0);
  }
  const active = day?.date === today && hour === h;
  const win =
    !blocked && !pending && day?.complete
      ? best(day.hours, day.date === today ? hour + 1 : 0)
      : undefined;
  const rows = lists.map((list, i) => ({
    list,
    i,
    top: opportunity(list, today, hour),
    current: list.find((d) => d.date === today)?.hours.find((a) => a.h === hour)
      ?.p,
  }));
  const comparable =
    !blocked &&
    !pending &&
    adjusted.every((v) => v?.ready === adjusted[0]?.ready) &&
    rows.every(
      (v) =>
        v.list.length === 7 &&
        v.list.every((d) => d.complete) &&
        !stale(feeds[v.i].data!, now),
    );
  const rank = (v: (typeof rows)[number]) =>
    sort === "Now"
      ? v.current?.value
      : sort === "Today"
        ? v.list[0]?.peak
        : v.top?.w.avg;
  return (
    <div
      className={dark ? "app dark" : "app"}
      onClick={() => show(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") show(false);
      }}
    >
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
        <Alert feed={coast.marine} now={now} />
        {page === 2 ? (
          <Method />
        ) : page === 1 ? (
          <section className="card compare">
            <div className="row">
              <h2>Compare reefs</h2>
              <label>
                Sort by{" "}
                <select
                  disabled={!comparable}
                  value={sort}
                  onChange={(e) => order(e.target.value)}
                >
                  {["Best window", "Today", "Now"].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </label>
            </div>
            <p>
              Daily daylight peaks · Select a day to explore. Both sites can
              share one offshore grid. Small differences may reflect assumed
              shelter.
            </p>
            {!comparable && (
              <p>
                Ranking paused. Both forecasts need comparable buoy coverage,
                fresh complete data and no outstanding marine bulletin.
              </p>
            )}
            {(comparable
              ? rows.sort((a, b) => (rank(b) ?? -1) - (rank(a) ?? -1))
              : rows
            ).map(({ list, i, top, current }) => (
              <section key={i}>
                <button onClick={() => change(i)}>
                  <h2>
                    {sites[i].name}
                    <ArrowRight />
                  </h2>
                </button>
                {list.length ? (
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
                    {top && comparable && (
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
              <section className="hero loading">
                {f.busy || (!f.error && !data) ? (
                  <>
                    <LoaderCircle className="spin" /> Loading {s.name} forecast…
                  </>
                ) : (
                  <>
                    <h2>Forecast unavailable</h2>
                    <button onClick={() => refresh()}>Try again</button>
                  </>
                )}
              </section>
            ) : (
              <>
                <section className="hero">
                  <div className="location">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        show(!menu);
                      }}
                      aria-expanded={menu}
                    >
                      {s.name} <ChevronDown />
                    </button>
                    {menu && (
                      <div className="menu">
                        {sites.map((v, i) => (
                          <button key={v.name} onClick={() => change(i)}>
                            <MapPin />
                            {v.name}
                            {i === index && <Check />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="sub">
                    {fmt(day.date)} <span>·</span>{" "}
                    {active ? "Now, " + stamp(time) : clock(h)} AEST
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
                          stroke={n != null ? colors[band(n)] : "none"}
                        />
                      </svg>
                      <b>{n ?? "—"}</b>
                      <small>out of 100</small>
                    </div>
                    <div>
                      <h1>{n != null ? labels[band(n)] : "Unavailable"}</h1>
                      <p>
                        {blocked
                          ? "Check the Bureau bulletin before planning a trip. This score describes conditions only."
                          : info?.concern
                            ? info.message
                            : signal?.elevated
                              ? "Satellite colour suggests possible turbidity. Clarity may be lower than modelled."
                              : info && p
                                ? (p.parts[1] < 60 || unsettled(p)
                                    ? "Recent waves may keep sand suspended."
                                    : p.parts[2] < 60
                                      ? "Wind may make the surface choppy."
                                      : "Wave and wind scores are separate from clarity.") +
                                  " " +
                                  (info.incomplete
                                    ? "Runoff data is incomplete."
                                    : "Clarity remains uncertain.")
                                : summary(a)}
                      </p>
                      <div className="confidence">
                        <Signal />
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
                        {!a.light && " · Night or twilight"}
                      </div>
                    </div>
                  </div>
                  <button
                    className="window"
                    disabled={!win || old}
                    onClick={() => win && pick(win.start)}
                  >
                    <div>
                      <Sunrise />{" "}
                      {blocked
                        ? "Marine bulletin"
                        : pos === 0
                          ? "Best window today"
                          : "Best window"}
                    </div>
                    <b>
                      {pending
                        ? "Checking…"
                        : blocked
                          ? "Windows paused"
                          : old
                            ? "Stale data"
                            : win
                              ? span(win.start)
                              : day.complete
                                ? "No window left"
                                : "Partial data"}
                      {win && !old && <ArrowRight />}
                    </b>
                  </button>
                </section>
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
                <div className="week">
                  {days.map((d, i) => (
                    <button
                      key={d.date}
                      title={"Daylight peak · " + (d.peak ?? "Unavailable")}
                      aria-pressed={pos === i}
                      disabled={d.peak == null}
                      onClick={() => choose(d)}
                    >
                      <span>{d.date === today ? "Today" : short(d.date)}</span>
                      <Score n={d.peak} />
                    </button>
                  ))}
                </div>
                <div className="dashboard">
                  <Chart
                    key={day.date}
                    day={day}
                    hour={h}
                    pick={pick}
                    now={day.date === today ? hour : undefined}
                  />
                  <Conditions
                    a={a}
                    day={day}
                    kirra={!!info}
                    prev={data.rows[data.rows.indexOf(a.r) - 1]}
                  />
                </div>
                <LocalPanel
                  s={s}
                  r={a.r}
                  coast={coast}
                  buoy={adjusted[index]!}
                  now={now}
                />
                {info && (
                  <RunoffPanel conditions={a.p} info={info} time={a.r.time} />
                )}
                <Safety s={s} marine={marineText} />
                {next && !old && !blocked && !pending && (
                  <button
                    className="opportunity card"
                    onClick={() => {
                      choose(next.d, next.w.start);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    <Clock3 />{" "}
                    <div>
                      Best upcoming window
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
                  <History a={a} day={day} s={s} grid={data.grid} />
                </div>
              </>
            )}
          </>
        )}
        {(page !== 0 || !a) && <Safety s={s} marine={marineText} />}
        <footer>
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
