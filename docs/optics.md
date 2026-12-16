# Kirra Reef · visibility evidence

## Independent field check

Ecological Service Professionals surveyed multiple reefs including Kirra for the [2023 Tweed Sand Bypassing Reef Biota Monitoring report](https://web.archive.org/web/20240321071522id_/https://tweedsandbypass.nsw.gov.au/__data/assets/pdf_file/2023/sep/2023_Biota_monitoring.pdf). Section 2.2.2 (printed pp. 5–6) describes survey-wide conditions. The table compares the 2022 and 2023 surveys with the Kirra reconstruction at 10 am Brisbane time, a consistent daytime reference with no claim of exact dive timing.

| Survey | Field assessment | Clarity potential / 100 |
| --- | --- | --- |
| 1–2 June 2022 | Moderate | 73, then 86 |
| 2–3 May 2023 | Poor, approximately 3–5 m | 40, then 63 |
| 8 June 2023 | Good clarity, excellent visibility | 71 |

The ordering agrees across the two 2023 visits, but the model already reached 63 on the second poor day. June 2022 also scored above the excellent-visibility visit, despite only moderate reported clarity. These are three survey windows, with different sampling purposes and spatial coverage. The 0.3 m dive observation on p. 8 belongs to Palm Beach Bait Reef. Figure 3.24 includes Kirra turbidity profiles in FNU. Neither provides a series of horizontal sight distances at Kirra. This check cannot establish a metre conversion or an accuracy rate.

### Earlier observations

* [16 May 2017](https://web.archive.org/web/20240329203006id_/https://tweedsandbypass.nsw.gov.au/__data/assets/pdf_file/0006/1199859/Kirra-Reef-2017.pdf), PDF p. 58. Kirra Secchi depth was 6.2 m. A disk lowered vertically tests contrast against the surrounding water. Horizontal target contrast and vertical illumination involve different paths and scattering effects.
* [29 May 2018](https://web.archive.org/web/20240329202958id_/https://tweedsandbypass.nsw.gov.au/__data/assets/pdf_file/0005/1199858/KIrra-Reef-Monitoring-Final-2018.pdf), Table 3.11 and accompanying text. The investigators reported reduced visibility at Kirra due to resuspended sediment and detritus, even though Secchi depths reached the bottom (6+ m at Kirra). Bottom-limited observations are lower bounds. A nearby clearer site would have given misleading reassurance.
* [24 May 2019](https://web.archive.org/web/20240329202948id_/https://tweedsandbypass.nsw.gov.au/__data/assets/pdf_file/0012/1199856/Kirra-Reef-Monitoring-Report-2019-Final.pdf), PDF pp. 16 and 61. Survey visibility exceeded 10 m. [July 2020](https://web.archive.org/web/20240329202940id_/https://tweedsandbypass.nsw.gov.au/__data/assets/pdf_file/sep15/environment/2020_Biota_monitoring.pdf) reported approximately 10–15 m, [May 2021](https://web.archive.org/web/20240329202928id_/https://tweedsandbypass.nsw.gov.au/__data/assets/pdf_file/dec21/environment/2021_Biota_monitoring.pdf) 6–8 m and [June 2022](https://web.archive.org/web/20240329202909id_/https://tweedsandbypass.nsw.gov.au/__data/assets/pdf_file/2023/august/2022_Biota_monitoring.pdf) moderate clarity. The archive returned missing wave fields for the 2017–21 dates. We leave these scores missing. The June 2022 window could be reconstructed separately. Run `node scripts/field.mjs` to check availability and reproduce all visits (the exact three July 2020 survey days within 6–10 July are unspecified).

## Sand delivery by outlet

[Monthly pumping volumes](pumping.csv) in cubic metres, transcribed from the [operator's February 2024 archive](https://web.archive.org/web/20240315093545id_/https://tweedsandbypass.nsw.gov.au/__data/assets/pdf_file/2024/feb/Sand_pumping_details95-24.pdf). Empty cells preserve dashes. Months after January 2024 had no published totals in this table and are excluded. Tests reconcile all 275 rows from March 2001 and each column total against the source. Pumping excludes dredging.

Kirra accounts for 264,112 m³ in 11 months, most recently December 2003 in this record. The entire system recorded 11,595,424 m³. For all 13 months overlapping our 2023–26 study the reported volumes went to Snapper Rocks East. The [December 2023 monitoring summary](https://web.archive.org/web/20240315id_/https://tweedsandbypass.nsw.gov.au/__data/assets/pdf_file/2024/feb/Env_MS_2023_12.pdf) confirms 14,328 m³ over nine pumping days. Monthly volume does not identify individual hours of plume exposure. A constant Kirra column cannot identify a local pumping effect. Water and sand can travel from other outlets, but the archive cannot establish arrival at the reef. Current activity stays unknown and receives no score adjustment.

## Storm recovery

The dashboard checks for disagreement between 24 and 48 hour exponential decay times using all 168 preceding wave stress values. The slower curve gives more weight to earlier energetic seas. Show a caution if the standard wave-history grade reaches 60 while the slower grade is below 60. This is a sensitivity check at the existing Good boundary. A warning lowers overall confidence and the wave history panel displays both clarity scenarios. The slower model can lag during deterioration as well as recovery. It flagged 59 of 1,437 reconstructed mornings at 10 am from January 2023 to 15 December 2026. Local sediment transport also depends on grain size, currents and tide.

On 40 dates in the [2026 Sentinel-2 comparison](clarity.md), changing the score to use the slower curve moved the green contrast rank correlation from −0.087 to −0.104 and the red contrast from −0.221 to −0.213. The directions differ and both relationships remain weak. Keep the standard score. This revisits a previously examined sample and carries no claim of fresh validation.

## Marine optics

The single-band model uses downwelling irradiance at 490 nm. For a uniform water column, the percentage remaining below the surface at depth z is 100 × exp(−Kd490 × z). Kd has units of inverse metres. The calculation tracks light travelling down, with no bottom reflection or explicit depth variation in Kd. Seeing a target horizontally also depends on beam attenuation, scattering into the observer's line of sight, target contrast and illumination. Converting this percentage into sight distance would misrepresent what the instrument measures.

[NOAA CoastWatch](https://coastwatch.noaa.gov/erddap/griddap/noaacwNPPVIIRSSQkd490Daily.html) supplies satellite-derived S-NPP VIIRS science-quality daily Kd490. Credit NOAA NESDIS Ocean Color Science Team and NOAA CoastWatch, accessed 16 December 2026. The pixel centre (28.14375° S, 153.54375° E) is about 2.2 km north of the reef. A roughly 4 km pixel can mix several water masses and bottom signals. These are independent optical retrievals, subject to cloud and coastal biases. See the [NOAA metadata](https://coastwatch.noaa.gov/erddap/griddap/noaacwNPPVIIRSSQkd490Daily.das) for the retrieval background. The [sample](kd490.json) stores date and Kd490 multiplied by 100,000, omitting missing retrievals.

### Optical validation

Starting 1 January each year, we requested every tenth record along the provider time axis through 31 October 2026 (gaps in the archive can shift dates, [retrieval log](https://github.com/kkieren999/SnorkelCast/actions/runs/49711237959)). We matched the 61 valid retrievals to reconstructed 10 am AEST scores on the same calendar day. Noon UTC is the product label, not a precise overpass time. Cloud screening may favour particular conditions. Forecast vintages and real-time buoy adjustments are absent. We treated the daily composites as retrospective targets and never as information known at 10 am.

| Comparison at 3 m | 2023–25 | 2026 |
| --- | ---: | ---: |
| Matched days | 47 | 14 |
| Spearman correlation of clarity and light remaining | −0.206 | −0.441 |

A regression fitted to 2023–25 gave 83.19 − 0.147 × clarity score in percentage points. On 14 withheld dates its mean absolute error was 7.05 points versus 8.01 for a fixed training mean of 72.79%. The negative slope contradicts the intended interpretation that higher scores indicate clearer water. A small error reduction in a sparse, cloud-selected sample does not justify reversing the forecast. The app instead shows the historical middle 80% of offshore transmission across all 61 dates. At the illustrative 3 m depth that is 61–85%, using sorted indices floor(0.1 n) and floor(0.9 n). These are descriptive percentiles, independent of the selected hour. They cannot establish safe conditions.

### Field overlap

Separate [same-day NOAA lookups](https://github.com/kkieren999/SnorkelCast/actions/runs/49711830737) yielded six values. The dates below are outside the systematic sampling analysis unless independently selected. Blank sight-distance observations were never imputed.

| Date | Kd490 (m⁻¹) | Light at 3 m | Field context |
| --- | ---: | ---: | --- |
| 16 May 2017 | 0.1170 | 70% | Kirra Secchi 6.2 m |
| 29 May 2018 | 0.0536 | 85% | Kirra Secchi ≥6 m, suspended material |
| 17 May 2021 | 0.0616 | 83% | Survey 6–8 m |
| 19 May 2021 | 0.0494 | 86% | Same survey |
| 2 Jun 2022 | 0.2888 | 42% | Moderate, reconstructed grade 86 |
| 8 Jun 2023 | 0.0854 | 77% | Excellent, reconstructed grade 71 |

No usable satellite retrieval was returned for 24 May 2019, 18 May 2021, 1 June 2022 or 2–3 May 2023. The 2022–23 ordering illustrates why the separate field and satellite checks matter. Independent, repeated horizontal visibility measurements at Kirra across seasons and storm recoveries would allow a stronger evaluation.

### Same-day sensor comparison

For a separate check, [request NOAA data](https://github.com/kkieren999/SnorkelCast/actions/runs/49712002700) for every third development scene starting with the first, and every 2026 scene through 6 November. Of 77 requests, 26 lacked usable values and one returned 14 August instead of 13 August 2026. We excluded all 27. [Fifty dates](coincident.json) had both a valid daily retrieval and a matched Sentinel-2 scene. This sample can overlap the systematic series.

Spearman correlations with 3 m light transmission were +0.078 and +0.100 for the original clarity grade on the earlier 26 and later 24 dates respectively. The red contrast changed from −0.179 to +0.197 and green from −0.160 to +0.268. Cloud selection, different acquisition times, shoreline effects and the small sample limit interpretation. Neither the sign nor magnitude of the relationship is stable across the samples.

## Reproduce the study

Use Node 24 after npm ci. Run from the repository root. Use the same input cache as the [earlier study](clarity.md). Downloads are optional when using existing data. Scripts write to the scratch directory, leaving committed samples intact. The hindcast uses Open-Meteo grids without the live Bilinga buoy adjustment. NOAA services can time out and archival inputs may change.

```sh
mkdir -p /tmp/kirra-audit
node scripts/clarity.mjs /tmp/kirra-audit
node scripts/optics.mjs /tmp/kirra-audit
node scripts/field.mjs
node scripts/noaa.mjs /tmp/kirra-audit
node scripts/noaa.mjs /tmp/kirra-audit --scenes
npm test
npm run build
```

Compare the two NOAA outputs with the copies in docs. The dashboard uses the committed regular sample only. It makes no live optical requests. Tests cover physical bounds, depth response, missing history, recovery disagreement, the optical sample and reconciliation of sand volumes.
