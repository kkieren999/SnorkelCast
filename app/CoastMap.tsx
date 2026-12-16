import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Site } from "./sites";
import { band, colors } from "./model";
export default function CoastMap({
  rows,
  visit,
}: {
  rows: { i: number; s: Site; value: number | null }[];
  visit: (i: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const key = rows.map((r) => r.i + "-" + r.value).join(",");
  useEffect(() => {
    const map = L.map(ref.current!, { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    const bounds = L.latLngBounds(rows.map(({ s }) => L.latLng(s.lat, s.lon)));
    map.fitBounds(bounds, { padding: [38, 38], maxZoom: 14 });
    const layer = L.layerGroup().addTo(map);
    function draw() {
      layer.clearLayers();
      const groups: (typeof rows)[] = [];
      for (const row of rows) {
        const p = map.latLngToLayerPoint([row.s.lat, row.s.lon]);
        const near = groups.find((group) =>
          group.some(
            ({ s }) =>
              p.distanceTo(map.latLngToLayerPoint([s.lat, s.lon])) < 50,
          ),
        );
        if (near) near.push(row);
        else groups.push([row]);
      }
      for (const group of groups) {
        if (group.length > 1) {
          const area = L.latLngBounds(
            group.map(({ s }) => L.latLng(s.lat, s.lon)),
          );
          const title = group.length + " spots";
          const icon = L.divIcon({
            className: "mapCluster",
            html: title,
            iconSize: [66, 32],
          });
          L.marker(area.getCenter(), { icon, title })
            .addTo(layer)
            .on("click", () =>
              map.fitBounds(area, { padding: [44, 44], maxZoom: 15 }),
            );
          continue;
        }
        const { s, i, value } = group[0];

        const point = L.latLng(s.lat, s.lon);

        const icon = L.divIcon({
          className: "mapDot",
          iconSize: [34, 28],
          html:
            '<b style="background:' +
            (value == null ? "#dce5ee" : colors[band(value)]) +
            '">' +
            (s.tidal ? "T" : (value ?? "–")) +
            "</b>",
        });
        L.marker(point, { icon, title: s.name })
          .addTo(layer)
          .bindTooltip(s.name)
          .on("click", () => visit(i));
      }
    }
    draw();
    map.on("zoomend", draw);
    return () => {
      map.remove();
    };
  }, [key]);
  return (
    <>
      <div className="spotMap" ref={ref} />
      <small>
        Tap a group to zoom in. T means tidal forecast. Approximate areas only.
      </small>
    </>
  );
}
