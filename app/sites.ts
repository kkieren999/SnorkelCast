export const sites = [
  {
    name: "Kirra Reef",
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
];
export type Site = (typeof sites)[number];
export const zone = "Australia/Brisbane";
export const unsupported =
  "Cook Island, Tallebudgera Creek, Currumbin Creek, Wave Break Island, Gold Coast Seaway, South Stradbroke Island, Moreton Island and North Stradbroke Island";
