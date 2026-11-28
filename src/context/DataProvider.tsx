import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { SpatialGrid } from "@/lib/geo";
import type {
  BikeTheftProps,
  CamdenDatasets,
  CrimeHotspotProps,
  PointCollection,
  PoliceStationProps,
  RoadNoiseProps,
  SafeHavenProps,
  StepProps,
  StreetLightProps,
} from "@/types/safestride";

export interface SpatialIndices {
  lights: SpatialGrid<StreetLightProps>;
  crimes: SpatialGrid<CrimeHotspotProps>;
  noise: SpatialGrid<RoadNoiseProps>;
  steps: SpatialGrid<StepProps>;
}

interface DataContextValue {
  datasets: CamdenDatasets | null;
  spatial: SpatialIndices | null;
  ready: boolean;
  error: string | null;
}

const DataContext = createContext<DataContextValue>({
  datasets: null,
  spatial: null,
  ready: false,
  error: null,
});

// Module-level memory cache so navigating or remounting is instant
let cachedDatasets: CamdenDatasets | null = null;
let cachedSpatial: SpatialIndices | null = null;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`);
  return (await res.json()) as T;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [datasets, setDatasets] = useState<CamdenDatasets | null>(cachedDatasets);
  const [spatial, setSpatial] = useState<SpatialIndices | null>(cachedSpatial);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cachedDatasets && cachedSpatial) {
      setDatasets(cachedDatasets);
      setSpatial(cachedSpatial);
      return;
    }

    let cancelled = false;
    Promise.all([
      fetchJson<PointCollection<StreetLightProps>>("/data/street-lights.geojson"),
      fetchJson<PointCollection<CrimeHotspotProps>>("/data/crime-hotspots.geojson"),
      fetchJson<PointCollection<BikeTheftProps>>("/data/bike-theft-hotspots.geojson"),
      fetchJson<PointCollection<RoadNoiseProps>>("/data/road-noise.geojson"),
      fetchJson<PointCollection<StepProps>>("/data/steps.geojson"),
      fetchJson<PointCollection<SafeHavenProps>>("/data/safe-havens.geojson"),
      fetchJson<PointCollection<PoliceStationProps>>("/data/police-stations.geojson"),
    ])
      .then(([streetLights, crimeHotspots, bikeTheft, roadNoise, steps, safeHavens, policeStations]) => {
        if (cancelled) return;
        const loaded: CamdenDatasets = {
          streetLights,
          crimeHotspots,
          bikeTheft,
          roadNoise,
          steps,
          safeHavens,
          policeStations,
        };
        const indices: SpatialIndices = {
          lights: new SpatialGrid(streetLights.features, 80),
          crimes: new SpatialGrid(crimeHotspots.features, 120),
          noise: new SpatialGrid(roadNoise.features, 80),
          steps: new SpatialGrid(steps.features, 50),
        };
        cachedDatasets = loaded;
        cachedSpatial = indices;
        setDatasets(loaded);
        setSpatial(indices);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load Camden datasets");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DataContext.Provider value={{ datasets, spatial, ready: Boolean(datasets && spatial), error }}>
      {children}
    </DataContext.Provider>
  );
}

export function useCamdenData() {
  return useContext(DataContext);
}