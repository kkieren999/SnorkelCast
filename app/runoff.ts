const day = 86400000;
export function shiftDate(date: string, delta: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + delta * day)
    .toISOString()
    .slice(0, 10);
}
export type Flow = Record<string, number>;
export function parseUki(csv: string) {
  const result: Flow = {};
  if (
    !csv.includes("#ts_id;131970010") ||
    !csv.includes("#Timestamp;Value;Quality Code")
  )
    throw Error("Unexpected Uki series");
  for (const line of csv.split(/\r?\n/)) {
    const [stamp, value, quality] = line.split(";");
    if (
      !/^\d{4}-\d\d-\d\dT00:00:00.000\+10:00$/.test(stamp) ||
      !value?.trim() ||
      !["10", "140"].includes(quality) ||
      !Number.isFinite(+value) ||
      +value < 0
    )
      continue;
    const key = stamp.slice(0, 10);
    if (key in result) throw Error("Duplicate gauge day");
    result[key] = +value;
  }
  if (!Object.keys(result).length) throw Error("No usable discharge readings");
  return result;
}
export function ukiUrl(start: string, end: string) {
  return (
    "https://www.bom.gov.au/waterdata/services?service=kisters&type=queryServices&request=getTimeseriesValues&datasource=0&format=csv&ts_id=131970010&from=" +
    start +
    "&to=" +
    end +
    "&returnfields=Timestamp,Value,Quality%20Code"
  );
}
export type RainHours = Record<string, number>;
export function hourlyRain(data: {
  hourly_units?: { rain?: string };
  hourly?: { time: string[]; rain: number[] };
  timezone?: string;
}) {
  if (
    data.timezone !== "Australia/Brisbane" ||
    data.hourly_units?.rain !== "mm" ||
    !Array.isArray(data.hourly?.time) ||
    !Array.isArray(data.hourly?.rain)
  )
    throw Error("Invalid rain data");
  const hours: RainHours = {};
  for (const [i, key] of data.hourly.time.entries()) {
    const v = data.hourly.rain[i];
    if (Number.isFinite(v) && v >= 0) hours[key] = v;
  }
  return hours;
}
export function rainfall(hours: RainHours, time: string) {
  const epoch = Date.parse(time + "Z");
  let mm = 0;
  for (let i = 1; i <= 72; i++) {
    const key = new Date(epoch - i * 3600000).toISOString().slice(0, 16);
    if (!Number.isFinite(hours[key])) return null;
    mm += hours[key];
  }
  return +mm.toFixed(1);
}
