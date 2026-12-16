import { useState } from "react";
import { lightRange, unsettled, type Conditions } from "./optics";
import { CloudRain, Satellite, Waves, ChevronDown } from "lucide-react";
import type { evidence } from "./runoff";
import { stamp } from "./chart";
const num = (n: number | null, unit: string) =>
  n == null ? "Unavailable" : n + " " + unit;
export function RunoffPanel({
  conditions,
  info,
  time,
}: {
  conditions: Conditions;
  info: ReturnType<typeof evidence>;
  time: string;
}) {
  const [depth, setDepth] = useState(3);
  const light = lightRange(depth);
  const settling = unsettled(conditions);
  const { rain, flow, last, pair, message, concern, elevated, localRain } =
    info;
  return (
    <section className="card runoff">
      <div className="row">
        <h2>Kirra water clarity</h2>
        <b className={concern || settling ? "caution" : ""}>Low confidence</b>
      </div>
      <p>{message}</p>
      {settling && (
        <p>
          <b>Sand may still be settling.</b> Waves have eased, but a slower
          recovery model still suggests disturbed water.
        </p>
      )}
      <div className="observations">
        <div>
          <h3>
            <CloudRain />
            Previous 72 hours
          </h3>
          <strong>{num(localRain, "mm")} at Kirra</strong>
          <small>
            {rain == null ? "Uki rain unavailable" : rain + " mm near Uki"} ·
            Through {stamp(time)}
          </small>
        </div>
        <div>
          <h3>
            <Waves />
            Tweed River at Uki
          </h3>
          <strong>{num(flow, "m³/s")}</strong>
          <small>
            {flow != null && last
              ? "Daily mean · " + last
              : "No recent daily mean for this date"}
          </small>
        </div>
        <div>
          <h3>
            <Satellite />
            Offshore comparison
          </h3>
          <strong>
            {!pair
              ? "No recent pair"
              : elevated
                ? "Elevated contrast"
                : "Within usual range"}
          </strong>
          <small>
            {pair
              ? "Sentinel-2 · " +
                new Date(pair.at).toLocaleString("en-AU", {
                  day: "numeric",
                  month: "short",
                  timeZone: "Australia/Brisbane",
                })
              : "Requires two usable areas within 48 h"}
          </small>
        </div>
      </div>
      <div className="optical">
        <label>
          Blue light at {depth} m
          <input
            aria-label="Depth in metres"
            type="range"
            min="1"
            max="6"
            value={depth}
            onChange={(event) => setDepth(Number(event.target.value))}
          />
          <output>
            {light.low}–{light.high}%
          </output>
        </label>
        <small>
          {light.note} This shows light travelling down through water. You may
          see much less across the reef.
        </small>
      </div>
      <details>
        <summary>
          What the observations tell us <ChevronDown />
        </summary>
        <p>
          This historical range stays the same across forecast hours. The slider
          estimates the share of blue light remaining at depth from NOAA
          satellite data offshore. It assumes uniform water and excludes the
          seabed. The depth is illustrative. Actual reef depth varies with
          location and tide.
        </p>
        <p>
          We check whether sand could linger by doubling the wave recovery time
          from 24 to 48 hours. A warning appears when only the faster model
          rates wave history as good or better. This sensitivity check leaves
          the score unchanged.
        </p>
        <p>
          Rain totals are modelled, including forecast hours for future dates.
          Uki is an upstream gauge. Its daily readings can be provisional and do
          not measure sediment at Kirra. We flag 20 mm of rain in 72 hours or 10
          m³/s at Uki as reasons for caution. These experimental thresholds do
          not change the score.
        </p>
        <p>
          We compare two areas of the same satellite image, one near Kirra and
          another 5 km farther east.{" "}
          {pair && (
            <>
              Their green–blue and red–near-infrared differences were{" "}
              {pair.green} and {pair.red} reflectance units (×10⁻⁴).{" "}
            </>
          )}
          Clouds, glare, depth and algae can all change the colour.
        </p>
        <p>
          <b>Current pumping is unknown.</b> The archived operator table lists
          264,112 m³ pumped at Kirra across 11 months from 2001 to 2003. It ends
          in January 2024. Other outlets can also move sand towards the reef.{" "}
          <a href="https://github.com/kkieren999/SnorkelCast/blob/main/docs/pumping.csv">
            Check monthly deliveries by outlet
          </a>
          .
        </p>
        <p>
          Professional surveys in 2023 reported poor visibility in early May and
          excellent visibility on 8 June across the study area. Kirra’s model
          ranked June higher. It also scored a moderate June 2022 visit above
          both, so it cannot establish how far you’ll see.{" "}
          <a href="https://github.com/kkieren999/SnorkelCast/blob/main/docs/optics.md">
            Field observations and model results
          </a>
          .
        </p>
        <p>
          In 40 withheld satellite comparisons, the clarity score had only a
          weak relationship with water colour. It cannot predict visibility in
          metres.{" "}
          <a href="https://github.com/kkieren999/SnorkelCast/blob/main/docs/clarity.md">
            Read the validation results
          </a>
          .
        </p>
      </details>
    </section>
  );
}
