// Wind RSS headlines name a state. Only use the matching issue of the
// Bureau's product, and require every warning paragraph to be understood.
export function windAreas(html, item, nsw) {
  const product = html.match(/<div class="product">([\s\S]*?)<\/div>/i)?.[1];
  const state = nsw ? "New South Wales" : "Queensland";
  if (!product?.includes("Marine Wind Warning Summary for " + state))
    throw Error("Unexpected wind product");
  const clean = (v) =>
    v
      .replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&#39;|&apos;|’/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  const issued = clean(product).match(
    /Issued at (\d+):(\d\d) (am|pm) (A?E[SD]T) on \w+ (\d+) (\w+) (\d{4})/i,
  );
  if (!issued) throw Error("No wind issue date");
  const [, hour, min, am, zone, day, month, year] = issued;
  const hh = (+hour % 12) + (am.toLowerCase() === "pm" ? 12 : 0);
  const at = Date.parse(
    day +
      " " +
      month +
      " " +
      year +
      " " +
      hh +
      ":" +
      min +
      " " +
      (zone.includes("D") ? "+1100" : "+1000"),
  );
  const stamp = item.title.match(/^(\d+)\/(\d+):(\d\d) (A?E[SD]T) /);
  if (
    !stamp ||
    +stamp[1] !== +day ||
    +stamp[2] !== hh ||
    stamp[3] !== min ||
    stamp[4] !== zone ||
    !(item.issued >= at && item.issued < at + 60000)
  )
    throw Error("Wind issue mismatch");
  const rows = [];
  const body = product
    .split(/<\/h2>/i)[1]
    ?.split(/<p class="(?:dt|notice)">/i)[0];
  if (!body) throw Error("No wind body");
  const rest = body
    .replace(
      /<p class="date">[\s\S]*?<\/p>|<h3 class="warning">Wind Warnings for [^<]+<\/h3>/gi,
      "",
    )
    .replace(
      /<p>\s*<b>([^<]+)<\/b>\s*for the following areas?:\s*<br\s*\/?>\s*([^<]+)<\/p>/gi,
      (_, label, names) => {
        label = clean(label);
        if (
          !/^(?:Cancellation of )?(Strong Wind|Gale|Storm Force Wind|Hurricane Force Wind) Warning$/i.test(
            label,
          )
        )
          throw Error("Unknown wind heading");
        rows.push({ label, areas: clean(names) });
        return "";
      },
    );
  if (rest.trim() || !rows.length) throw Error("Incomplete wind summary");
  return rows;
}
