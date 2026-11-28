import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

interface Place {
  id: string;
  name: string;
  shortName: string;
  coords: [number, number]; // [lon, lat]
}

interface RouteVariant {
  coordinates: [number, number][];
  distanceM: number;
  durationS: number;
  steps: {
    name: string;
    distanceM: number;
    instruction: string;
    location: [number, number];
  }[];
}

interface JourneyCache {
  id: string;
  label: string;
  from: Place;
  to: Place;
  fastest: RouteVariant;
  safest: RouteVariant;
}

const PLACES: Record<string, Place> = {
  ucl: { id: "ucl", name: "UCL Main Quad, Gower Street", shortName: "UCL", coords: [-0.134, 51.5246] },
  camdenTown: { id: "camden-town", name: "Camden Town Station", shortName: "Camden Town", coords: [-0.1426, 51.5392] },
  kingsCross: { id: "kings-cross", name: "King's Cross Station", shortName: "King's Cross", coords: [-0.1238, 51.5308] },
  euston: { id: "euston", name: "Euston Station", shortName: "Euston", coords: [-0.1337, 51.5282] },
  kentishTown: { id: "kentish-town", name: "Kentish Town Station", shortName: "Kentish Town", coords: [-0.1403, 51.5503] },
};

const JOURNEY_SPECS = [
  {
    id: "ucl-camden",
    label: "UCL → Camden Town",
    from: PLACES["ucl"]!,
    to: PLACES["camdenTown"]!,
    fastestWaypoints: [
      [-0.134, 51.5246],
      [-0.1426, 51.5392],
    ] as [number, number][],
    safestWaypoints: [
      [-0.134, 51.5246],
      [-0.1355, 51.5322], // Oakley Square / Eversholt corridor
      [-0.1363, 51.5373], // Royal College Street / Pratt Street
      [-0.1426, 51.5392],
    ] as [number, number][],
  },
  {
    id: "kx-camden",
    label: "King's Cross → Camden Town",
    from: PLACES["kingsCross"]!,
    to: PLACES["camdenTown"]!,
    fastestWaypoints: [
      [-0.1238, 51.5308],
      [-0.1426, 51.5392],
    ] as [number, number][],
    safestWaypoints: [
      [-0.1238, 51.5308],
      [-0.1318, 51.5344], // Pancras Road / Royal College St
      [-0.1369, 51.5378], // Pratt Street
      [-0.1426, 51.5392],
    ] as [number, number][],
  },
  {
    id: "euston-kentish",
    label: "Euston → Kentish Town",
    from: PLACES["euston"]!,
    to: PLACES["kentishTown"]!,
    fastestWaypoints: [
      [-0.1337, 51.5282],
      [-0.1403, 51.5503],
    ] as [number, number][],
    safestWaypoints: [
      [-0.1337, 51.5282],
      [-0.1347, 51.5336], // Eversholt Street
      [-0.1371, 51.5404], // Royal College Street / Camden Road
      [-0.1411, 51.5462], // Kentish Town Road
      [-0.1403, 51.5503],
    ] as [number, number][],
  },
];

async function fetchOsrm(waypoints: [number, number][]): Promise<RouteVariant> {
  const coordStr = waypoints.map(([lon, lat]) => `${lon},${lat}`).join(";");
  const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coordStr}?overview=full&geometries=geojson&steps=true`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status} for ${url}`);
  const data = (await res.json()) as {
    routes?: {
      distance: number;
      duration: number;
      geometry: { coordinates: [number, number][] };
      legs: {
        steps: {
          name: string;
          distance: number;
          maneuver: { type: string; modifier?: string; location: [number, number] };
        }[];
      }[];
    }[];
  };
  const route = data.routes?.[0];
  if (!route) throw new Error("OSRM returned no routes");

  const steps = route.legs.flatMap((leg) =>
    leg.steps
      .filter((s) => s.distance > 15)
      .map((s) => ({
        name: s.name || "Footpath",
        distanceM: Math.round(s.distance),
        instruction: [s.maneuver.type, s.maneuver.modifier, s.name ? `onto ${s.name}` : ""]
          .filter(Boolean)
          .join(" "),
        location: [
          Number(s.maneuver.location[0].toFixed(6)),
          Number(s.maneuver.location[1].toFixed(6)),
        ] as [number, number],
      })),
  );

  // Walking speed ~1.35 m/s (~4.86 km/h) so durations are realistic for night walking
  const distanceM = Math.round(route.distance);
  const durationS = Math.round(distanceM / 1.35);

  return {
    coordinates: route.geometry.coordinates.map(([lon, lat]) => [
      Number(lon.toFixed(6)),
      Number(lat.toFixed(6)),
    ]),
    distanceM,
    durationS,
    steps,
  };
}

async function main() {
  const results: JourneyCache[] = [];
  for (const spec of JOURNEY_SPECS) {
    console.log(`Fetching ${spec.label}...`);
    const fastest = await fetchOsrm(spec.fastestWaypoints);
    await new Promise((r) => setTimeout(r, 400));
    const safest = await fetchOsrm(spec.safestWaypoints);
    await new Promise((r) => setTimeout(r, 400));
    results.push({
      id: spec.id,
      label: spec.label,
      from: spec.from,
      to: spec.to,
      fastest,
      safest,
    });
    console.log(
      `  fastest: ${fastest.distanceM}m (${Math.round(fastest.durationS / 60)}m), safest: ${safest.distanceM}m (${Math.round(safest.durationS / 60)}m)`,
    );
  }
  const outPath = resolve("src/data/routes.json");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ journeys: results }, null, 2));
  console.log(`Saved ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});