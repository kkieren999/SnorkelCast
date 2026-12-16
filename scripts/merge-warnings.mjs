import fs from "node:fs";
import { pathToFileURL } from "node:url";
export function latest(previous, fresh) {
  const result = {};
  for (const key of ["marine", "nswMarine"]) {
    const a = previous[key],
      b = fresh[key];
    if (!a && !b) continue;
    result[key] =
      !a ||
      (b &&
        (b.at > a.at ||
          (b.at === a.at && b.items.some((item) => item.wind?.length))))
        ? b
        : a;
  }
  return result;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const feeds = process.argv
    .slice(2)
    .map((p) => JSON.parse(fs.readFileSync(p, "utf8")));
  console.log(JSON.stringify(latest(...feeds)));
}
