import { fromUrl } from "geotiff";
const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
// Fixed 400 m square in UTM 56S centred at 153.5403 E, 28.151 S.
async function pixels(asset, easting) {
  const url = new URL(asset.href);
  if (
    url.origin !== "https://sentinel-cogs.s3.us-west-2.amazonaws.com" ||
    !url.pathname.startsWith("/sentinel-s2-l2a-cogs/56/J/NP/")
  )
    throw Error("Unexpected asset");
  const file = await fromUrl(url.href, { signal: AbortSignal.timeout(45000) });
  const img = await file.getImage();
  const [x, y] = img.getOrigin(),
    [d, ,] = img.getResolution();
  if (
    d !== (asset.gsd ?? asset["raster:bands"]?.[0]?.spatial_resolution) ||
    x !== 499980 ||
    y !== 6900040
  )
    throw Error("Grid mismatch");
  const i = Math.round((easting - x) / d),
    j = Math.round((y - 6885950) / d),
    r = 200 / d;
  return (await img.readRasters({ window: [i - r, j - r, i + r, j + r] }))[0];
}
export function water(mask, b, g, r, n) {
  const ix = [];
  for (let i = 0; i < 1600; i++)
    if (
      mask[Math.floor(i / 80) * 20 + Math.floor((i % 40) / 2)] === 6 &&
      b[i] > 0 &&
      g[i] > 0 &&
      r[i] > 0 &&
      n[i] > 0
    )
      ix.push(i);
  if (ix.length < 1280) return null;
  const m = (arr) => med(ix.map((i) => arr[i]));
  return [
    m(b),
    m(g),
    m(r),
    m(n),
    med(ix.map((i) => g[i] - b[i])),
    med(ix.map((i) => r[i] - n[i])),
    ix.length,
  ];
}
export async function scene(f) {
  if (f.properties["proj:epsg"] !== 32756) return null;
  const { scl, blue, green, red, nir } = f.assets;
  const samples = [];
  for (const easting of [553050, 558050]) {
    const mask = await pixels(scl, easting);
    if (mask.filter((v) => v === 6).length < 320) break;
    const bands = await Promise.all(
      [blue, green, red, nir].map((a) => pixels(a, easting)),
    );
    const w = water(mask, ...bands);
    if (!w) break;
    samples.push(w);
  }
  return samples.length ? samples : null;
}
