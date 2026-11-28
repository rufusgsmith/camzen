// Caches the street-following walk for the demo's "I feel followed" scene.
// Run: node scripts/cacheDemoHavenRoute.ts
// Uses the demo's own inputs (kx-camden safest route, 40% along, 23:00) and the app's haven pick and scoring,
// then keeps the road route with the best safety score rather than the shortest one.
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

// Resolve the app's "@/..." alias so the real scoring code runs here
const srcUrl = pathToFileURL(`${process.cwd()}/src/`);
registerHooks({
  resolve: (specifier, context, next) =>
    next(
      specifier.startsWith("@/")
        ? new URL(`${specifier.slice(2)}.ts`, srcUrl).href
        : specifier,
      context,
    ),
});

const { SpatialGrid, angleDiffDeg, bearingDeg, distM, pointAlongLine } =
  await import("../src/lib/geo.ts");
const { sliderMinutesToDate } = await import("../src/lib/openingHours.ts");
const { computeFollowedForwardReroute, scoreRoute } =
  await import("../src/lib/routeScoring.ts");

type LngLat = [number, number];
const load = (name: string) =>
  JSON.parse(readFileSync(`public/data/${name}.geojson`, "utf8"));
const datasets = {
  streetLights: load("street-lights"),
  crimeHotspots: load("crime-hotspots"),
  bikeTheft: load("bike-theft-hotspots"),
  roadNoise: load("road-noise"),
  steps: load("steps"),
  safeHavens: load("safe-havens"),
  policeStations: load("police-stations"),
};
// Same grid sizes as DataProvider
const spatial = {
  lights: new SpatialGrid(datasets.streetLights.features, 80),
  crimes: new SpatialGrid(datasets.crimeHotspots.features, 120),
  noise: new SpatialGrid(datasets.roadNoise.features, 80),
  steps: new SpatialGrid(datasets.steps.features, 50),
};
const prefs = {
  brightMainRoads: true,
  avoidCrime: true,
  avoidLoudRoads: false,
  stepFree: false,
  blockedStreets: [],
  onboardingDone: true,
  travelMode: "pedestrian" as const,
};

const routes = JSON.parse(readFileSync("src/data/routes.json", "utf8"));
const coords: LngLat[] = routes.journeys.find(
  (j: { id: string }) => j.id === "kx-camden",
).safest.coordinates;
const origin = pointAlongLine(coords, 0.4);
const travelBrg = bearingDeg(origin, pointAlongLine(coords, 0.44));
const date = sliderMinutesToDate(300);

const guidance = computeFollowedForwardReroute(
  origin,
  travelBrg,
  datasets,
  spatial,
  date,
);
if (!guidance.targetId)
  throw new Error("Demo reroute did not pick a Safe Haven");
const dest = guidance.coordinates[guidance.coordinates.length - 1] as LngLat;

async function osrm(points: LngLat[], alternatives: boolean) {
  const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${points.map((p) => p.join(",")).join(";")}?overview=full&geometries=geojson&alternatives=${alternatives}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  return ((await res.json()).routes ?? []) as {
    distance: number;
    duration: number;
    geometry: { coordinates: LngLat[] };
  }[];
}

// Candidates: OSRM's own alternatives, plus routes forced through the app's well-lit guidance points
const lit = guidance.coordinates as LngLat[];
const candidates = [
  ...(await osrm([origin, dest], true)),
  ...(await osrm(lit, false)),
  ...(await osrm(
    lit.filter((_, i) => i % 2 === 0 || i === lit.length - 1),
    false,
  )),
  ...(await osrm(
    lit.filter((_, i) => i % 3 === 0 || i === lit.length - 1),
    false,
  )),
];

// Forced waypoints can snap to a lamp down a side street, making the walker double back
function hasUTurn(line: LngLat[]): boolean {
  const pts = [line[0]!];
  for (const p of line) if (distM(pts[pts.length - 1]!, p) > 12) pts.push(p);
  for (let i = 1; i < pts.length - 1; i++) {
    if (
      angleDiffDeg(
        bearingDeg(pts[i - 1]!, pts[i]!),
        bearingDeg(pts[i]!, pts[i + 1]!),
      ) > 150
    )
      return true;
  }
  return false;
}

const scored = candidates.map((r) => {
  const analysis = scoreRoute(
    {
      coordinates: r.geometry.coordinates,
      distanceM: r.distance,
      durationS: r.duration,
      steps: [],
    },
    datasets,
    spatial,
    date,
    prefs,
  );
  return {
    r,
    safety: analysis.avgSafety,
    wellLit: analysis.wellLitPct,
    incidents: analysis.crimeIncidents,
    uTurn: hasUTurn(r.geometry.coordinates),
  };
});
const shortest = Math.min(...scored.map((s) => s.r.distance));
// shortcut: caps detours at 1.6x the shortest walk so the demo doesn't wander; raise if a safer, longer route matters more
const best = scored
  .filter((s) => !s.uTurn && s.r.distance <= shortest * 1.6)
  .sort((a, b) => b.safety - a.safety)[0]!;

for (const s of scored) {
  console.log(
    `${Math.round(s.r.distance)} m  safety ${s.safety}  lit ${s.wellLit}%  incidents ${s.incidents}${s.uTurn ? "  u-turn" : ""}${s === best ? "  <- chosen" : ""}`,
  );
}

const path: LngLat[] = [origin, ...best.r.geometry.coordinates, dest].map(
  ([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))],
);
writeFileSync(
  "src/data/demoHavenRoute.json",
  JSON.stringify({
    havenId: guidance.targetId,
    distanceM: Math.round(best.r.distance),
    coordinates: path,
  }) + "\n",
);
console.log(`Cached ${path.length} points to ${guidance.targetId}`);
