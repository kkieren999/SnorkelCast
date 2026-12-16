import { parseUki, ukiUrl, shiftDate, hourlyRain } from "../app/runoff.ts";
import { local } from "../app/provider.ts";
async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw Error("Catchment HTTP " + r.status);
  return r;
}
export async function discharge() {
  const today = local(Date.now()).slice(0, 10);
  return parseUki(
    await (await get(ukiUrl(shiftDate(today, -14), today))).text(),
  );
}
export async function catchmentRain() {
  const j = await (
    await get(
      "https://api.open-meteo.com/v1/forecast?latitude=-28.37&longitude=153.32&hourly=rain&past_days=4&forecast_days=7&timezone=Australia%2FBrisbane",
    )
  ).json();
  const rows = hourlyRain(j);
  if (!Object.keys(rows).length) throw Error("No Tweed rain data");
  return rows;
}
