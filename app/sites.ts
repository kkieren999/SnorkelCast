export const regions = ["Sunshine Coast", "Gold Coast", "Tweed & Northern NSW"];
export type Site = {
  name: string;
  station: string;
  buoy: string;
  lat: number;
  lon: number;
  facing: number;
  shelter: number;
  recovery: number;
  slug: string;
  beach: string;
  description: string;
  region: number;
  access: string;
  kind: string;
  aliases: string;
  tidal: boolean;
};
function place(
  region: number,
  name: string,
  aliases: string,
  access: string,
  kind: string,
  lat: number,
  lon: number,
  description: string,
  exposure: [number, number, number],
): Site {
  const [facing, shelter, recovery] = exposure;
  return {
    region,
    name,
    aliases,
    access,
    kind,
    lat,
    lon,
    description,
    facing,
    shelter,
    recovery,
    tidal: false,
    station: "",
    buoy: "",
    slug: "",
    beach: "",
  };
}
export const sites: Site[] = [
  {
    name: "Kirra Reef",
    region: 1,
    access: "Offshore swim or boat",
    kind: "Rocky reef",
    aliases: "Coolangatta",
    tidal: false,
    station: "4224",
    buoy: "Bilinga",
    lat: -28.163635,
    lon: 153.540308,
    facing: 30,
    shelter: 0.36,
    recovery: 24,
    slug: "southern-gold-coast/things-to-do/kirra-reef-dive-site-au0062422",
    beach: "coolangatta/kirra",
    description:
      "Rocky outcrops and kelp off a north-facing beach. Groynes and the headland may reduce southerly swell. Mobile sand, sand bypassing and the nearby Tweed River can affect clarity. Depth varies and is unverified.",
  },
  {
    name: "Palm Beach Reef",
    region: 1,
    access: "Boat",
    kind: "Offshore reef",
    aliases: "Palm Beach",
    tidal: false,
    station: "4221",
    buoy: "Palm Beach",
    lat: -28.107383,
    lon: 153.483,
    facing: 75,
    shelter: 0.12,
    recovery: 20,
    slug: "central-gold-coast/things-to-do/palm-beach-reef-dive-site-au0062423",
    beach: "palm-beach/palm-beach",
    description:
      "Open rocky reef and bommies at 5–24 m, exposed to easterly waves and wind. Only shallow sections may suit snorkelling. Currumbin and Tallebudgera creek plumes may reach the reef. Plan boat access with a local operator.",
  },

  place(
    0,
    "Mudjimba Island",
    "Old Woman Island",
    "Boat tour",
    "Island reef",
    -26.615,
    153.113,
    "Coral gardens and turtles around an offshore island. Exposure varies by side. Check the crossing, swell and current with your operator.",
    [85, 0.12, 20],
  ),
  place(
    0,
    "Point Arkwright",
    "Yaroomba",
    "Rocky shore",
    "Headland",
    -26.546,
    153.103,
    "Exposed rocky reef. Experienced swimmers only. Breaking swell and slippery exits are hazards even in light wind.",
    [90, 0.04, 30],
  ),
  place(
    0,
    "Kings Beach",
    "Caloundra",
    "Shore",
    "Rock pools",
    -26.8033,
    153.146,
    "Rocky margins near Caloundra. Watch for surge and breaking waves around the pools and stay clear of the shipping channel.",
    [145, 0.28, 24],
  ),
  place(
    0,
    "Little Cove",
    "Noosa Heads",
    "Beach",
    "Sheltered bay",
    -26.3826,
    153.0967,
    "Rocky edges in Laguna Bay. Noosa Headland can shelter the cove from southerly seas. Northerly swell and runoff can change conditions.",
    [330, 0.46, 24],
  ),
  place(
    0,
    "Point Cartwright",
    "Buddina lighthouse",
    "Rocky shore",
    "Headland",
    -26.6795,
    153.1398,
    "Exposed rock shelves by the Mooloolah entrance. Check surge, runoff and a clear exit. Stay away from the river bar. Experienced swimmers only.",
    [65, 0.08, 30],
  ),
  place(
    1,
    "Snapper Rocks",
    "Coolangatta Rainbow Bay",
    "Rocky shore",
    "Headland",
    -28.162,
    153.55,
    "Breaking surf, surfers and mobile sand near the Tweed entrance. Avoid the surf zone. Check surge and exit conditions.",
    [40, 0.12, 30],
  ),
  place(
    2,
    "Cook Island Aquatic Reserve",
    "Fingal Head turtles",
    "Boat tour",
    "Island reef",
    -28.1956,
    153.5766,
    "Turtle habitat in a protected reserve offshore from Fingal Head. Exposure varies by mooring. Check currents and access with an operator and follow reserve rules.",
    [90, 0.1, 20],
  ),
];
// Use the same non-empty batches for live forecasts and the forecast archive.
export const forecastGroups = [
  sites.filter((s) => s.station),
  sites.filter((s) => !s.station),
].filter((group) => group.length);
export const zone = "Australia/Brisbane";
export const unsupported =
  "Currumbin Creek, South Stradbroke Island, Moreton Island and North Stradbroke Island";
export const mapLink = (s: Site) =>
  "https://www.openstreetmap.org/?mlat=" +
  s.lat +
  "&mlon=" +
  s.lon +
  "#map=15/" +
  s.lat +
  "/" +
  s.lon;
export function matches(s: Site, q: string) {
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
  return q
    .trim()
    .split(/\s+/)
    .every((w) =>
      norm(
        [s.name, s.aliases, s.kind, s.access, regions[s.region]].join(" "),
      ).includes(norm(w)),
    );
}
