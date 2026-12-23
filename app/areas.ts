import { sites } from "./sites.ts";
import type { Site } from "./sites.ts";
import type { Bulletin } from "./coast.ts";

const other = new Set([
  // Keep named bulletins for unlisted waterways local to those areas.
  "la balsa park",
  "wave break island",
  "gold coast seaway",
  "tallebudgera creek",
  "jack evans boat harbour",
  "cudgen creek",
  "south east gulf of carpentaria",
  "north east gulf of carpentaria",
  "torres strait",
  "peninsula coast",
  "cooktown coast",
  "cairns coast",
  "townsville coast",
  "mackay coast",
  "capricornia coast",
  "k'gari coast",
  "fraser island coast",
  "hervey bay waters",
  "moreton bay",
  "coffs coast",
  "macquarie coast",
  "hunter coast",
  "sydney coast",
  "illawarra coast",
  "batemans coast",
  "eden coast",
  "sydney closed waters",
  "sydney enclosed waters",
  "somerset",
  "ipswich",
  "brisbane",
  "redland",
  "logan",
  "scenic rim",
  "lockyer valley",
  "toowoomba",
  "gympie",
  "southern downs",
  "south burnett",
  "western downs",
  "wide bay and burnett",
  "darling downs and granite belt",
  "central highlands and coalfields",
  "central west",
  "capricornia",
  "north tropical coast and tablelands",
  "central coast and whitsundays",
  "peninsula",
  "gulf country",
  "northern goldfields and upper flinders",
  "north west",
  "maranoa and warrego",
  "channel country",
  "herbert and lower burdekin",
  "mid north coast",
  "hunter",
  "sydney metropolitan",
  "metropolitan",
  "illawarra",
  "south coast",
  "central tablelands",
  "southern tablelands",
  "snowy mountains",
  "riverina",
  "lower western",
  "upper western",
  "central west slopes and plains",
  "north west slopes and plains",
  "northern tablelands",
  "australian capital territory",
  "byron",
  "ballina",
  "lismore",
  "clarence valley",
  "richmond valley",
  "kyogle",
]);

export function council(site: Site) {
  if (site.region === 2) return "Tweed";
  if (site.region === 1) return "Gold Coast";
  return site.name === "Little Cove" ? "Noosa" : "Sunshine Coast";
}

function matchArea(name: string, site: Site, kind: string) {
  if (
    kind === "council" &&
    ["noosa", "sunshine coast", "gold coast", "tweed"].includes(name)
  )
    return name === council(site).toLowerCase();
  if (/^sunshine coast( waters)?$/.test(name)) return site.region === 0;
  if (/^gold coast( waters)?$/.test(name)) return site.region === 1;
  if (name === "noosa") return site.name === "Little Cove";
  if (/^(byron coast|northern rivers|tweed|tweed heads)$/.test(name))
    return site.region === 2;
  if (/^south ?east (coast|queensland)$/.test(name)) return site.region !== 2;
  if (sites.some((s) => s.name.toLowerCase() === name))
    return site.name.toLowerCase() === name;
  if (other.has(name)) return false;
  return undefined;
}
function areaList(text: string, site: Site, kind: string) {
  const matches = text
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\.$/, "")
    .split(
      /,\s*(?:and )?| and (?!(?:burnett|granite belt|coalfields|tablelands|whitsundays|upper flinders|warrego|lower burdekin|plains)\b)/,
    )
    .map((n) =>
      matchArea(
        n
          .trim()
          .replace(/^(?:the )?parts of (?:the )?/, "")
          .replace(/^(?:the )/, ""),
        site,
        kind,
      ),
    );
  return matches.includes(true)
    ? true
    : matches.includes(undefined)
      ? undefined
      : false;
}
function coverage(title: string, site: Site) {
  const t = title.replace(/\s+/g, " ").trim();
  const group = t
    .replace(/^.*\bfor /i, "for ")
    .match(
      /\bfor (?:people in )?(.+?) (Council Areas?|Local Government Areas?|Forecast Districts?|Districts?)\.?$/i,
    );
  if (group)
    return areaList(
      group[1],
      site,
      /district/i.test(group[2]) ? "district" : "council",
    );
  const named = t.match(/\bWarning (?:for |[-–] )(.+)$/i);
  return named ? areaList(named[1], site, "area") : undefined;
}
export function localFeed(
  feed: Bulletin | undefined,
  site: Site,
): Bulletin | undefined {
  if (!feed) return;
  const items: Bulletin["items"] = [];
  for (const item of feed.items) {
    if (item.wind?.length) {
      for (const row of item.wind) {
        const match = areaList(row.areas, site, "waters");
        if (match !== false)
          items.push({
            link: item.link,
            title: row.label + " for " + row.areas,
            unresolved: match == null,
          });
      }
    } else {
      const match = coverage(item.title, site);
      if (match !== false) items.push({ ...item, unresolved: match == null });
    }
  }
  return { at: feed.at, items };
}

// Group identical notices in Compare, keeping site-specific exceptions visible.
export function warningGroups(feeds: (Bulletin | undefined)[]) {
  const groups = new Map<string, { feed: Bulletin; spots: Site[] }>();
  feeds.forEach((feed, i) => {
    if (!feed?.items.length) return;
    const key = sites[i].region + JSON.stringify(feed);
    const group = groups.get(key) ?? { feed, spots: [] };
    group.spots.push(sites[i]);
    groups.set(key, group);
  });
  return [...groups.values()].map(({ feed, spots }) => {
    const first = spots[0];
    const area =
      spots.length === sites.filter((s) => s.region === first.region).length
        ? ["Sunshine Coast", "Gold Coast", "Tweed"][first.region]
        : spots.length ===
              sites.filter((s) => council(first) === council(s)).length &&
            spots.every((s) => council(s) === council(first))
          ? council(first) + " Council"
          : spots.map((s) => s.name).join(", ");
    return { area, feed };
  });
}
