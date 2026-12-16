import { fromUrl } from "geotiff";
const median = (a) => a.sort((a, b) => a - b)[Math.floor(a.length / 2)];
const n = 40;
export function optical(scl, red, green, nir) {
  if (scl.length !== 400 || [red, green, nir].some((a) => a.length !== 1600))
    return null;
  const ratios = [];
  for (let i = 0; i < n * n; i++) {
    const water =
      scl[Math.floor(i / (n * 2)) * 20 + Math.floor((i % n) / 2)] === 6;
    const r = red[i],
      g = green[i],
      ir = nir[i];
    if (water && r > 0 && g > 0 && ir > 0 && ir < 300 && g < 1000 && r < 1000)
      ratios.push((r - g) / (r + g));
  }
  if (ratios.length < 1280) return null;
  return {
    index: +median(ratios).toFixed(4),
    coverage: Math.round(ratios.length / 16),
  };
}
// Fixed 400 m square in UTM 56S centred at 153.5403 E, 28.151 S.
async function pixels(asset, center) {
  const url = new URL(asset.href);
  if (
    url.origin !== "https://sentinel-cogs.s3.us-west-2.amazonaws.com" ||
    !url.pathname.startsWith("/sentinel-s2-l2a-cogs/56/J/")
  )
    throw Error("Unexpected asset");
  const file = await fromUrl(url.href, { signal: AbortSignal.timeout(45000) });
  const img = await file.getImage();
  const [x, y] = img.getOrigin(),
    [d, ,] = img.getResolution();
  if (
    d !== asset.gsd ||
    ![10, 20].includes(d) ||
    img.getGeoKeys().ProjectedCSTypeGeoKey !== 32756
  )
    throw Error("Grid mismatch");
  const i = Math.round((center[0] - x) / d),
    j = Math.round((y - center[1]) / d),
    r = 200 / d;
  if (!(
    i >= r &&
    j >= r &&
    i + r <= img.getWidth() &&
    j + r <= img.getHeight()
  ))
    throw Error("Window outside tile");
  return (await img.readRasters({ window: [i - r, j - r, i + r, j + r] }))[0];
}
export async function scene(f, center = [553050, 6885950]) {
  if (
    f.properties["proj:epsg"] !== 32756 ||
    f.properties["earthsearch:boa_offset_applied"] !== true
  )
    return null;
  const { scl, red, green, nir } = f.assets;
  const mask = await pixels(scl, center);
  if (mask.filter((v) => v === 6).length < 320) return null;
  return optical(
    mask,
    ...(await Promise.all(
      [red, green, nir].map((asset) => pixels(asset, center)),
    )),
  );
}
export async function satellite(previous = []) {
  const r = await fetch(
    "https://earth-search.aws.element84.com/v1/search?collections=sentinel-2-l2a&bbox=153.538,-28.153,153.542,-28.149&limit=30",
    { signal: AbortSignal.timeout(20000) },
  );
  if (!r.ok) throw Error("STAC " + r.status);
  const items = (await r.json()).features.sort((a, b) =>
    b.properties.datetime.localeCompare(a.properties.datetime),
  );
  const samples = [];
  for (const f of items) {
    const at = Date.parse(f.properties.datetime);
    if (
      !Number.isFinite(at) ||
      at > Date.now() ||
      Date.now() - at > 120 * 86400000 ||
      samples.some((x) => Math.abs(x.at - at) < 86400000)
    )
      continue;
    const cached = previous.find((x) => x.id === f.id);
    if (cached) samples.push(cached);
    else
      try {
        const result = await scene(f);
        console.log(f.id, result);
        if (result) samples.push({ id: f.id, at, ...result });
      } catch (e) {
        console.warn(f.id, e.message);
      }
    if (samples.length === 10) break;
  }
  if (!samples.length) throw Error("No usable scenes");
  return samples;
}
