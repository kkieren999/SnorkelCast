# SnorkelCast

[Forecast lab · experimental V2, original benchmark and field validation](docs/experience.md)


[Kirra visibility study](docs/optics.md) · Professional field surveys, a NOAA blue light model, comparison of 24 and 48 hour recovery, and [275 months of sand delivery records](docs/pumping.csv).

[Kirra water clarity audit and reproducible results](docs/clarity.md) · 164 matched satellite dates. New catchment and paired imagery signals affect confidence. The time split did not justify changing the numerical weights. The screenshots below show the earlier dashboard.

[Open the regional forecast](https://kkieren999.github.io/SnorkelCast/)

[Desktop capture](docs/desktop.png) · [Tablet capture](docs/tablet.png) · [Mobile capture](docs/mobile.png)


An experimental, free, non-commercial planner for 15 locations from Noosa to Kingscliff. Select an hour for its conditions, use the calendar for future dates or compare the reefs by their daylight peaks. All times use Australia/Brisbane. The underwater artwork is generated illustration, never a live camera.

**A score cannot establish safety.** Check [BOM warnings](https://www.bom.gov.au/qld/warnings/), [City beach safety](https://www.goldcoast.qld.gov.au/Things-to-do/Gold-Coast-beaches/Beach-safety), Beachsafe and local patrols. Queensland and NSW marine bulletins are screened automatically. Site-specific warning coverage and closure status remain uncertain. Obey closures, check currents, breaking waves, boat traffic, entry and exit in person and snorkel with a buddy.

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

[Weather](https://open-meteo.com/en/docs) and [Marine](https://open-meteo.com/en/docs/marine-weather-api) from Open-Meteo. See app/provider.ts for exact field names, expected units, query parameters and guards. Six batched HTTPS requests across three groups cover seven past days and seven forecast days including today. The live checks returned 336 timestamps per series, plus sunrise and sunset. Match by local timestamp, never by positional offsets between feeds. Queensland has no DST. The current timestamp format cannot disambiguate repeated local hours elsewhere.

* Weather supplies 10 m wind and gusts in km/h, wind origin in degrees, hourly rain in mm, temperature in °C, cloud percentage, UV and solar times. Best-match models vary by location and field. See provider documentation for model grids. At Kirra and Palm Beach the returned weather grid centres were approximately −28.225,153.499 and −28.155,153.428 respectively.
* Marine supplies total waves and swell in metres, seconds and degrees from, wind wave height, surface temperature, offshore current speed in km/h and direction towards, and sea level in metres relative to mean. Kirra, Palm Beach and Snapper Rocks returned −28.042,153.625 offshore. The Météo-France global products have about 8 km spacing, waves every three hours, SMOC hourly and SST six-hourly, with ten-day coverage. Best match can mix models and interpolate. Sea level includes non-tidal effects. Daily extrema use hourly samples and are unsuitable for navigation.
* Refresh every 30 minutes, on Brisbane date change, or on demand. A 16-second timeout and HTTP errors including 429 leave the last successful pair in place. Cached retrieval age is displayed. At one hour mark stale and suppress upcoming recommendations. At 24 hours discard. Retrieval time is device time, not model issue time. No guarantees on model freshness. Missing units or values never receive a favourable default. No synthetic data is bundled.
* [Free API terms](https://open-meteo.com/en/terms) require non-commercial usage below 600 calls/min, 5,000/hour and 10,000/day. Weighted usage can exceed HTTP request count. Data adapted from [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), ECMWF, DWD, NOAA and generated using E.U. Copernicus Marine Service Information [waves](https://doi.org/10.48670/moi-00017) and [ocean](https://doi.org/10.48670/moi-00016).

## Kirra observations and live bulletins

The [coastal-data branch](https://github.com/kkieren999/SnorkelCast/tree/coastal-data) holds a public cache separate from Pages. A dedicated workflow requests the [Queensland](https://reg.bom.gov.au/fwo/IDZ00070.warnings_marine_qld.xml) and [NSW](https://reg.bom.gov.au/fwo/IDZ00068.warnings_marine_nsw.xml) Bureau marine feeds and publishes warnings.json. On the public repository one Linux job checks both feeds every five minutes for 36 checks (about three hours), including idle time between polls. GitHub cron requests a batch at minutes 7, 27 and 47. A shared concurrency group limits this to one active batch and at most one pending replacement. Late or missed starts can still leave gaps. Manual dispatch runs a single independent check. Private repositories run only a single check per trigger to avoid sustained runner use. Visible tabs request a minute-specific copy every 60 seconds, on tab return and on manual refresh. The independent coastal workflow also checks warnings on its 15-minute schedule, alongside wave data approximately half-hourly, tide tables daily and Sentinel imagery every 12 hours. The dashboard retains the latest Bureau issue time per state. The Bureau, GitHub schedules and caches can all delay updates. An issue older than 20 minutes is marked overdue. Warnings are displayed separately and never change scores, rankings or predicted windows. The workflow uses its repository token for a single generated file. The deployment assumes a public repository, the existing data branch, Actions enabled, and non-commercial use. No paid keys. Scheduled jobs in inactive public repositories may be disabled by GitHub after 60 days.

For maintenance, run `node scripts/update.mjs /tmp/coast.json` with Node 24. A cold start reads the most recent scenes and can take several minutes. Each source has a separate success timestamp. Source errors leave previous records intact and fail the workflow visibly. Inspect [runs](https://github.com/kkieren999/SnorkelCast/actions/workflows/coastal.yml), then use Run workflow on main to retry. The marine feed is copyright Commonwealth of Australia, Bureau of Meteorology. Preserve titles, attribution and direct links under [RSS terms](https://reg.bom.gov.au/rss/). The dashboard checks each site before showing notices. [Sunshine Coast Waters](https://reg.bom.gov.au/qld/forecasts/sunshine-coast-waters.shtml), [Gold Coast Waters](https://reg.bom.gov.au/qld/forecasts/gold-coast-waters.shtml) and [Byron Coast](https://reg.bom.gov.au/nsw/forecasts/byroncoast.shtml) serve the three regions respectively. Wind summaries require a matching product issue time and a complete set of recognised warning rows. Named councils distinguish Noosa from Sunshine Coast. A partial district warning covers the entire matching district as a precaution. Unresolved areas are flagged for review and shown with a caution. Explicit cancellation notices are separate from active items. Run `node scripts/warnings.mjs /tmp/warnings.json` or dispatch Local warning check on main for a fresh check. Scores alone do not account for hazards. This app cannot deliver emergency alerts.

**Buoy correction.** [Queensland Coastal Data System](https://www.data.qld.gov.au/dataset/coastal-data-system-near-real-time-wave-data) significant wave heights are preliminary. The browser also requests the seven-day file directly. Use Bilinga station 4224 for Kirra and Palm Beach 4221 for Palm Beach. Verify coordinates, AEST against Unix time and exact hourly joins. Preserve offshore values in the absence of observations. Replace matched total heights in disturbance history and use the median observed minus offshore error of the latest three consecutive hours for short-term predictions. Cap the residual at ±0.6 m, multiply by exp(−hours since anchor / 6), and stop after 12 hours. Latest anchor must be no older than three hours. Offshore swell, direction and period remain modelled. The existing exposure assumptions are unchanged and may overstate shelter when applied to nearshore measurements. A station is a proxy and cannot resolve reef breaking.

**Wave input audit.** Reproduce with `node scripts/bilinga.mjs` using [verified 2025 Bilinga observations](https://www.data.qld.gov.au/dataset/coastal-data-system-waves-bilinga) and Open-Meteo archived marine heights at the Kirra query coordinate. For each target hour only use residuals from the nominated lead and the two hours preceding it. Exclude missing pairs. Mean absolute errors in metres follow.

| Hours after anchor | Pairs | Offshore | Corrected |
|---|---:|---:|---:|
| 1 | 8,075 | 0.370 | 0.108 |
| 2 | 8,073 | 0.370 | 0.146 |
| 3 | 8,070 | 0.370 | 0.180 |
| 6 | 8,064 | 0.370 | 0.254 |
| 12 | 8,057 | 0.371 | 0.328 |

The archive is a historical reconstruction. It does not reproduce forecast vintages, telemetry latency or revisions. This checks short-term residual persistence at Bilinga. It does not validate Kirra visibility, individual suitability scores or future operational errors.

**Tide references.** [Noosa Head](https://www.data.qld.gov.au/dataset/noosa-head-tide-gauge-predicted-interval-data) serves Little Cove and [Mooloolaba](https://www.data.qld.gov.au/dataset/mooloolaba-tide-gauge-predicted-interval-data) covers the other Sunshine Coast sites. [Gold Coast Seaway](https://www.data.qld.gov.au/dataset/gold-coast-seaway-tide-gauge-predicted-interval-data) provides regional context for Gold Coast and northern NSW sites. The snapshot retains 15 days of ten-minute MSQ predictions above lowest astronomical tide in AEST. Turning points use the first sample for ties. The chart shows the net change over the hour starting at the selected time. Station distances are approximate. Local timing, height and current can differ. Never infer slack water from a turning point.

The [Tweed entrance gauge](https://apps.des.qld.gov.au/data-sets/storm-tides/stdtide-7dayopdata.csv) supplies observed levels for northern NSW and Snapper Rocks with a four-hour freshness limit. Keep its datum separate from MSQ predictions and offshore sea level. Offshore buoy wave measurements expire after three hours. Data adapted from State of Queensland (MSQ and Coastal Data System), CC BY 4.0.

**Water colour.** Contains modified Copernicus Sentinel data via [Element 84 Earth Search](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a) and the [Sentinel-2 COG archive](https://registry.opendata.aws/sentinel-2-l2a-cogs/). For tile 56JNP use a fixed square 400 m wide centred at 28.151° S, 153.5403° E offshore of Kirra. Require offset-corrected imagery, water classification 6 at 20 m, positive red, green and NIR at 10 m, red and green below 0.10 reflectance and NIR below 0.03. Reject scenes with less than 80% valid pixels. Calculate median (B04 − B03)/(B04 + B03), a relative turbidity proxy. Compare the latest observation to the upper quartile of 5–9 earlier scenes within 120 days. Elevated signals reduce confidence for 48 hours. Older images are labelled. The uncalibrated index does not alter points or imply clear water when low. The screen can miss bright plumes and be biased by waves, bottom reflectance, glare and atmospheric correction.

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

Peak and mean use scored full daylight hours. Trend compares the first and last three such hours with a four-point dead band. Initial windows maximise two consecutive full daylight hours, earliest tie first. A prior selection for the same site and AEST date stays while valid until a challenger leads by at least 3 points. Both averages use the latest forecast. Compare and upcoming forecasts respect that selection while it is still ahead of the current hour. Near-peak ranges include each scored daylight hour within 3 points of the highest hourly score, splitting at gaps. Close calls flag two or more pairs less than 3 points below the best two-hour mean. These timing labels do not measure safety or statistical confidence.

The dashboard stores the last 12 distinct daylight revisions per site and forecast date in this browser’s IndexedDB, with a tab-only fallback. It records fresh forecasts while open, skips unchanged samples and removes past dates on load or date change. It stores point contributions and selected physical inputs including wave, wind and rain data. It compares the same hours across revisions. Changes to raw feeds before the dashboard was opened are unavailable. Other devices can have different selections within the three-point tolerance.

The hero and chart use the same full-day maximum, labelling a window in progress or already past. Cached forecasts under 24 hours old retain their window with a stale label after an hour. Upcoming picks use complete days. Confidence is at most moderate for complete, fresh days 0–2, and low for later days, missing buoy anchors or an elevated recent satellite signal. Ranking stops for incomplete or stale weeks. Experimental scores use the six bands shown in How it works.

## Sites and evidence

Use app/sites.ts to add a distinct verified site with a tourism listing slug, Beachsafe path, coordinates, contextual notes, facing in degrees, maximum shelter fraction and wave recovery in hours. These are regional lookup pins, never entry or navigation marks. Confirm grid selection, orientation, history, restrictions, local hydrology, comparative validity and provider limits. Invalidate the cache prefix when changing site ordering or parameters. The three Tweed locations use NSW warnings. All forecasts use Brisbane time to keep a consistent comparison axis. The selected NSW hour also displays Sydney local time including daylight saving.

* [Kirra Reef](https://experiencegoldcoast.com/places-to-go/southern-gold-coast/things-to-do/kirra-reef-dive-site-au0062422) and [Beachsafe](https://beachsafe.org.au/beach/qld/gold-coast/coolangatta/kirra) describe rocky kelp habitat and a protected, north-facing beach. Headlands and groynes motivate greater southerly shelter. Shifting sand and [Tweed bypassing](https://www.tweedsandbypass.nsw.gov.au/) complicate local clarity. No verified uniform reef depth.
* [Palm Beach Reef](https://experiencegoldcoast.com/places-to-go/central-gold-coast/things-to-do/palm-beach-reef-dive-site-au0062423) and [Beachsafe](https://beachsafe.org.au/beach/qld/gold-coast/palm-beach/palm-beach) inform the more open reef setting. Rocky sections span 5–24 m. Local creek plumes and tidal advection are unresolved. Confirm boat access and suitability with a local operator.
* Mudjimba and Cook Island use low assumed shelter because the accessible side depends on conditions and the operator. Little Cove faces north-west into Laguna Bay. Kings Beach faces south-east. Point Arkwright, Point Cartwright and Snapper Rocks use low shelter and longer disturbance memory for rocky margins. These seven additions are experimental. Their exposure parameters are judgement calls without local calibration. Depth and local currents remain unverified. Area pins were checked against [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer). The live model returned the same offshore point for Mudjimba, Kings Beach and Point Cartwright. Small differences in scores should not decide entry.
* La Balsa Park, Wave Break Island, Gold Coast Seaway, Tallebudgera Creek, Jack Evans Boat Harbour and Cudgen Creek show tides, offshore marine forecasts, buoy observations when fresh and a separate wind and rain index. The index weights sustained wind (45%, 4–35 km/h), gusts (20%, 10–50 km/h) and prior 72-hour rain (35%, 0–35 mm with exponential decay over 36 hours). Each component falls linearly from 100 to zero between its thresholds. The experimental index highlights the best average over two consecutive daylight hours with a weather-only label. It cannot resolve channel currents, boat traffic, water quality or actual runoff. These sites remain outside the open-ocean suitability ranking and have no entry recommendation.
* Search accepts aliases, regions, access and habitat. Stars and the last selection use local browser storage. Near me calculates approximate straight-line distances in memory with permission. The optional Leaflet map requests tiles from [OpenStreetMap](https://www.openstreetmap.org/copyright) when opened. Location coordinates from the device stay out of tile URLs. Region cards use generated illustrations. Access labels reflect the submitted guide and require local confirmation.

## Validation and open questions

Run `node scripts/wave-audit.mjs` to compare hourly February 2026 Open-Meteo marine history with [Queensland Coastal Data System Palm Beach verified observations](https://www.data.qld.gov.au/dataset/coastal-data-system-waves-palm-beach) (State of Queensland, CC BY 4.0). Match on the hour in AEST and discard missing/invalid heights. For 644 matches the offshore mean was 1.314 m versus 1.100 m buoy, mean absolute difference 0.231 m and Pearson correlation 0.858. Different sites and hindcast availability limit inference. This single-month check does not measure forecast skill at a fixed lead time or validate snorkelling quality. Unit scenarios test behaviour only.

[Historical weather](https://open-meteo.com/en/docs/historical-weather-api) is useful for longer retrospective studies. [BOM Water Data Online](https://www.bom.gov.au/waterdata/) and [WaterNSW](https://waterinsights.waternsw.com.au/) need station and lag validation before using discharge. Gold Coast Seaway predictions provide regional tidal context. No reliable automated site closure feed was verified. [AusSeabed](https://www.ausseabed.gov.au/) and Geoscience Australia surveys could constrain depth. [IMOS](https://imos.org.au/), Copernicus and [Sentinel](https://dataspace.copernicus.eu/) merit investigation for coastal observations after cloud, bottom reflectance and spatial quality checks. Prioritise local warning polygons and independent optical validation before adding sites or estimating visibility.
