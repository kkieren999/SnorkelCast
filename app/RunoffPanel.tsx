import { CloudRain, Satellite, Waves, ChevronDown } from "lucide-react";
import type { evidence } from "./runoff";
import { stamp } from "./chart";
const num = (n: number | null, unit: string) =>
  n == null ? "Unavailable" : n + " " + unit;
export function RunoffPanel({
  info,
  time,
}: {
  info: ReturnType<typeof evidence>;
  time: string;
}) {
  const { rain, flow, last, pair, message, concern, elevated, localRain } =
    info;
  return (
    <section className="card runoff">
      <div className="row">
        <h2>Kirra water clarity</h2>
        <b className={concern ? "caution" : ""}>Low confidence</b>
      </div>
      <p>{message}</p>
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
      <details>
        <summary>
          What the observations tell us <ChevronDown />
        </summary>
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
          <b>Sand pumping is unverified.</b> We could not verify dated releases
          by outlet from{" "}
          <a href="https://www.tweedsandbypass.nsw.gov.au/operations/sand-delivery.html">
            Tweed Sand Bypassing
          </a>
          . No assumption is made about whether pumping took place.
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
