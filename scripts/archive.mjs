import { sites } from "../app/sites.ts";
import { retrieveGroup, local } from "../app/provider.ts";
import { asUTC, hourMs, refine } from "../app/coast.ts";
import { forecast } from "../app/model.ts";
import { experience } from "../app/experience.ts";
import { freeze } from "../app/validation.ts";
export function capture(archive, site, data, coast, issued) {
  const rows = (archive[site.name] ??= {});
  for (const t of Object.keys(rows))
    if (issued - asUTC(t) > 15 * 24 * hourMs) delete rows[t];
  const d = refine(
    data,
    new Map(coast.buoys?.[site.station] ?? []),
    issued,
  ).data;
  let count = 0;
  for (const day of forecast(site, d, local(issued).slice(0, 10)).slice(0, 3)) {
    for (const h of day.hours) {
      const t = experience(
        site,
        h,
        d.rows[d.rows.indexOf(h.r) + 1],
        coast,
        issued,
      );
      if (!t) continue;
      const f = freeze(t, issued);
      if (f && (!rows[t.time] || rows[t.time].issue < f.issue)) {
        rows[t.time] = f;
        count++;
      }
    }
  }
  return count;
}
export async function archive(coast) {
  const output = structuredClone(coast.trials ?? {});
  let n = 0;
  for (const group of [
    sites.filter((s) => s.station),
    sites.filter((s) => !s.station && !s.tidal),
    sites.filter((s) => s.tidal),
  ]) {
    try {
      const results = await retrieveGroup(group);
      results.forEach((get, i) => {
        const count = capture(output, group[i], get(), coast, Date.now());
        if (count) n++;
        console.log("Forward pairs", group[i].name, count);
      });
    } catch (e) {
      console.warn(e.message);
    }
  }
  if (!n) throw Error("No forecast pairs");
  return output;
}
