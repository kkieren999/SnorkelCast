# Kirra water clarity audit

## Finding

The 2026 holdout showed weak agreement between the environmental clarity score and two satellite colour contrasts. Adding catchment rain and discharge to the numeric score did not consistently help. SnorkelCast therefore retains the wave history and rainfall weights, labels Kirra clarity as low confidence and uses these independent inputs for caution and explanations. There is no validation against human visibility or a claim of higher predictive accuracy.

## Observations and quality checks

The sample window covers January 2023 through 15 December 2026 UTC. All model hours were aligned to AEST. The first pass through the original nearshore red/green screen yielded [92 samples](scenes.json). Older SCL assets often lacked a top-level pixel size. A revised reader checks the raster band resolution against the GeoTIFF grid. The original index is sensitive to scene brightness and is not used as ground truth.

The paired audit uses modified Copernicus Sentinel-2 L2A data through [Earth Search](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a). Two fixed 400 m squares in UTM zone 56S share northing 6885950 m. Eastings are 553050 m near Kirra and 558050 m offshore. The first square is about 1.4 km north of the site pin. In each square require at least 1,280 of 1,600 pixels with positive reflectance values in the four bands and scene classification 6 (water). Require a difference in median near-infrared brightness no greater than 150 scaled units to reduce mismatched glare. These checks can exclude real plumes. The reference can also contain sediment.

The archive contains [194 nearshore samples](pairs.json) including 177 with offshore coverage. Each record includes scene ID, acquisition time and arrays for the near and available offshore samples. The arrays contain median blue, green, red and near-infrared, median green minus blue, median red minus near-infrared and valid pixel count. Differences cancel a shared additive offset. Subtract the offshore result from the nearshore result for each colour difference. These are exploratory spectral contrasts in scaled reflectance units. A more positive signal may indicate a local colour change related to sediment, dissolved matter or algae. Glare, bottom reflectance, atmospheric correction and cloud selection can confound either measure. Neither measures visibility, suspended solids or turbidity directly.

[164 matched dates](matches.json) survived screening, deduplication and input checks. For each use the hour containing acquisition and only earlier environmental hours. Reconstruct 168 hours of modelled directional wave stress with the production function, Kirra's 24-hour decay, and local model rain with 36-hour decay. Use [Open-Meteo marine](https://open-meteo.com/en/docs/marine-weather-api) and [historical weather](https://open-meteo.com/en/docs/historical-weather-api). The reconstruction excludes live buoy corrections and does not reproduce weather prediction vintages. The image dates are sparse and weather dependent.

[Water Data Online](https://www.bom.gov.au/waterdata/) supplied the Tweed at Uki daily mean, station 201900, series 131970010, in cubic metres per second. WaterNSW via Bureau of Meteorology, [CC BY 3.0 AU](https://creativecommons.org/licenses/by/3.0/au/). Retain finite non-negative values with quality 10 or 140. The series includes provisional observations. Use two calendar days of lag to avoid same-day leakage. Revisions and variable release delays prevent an exact operational replay. Uki measures only part of the catchment. The audit also screened [GloFAS via Open-Meteo](https://open-meteo.com/en/docs/flood-api) near the lower Tweed at −28.22, 153.50, a modelled grid point. Its inverted discharge alone had mixed holdout correlations (−0.040, +0.123) so it is excluded from production.

## Time split and results

Use 124 matched dates through 2025 for development and 40 in 2026 for the holdout. Values below are Spearman rank correlations with average ranks for ties. Negative is the expected direction for a higher clarity score against higher nearshore colour contrast. Values close to zero are weak. These small differences do not establish a winner.

| Clarity calculation | Development green–blue | Development red–NIR | Holdout green–blue | Holdout red–NIR |
|---|---:|---:|---:|---:|
| Existing | −0.071 | −0.234 | −0.087 | −0.221 |
| Extra 72-hour rain | −0.075 | −0.206 | −0.060 | −0.219 |
| Uki flow | −0.057 | −0.226 | −0.104 | −0.211 |
| Combined | −0.056 | −0.222 | −0.064 | −0.212 |

The existing clarity grade rounds (2 × wave-history grade + rain grade) / 3. Alternative calculations cap the rain grade and retain fractional results. The rain variant caps it at max(0, 100 − 2 × greater of the two 72-hour rain totals). The flow variant uses 100 / (1 + flow / 10). The combined variant uses 100 / (1 + max(flow / 10, inland rain / 20)). These are exploratory comparisons, not probability calibration. Only four holdout dates met the inland rain or flow caution threshold. Avoid extrapolation to flood events.

## Operational changes

The scheduled cache checks Tweed daily discharge and paired imagery every six hours and forecast rain near Uki every two hours. An image must be available at the selected time and within 48 hours. The green–blue and red–NIR caution boundaries are the development upper quartiles, 21.25 and 3 scaled units. Kirra also flags at least 20 mm rain over 72 prior hourly records at either point or 10 m³/s daily at Uki. These are judgement-based uncertainty flags, not independently validated event thresholds. The nearest eligible gauge day must be two or three calendar days before the selected date. No future gauge reading is inferred. Unavailable data does not earn points. Forecast hours can contribute to rain totals. Earlier hours viewed retrospectively can use information available after that hour.

The [Tweed Sand Bypassing delivery page](https://www.tweedsandbypass.nsw.gov.au/operations/sand-delivery.html) and [monthly monitoring reports](https://www.tweedsandbypass.nsw.gov.au/environmental-monitoring/monthly-monitoring-summaries.html) returned the same general homepage at the audit date. NSW and Queensland data catalogue searches did not yield verified timed, outlet-specific releases. No pumping coefficient, event flag or assumed zero is used. The next useful evidence is an operator archive of dated Kirra-area deliveries by outlet, ideally with timing and volume. Seasonal totals cannot identify individual releases. Before changing score weights, obtain independent optical observations, account for wind and tidal transport and evaluate on a new time block.

## Reproduce

Run from the repository root on Node 24 after npm ci. Create an empty scratch directory and pass its path to the commands below. The first command is optional and downloads cloud-optimised image windows. The second defaults to the committed image sample when pairs.txt is absent. Provider archives can change.

```sh
mkdir -p /tmp/kirra-audit
node scripts/imagery.mjs /tmp/kirra-audit
node scripts/clarity.mjs /tmp/kirra-audit
npm test
```

The [first paired run](https://github.com/kkieren999/SnorkelCast/actions/runs/49706976352) and [older scene recovery](https://github.com/kkieren999/SnorkelCast/actions/runs/49707335211) produced the included sample. The consolidated reader covers both formats. Raw input cache keys are rains, seas, qflow and uki. The resulting matches.json contains date, scene ID, colour contrasts, component grades, decayed rain, 72-hour rain in mm and both flow series in m³/s.
