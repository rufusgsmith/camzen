// Caches a street-following walk for the demo's "I feel followed" scene.
// Run: node scripts/cacheDemoHavenRoute.ts
// Mirrors useDemoPlayer (kx-camden safest route, 40% along, 23:00) and computeFollowedForwardReroute's haven pick.
import { readFileSync, writeFileSync } from "node:fs";
import {
  angleDiffDeg,
  bearingDeg,
  distM,
  pointAlongLine,
} from "../src/lib/geo.ts";
import { isOpen, sliderMinutesToDate } from "../src/lib/openingHours.ts";

type LngLat = [number, number];
const routes = JSON.parse(readFileSync("src/data/routes.json", "utf8"));
const havens = JSON.parse(
  readFileSync("public/data/safe-havens.geojson", "utf8"),
);

const coords: LngLat[] = routes.journeys.find(
  (j: { id: string }) => j.id === "kx-camden",
).safest.coordinates;
const origin = pointAlongLine(coords, 0.4);
const travelBrg = bearingDeg(origin, pointAlongLine(coords, 0.44));
const date = sliderMinutesToDate(300);

const target = havens.features
  .filter((h: { properties: { opening_hours: string } }) =>
    isOpen(h.properties.opening_hours, date),
  )
  .map(
    (h: { geometry: { coordinates: LngLat }; properties: { id: string } }) => ({
      h,
      d: distM(origin, h.geometry.coordinates),
      diff: angleDiffDeg(travelBrg, bearingDeg(origin, h.geometry.coordinates)),
    }),
  )
  .filter(
    (x: { d: number; diff: number }) =>
      x.diff <= 85 && x.d >= 60 && x.d <= 1800,
  )
  .sort((a: { d: number }, b: { d: number }) => a.d - b.d)[0];
if (!target) throw new Error("No forward open Safe Haven for the demo origin");

const dest = target.h.geometry.coordinates as LngLat;
const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${origin.join(",")};${dest.join(",")}?overview=full&geometries=geojson`;
const res = await fetch(url);
if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
const route = (await res.json()).routes?.[0];
if (!route) throw new Error("OSRM returned no route");

const path: LngLat[] = [origin, ...route.geometry.coordinates, dest].map(
  ([x, y]: LngLat) => [Number(x.toFixed(6)), Number(y.toFixed(6))],
);
writeFileSync(
  "src/data/demoHavenRoute.json",
  JSON.stringify({
    havenId: target.h.properties.id,
    distanceM: Math.round(route.distance),
    coordinates: path,
  }) + "\n",
);
console.log(
  `Cached ${path.length} points, ${Math.round(route.distance)} m to ${target.h.properties.id}`,
);
