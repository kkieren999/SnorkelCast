# SnorkelCast

[Open the Gold Coast forecast](https://kkieren999.github.io/SnorkelCast/)
 
[Desktop capture](docs/desktop.png) · [Tablet capture](docs/tablet.png) · [Mobile capture](docs/mobile.png)


An experimental, free, non-commercial planner for Kirra Reef and Palm Beach Reef. Select an hour for its conditions, use the calendar for future dates or compare the reefs by their daylight peaks. All times use Australia/Brisbane. The underwater artwork is generated illustration, never a live camera.

**A score cannot establish safety.** Check [BOM warnings](https://www.bom.gov.au/qld/warnings/), [City beach safety](https://www.goldcoast.qld.gov.au/Things-to-do/Gold-Coast-beaches/Beach-safety), Beachsafe and local patrols. Warning and closure status is unknown. Obey closures, check currents, breaking waves, boat traffic, entry and exit in person and snorkel with a buddy.

## Develop and publish

Use Node 24 and npm on Linux or macOS.

```sh
npm ci
npm run dev
npm test
npm run build
```

The Vite dev server uses the printed root URL. No credentials, service worker, database or proxy. React and TypeScript render a responsive SVG chart. Plain CSS controls themes, spacing and responsive layout. The SVG retains keyboard-focusable hour buttons and gaps in incomplete series.

GitHub Pages uses **Settings → Pages → Deploy from a branch → main → / (root)**. Build before committing, include generated index.html and site/ with the sources and preserve .nojekyll. The base path is /SnorkelCast/site/ and must match the repository name. Preview the build with `python3 -m http.server 4173 --bind 127.0.0.1 --directory ..` from a checkout named SnorkelCast and visit http://localhost:4173/SnorkelCast/. Use a parent directory containing only public files or bind to localhost with --bind 127.0.0.1.

The workflow in .github/workflows/check.yml runs tests and compares the rebuilt output with version control. Merge after checks pass. GitHub's Pages workflow publishes the root on main. Verify both workflows, load the public URL, check the weather and marine requests for both sites, select another date and hour, and test refresh. Never commit secrets, including in Vite variables. For a commercial launch review API rights first.

## Data contracts

[Weather](https://open-meteo.com/en/docs) and [Marine](https://open-meteo.com/en/docs/marine-weather-api) from Open-Meteo. See app/provider.ts for exact field names, expected units, query parameters and guards. Two HTTPS GETs per site request seven past days and seven forecast days including today. The live checks returned 336 timestamps per series, plus sunrise and sunset. Match by local timestamp, never by positional offsets between feeds. Queensland has no DST. The current timestamp format cannot disambiguate repeated local hours elsewhere.

* Weather supplies 10 m wind and gusts in km/h, wind origin in degrees, hourly rain in mm, temperature in °C, cloud percentage, UV and solar times. Best-match models vary by location and field. See provider documentation for model grids. The returned weather grid centres were approximately −28.225,153.499 and −28.155,153.428 respectively.
* Marine supplies total waves and swell in metres, seconds and degrees from, wind wave height, surface temperature, offshore current speed in km/h and direction towards, and sea level in metres relative to mean. Both queries returned −28.042,153.625 offshore. The Météo-France global products have about 8 km spacing, waves every three hours, SMOC hourly and SST six-hourly, with ten-day coverage. Best match can mix models and interpolate. Sea level includes non-tidal effects. Daily extrema use hourly samples and are unsuitable for navigation.
* Refresh every 30 minutes, on Brisbane date change, or on demand. A 16-second timeout and HTTP errors including 429 leave the last successful pair in place. Cached retrieval age is displayed. At one hour mark stale and suppress upcoming recommendations. At 24 hours discard. Retrieval time is device time, not model issue time. No guarantees on model freshness. Missing units or values never receive a favourable default. No synthetic data is bundled.
* [Free API terms](https://open-meteo.com/en/terms) require non-commercial usage below 600 calls/min, 5,000/hour and 10,000/day. Weighted usage can exceed HTTP request count. Data adapted from [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), ECMWF, DWD, NOAA and generated using E.U. Copernicus Marine Service Information [waves](https://doi.org/10.48670/moi-00017) and [ocean](https://doi.org/10.48670/moi-00016).

## Experimental method

app/model.ts is independent of React. [Linear wave theory](https://www.coastalwiki.org/wiki/Shallow-water_wave_theory) motivates considering period and energy. Wave energy scales with height squared and deep-water power also depends on period. This simplified proxy uses model periods, not spectral energy periods or near-bed shear stress. Depth, refraction, breaking, particle sizes and biological turbidity are unresolved. [The reference app](https://drewsalem.com/visibility/) inspired hourly interpretation and daylight planning. No dive logs or user inputs are required.

For each direction from θ, multiply height or wind speed by 1 − shelter × (1 − cos(θ − facing))/2. For the following stresses clip each to 0–1. Round each factor grade, 100 × (1 − stress), then round their weighted sum.

| Factor | Weight | Stress |
|---|---:|---|
| Present surface waves | 30% | (adjusted height − 0.25 m) / 1.65 m |
| Wave memory | 30% | Mean of prior 168 hourly clipped max(total H²T, swell H²T)/22 weighted by exp(−age/recovery) |
| Wind | 25% | (adjusted speed − 4 km/h) / 31 km/h |
| Rain | 15% | Sum of prior 168 rain samples × exp(−age/36 h), divided by 35 mm |

The total sea already contains swell. Using the larger proxy in memory avoids adding a second energy term to today's wave score. The selected weights, caps, exposure and recovery constants are judgement calls. Conditions persist, so some correlation remains. Previous hours for a future prediction include forecast hours. A gap in the required wind, wave or history inputs suppresses that score. Clarity normalises the history and rain components, surface normalises waves and wind. Comfort is a subjective water temperature label. No visibility in metres or calibrated probabilities.

Peak and mean use scored full daylight hours. Trend compares the first and last three such hours with a four-point dead band. Best windows maximise two consecutive full daylight hours, earliest tie first. The hero excludes hours already started today. The full-day chart includes earlier windows. Upcoming picks use complete days. Confidence is moderate for complete, fresh days 0–2 and low otherwise. Ranking stops for incomplete or stale weeks. Experimental scores use the six bands shown in How it works.

## Sites and evidence

Use app/sites.ts to add a distinct verified site with a tourism listing slug, Beachsafe path, coordinates, contextual notes, facing in degrees, maximum shelter fraction and wave recovery in hours. These are regional lookup pins, never entry or navigation marks. Confirm grid selection, orientation, history, restrictions, local hydrology, comparative validity and provider limits. Invalidate the cache prefix when changing site ordering or parameters. The implementation currently assumes Queensland sites.

* [Kirra Reef](https://experiencegoldcoast.com/places-to-go/southern-gold-coast/things-to-do/kirra-reef-dive-site-au0062422) and [Beachsafe](https://beachsafe.org.au/beach/qld/gold-coast/coolangatta/kirra) describe rocky kelp habitat and a protected, north-facing beach. Headlands and groynes motivate greater southerly shelter. Shifting sand and [Tweed bypassing](https://www.tweedsandbypass.nsw.gov.au/) complicate local clarity. No verified uniform reef depth.
* [Palm Beach Reef](https://experiencegoldcoast.com/places-to-go/central-gold-coast/things-to-do/palm-beach-reef-dive-site-au0062423) and [Beachsafe](https://beachsafe.org.au/beach/qld/gold-coast/palm-beach/palm-beach) inform the more open reef setting. Rocky sections span 5–24 m. Local creek plumes and tidal advection are unresolved. Confirm boat access and suitability with a local operator.
* Currumbin Creek, Tallebudgera Creek, Gold Coast Seaway and Wave Break Island need local tidal stream and discharge data. Cook Island and South Stradbroke, North Stradbroke and Moreton islands need specific sites, access checks and separate shelter profiles.

## Validation and open questions

Run `node scripts/wave-audit.mjs` to compare hourly February 2026 Open-Meteo marine history with [Queensland Coastal Data System Palm Beach verified observations](https://www.data.qld.gov.au/dataset/coastal-data-system-waves-palm-beach) (State of Queensland, CC BY 4.0). Match on the hour in AEST and discard missing/invalid heights. For 644 matches the offshore mean was 1.314 m versus 1.100 m buoy, mean absolute difference 0.231 m and Pearson correlation 0.858. Different sites and hindcast availability limit inference. This single-month check does not measure forecast skill at a fixed lead time or validate snorkelling quality. Unit scenarios test behaviour only.

[Historical weather](https://open-meteo.com/en/docs/historical-weather-api) is useful for longer retrospective studies. [BOM Water Data Online](https://www.bom.gov.au/waterdata/) and [WaterNSW](https://waterinsights.waternsw.com.au/) need station and lag validation before using discharge. MSQ local predictions could improve tide context once automated access and reuse rights are confirmed. No reliable site-specific warning or closure feed was verified. [AusSeabed](https://www.ausseabed.gov.au/) and Geoscience Australia surveys could constrain depth. [IMOS](https://imos.org.au/), Copernicus and [Sentinel](https://dataspace.copernicus.eu/) merit investigation for coastal observations after cloud, bottom reflectance and spatial quality checks. Prioritise an authoritative warning override and independent optical validation before adding sites or estimating visibility.
