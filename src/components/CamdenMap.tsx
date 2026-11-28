import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";

maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
import type { SpatialIndices } from "@/context/DataProvider";
import type { DemoCameraDirective, DemoWalkerState } from "@/lib/demoConfig";
import { computeWalkerProgress, pointAlongLine } from "@/lib/geo";
import { getOpenStatusLabel, isOpen } from "@/lib/openingHours";
import { computeReportStatus, getCategoryMeta } from "@/lib/communityIntelligence";
import {
  buildSegmentPopupHtml,
  describeSegment,
  type SegmentFeatureProps,
} from "@/lib/routeLegend";
import type { CommunityReport } from "@/types/community";
import type {
  ActiveGuidance,
  CamdenDatasets,
  Journey,
  LayerVisibility,
  LngLat,
  RouteAnalysis,
} from "@/types/safestride";

interface CamdenMapProps {
  datasets: CamdenDatasets;
  spatial: SpatialIndices;
  journey: Journey;
  fastestAnalysis: RouteAnalysis;
  safestAnalysis: RouteAnalysis;
  selectedDate: Date;
  nightIntensity: number; // 0.35 (6pm) -> 1.0 (midnight+)
  layers: LayerVisibility;
  guidance: ActiveGuidance | null;
  flyToSpot: { coords: LngLat; zoom?: number; seq: number } | null;
  blockStreetMode: boolean;
  blockedStreets: string[];
  theme: "light" | "dark";
  onBlockStreet: (street: string) => void;
  onSelectHaven: (havenId: string) => void;
  communityReports?: CommunityReport[];
  selectedReportId?: string | null;
  reportPickMode?: boolean;
  draftReportCoords?: LngLat | null;
  recommendedRouteKey?: "safest" | "fastest";
  onPickReportCoords?: (coords: LngLat) => void;
  onSelectReport?: (reportId: string) => void;
  demoActive?: boolean;
  demoCamera?: DemoCameraDirective | null;
  demoWalker?: DemoWalkerState | null;
  demoRouteReveal?: number;
  demoHighlightCoords?: LngLat[] | null;
  demoTargetHavenId?: string | null;
}

const LIGHT_STYLE = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
const DARK_STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export default function CamdenMap({
  datasets,
  spatial,
  journey,
  fastestAnalysis,
  safestAnalysis,
  selectedDate,
  nightIntensity,
  layers,
  guidance,
  flyToSpot,
  blockStreetMode,
  blockedStreets,
  theme,
  onBlockStreet,
  onSelectHaven,
  communityReports = [],
  selectedReportId = null,
  reportPickMode = false,
  draftReportCoords = null,
  recommendedRouteKey = "safest",
  onPickReportCoords,
  onSelectReport,
  demoActive = false,
  demoCamera = null,
  demoWalker = null,
  demoRouteReveal = 1,
  demoHighlightCoords = null,
  demoTargetHavenId = null,
}: CamdenMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const loadedRef = useRef(false);
  const [styleVersion, setStyleVersion] = useState(0);
  const havenMarkersRef = useRef<maplibregl.Marker[]>([]);
  const policeMarkersRef = useRef<maplibregl.Marker[]>([]);
  const reportMarkersRef = useRef<maplibregl.Marker[]>([]);
  const draftMarkerRef = useRef<maplibregl.Marker | null>(null);
  const routePopupRef = useRef<maplibregl.Popup | null>(null);
  const routePopupPinnedRef = useRef(false);
  const blockModeRef = useRef(blockStreetMode);
  const onBlockRef = useRef(onBlockStreet);
  const reportPickModeRef = useRef(reportPickMode);
  const onPickReportCoordsRef = useRef(onPickReportCoords);
  const onSelectReportRef = useRef(onSelectReport);
  const spatialRef = useRef(spatial);
  const journeyRef = useRef(journey);
  const themeRef = useRef(theme);
  const activeStyleRef = useRef<"light" | "dark">(theme);
  const walkAnimStartRef = useRef<number>(0);
  const demoActiveRef = useRef(demoActive);
  const demoWalkerRef = useRef(demoWalker);

  blockModeRef.current = blockStreetMode;
  onBlockRef.current = onBlockStreet;
  reportPickModeRef.current = reportPickMode;
  onPickReportCoordsRef.current = onPickReportCoords;
  onSelectReportRef.current = onSelectReport;
  spatialRef.current = spatial;
  journeyRef.current = journey;
  themeRef.current = theme;
  demoActiveRef.current = demoActive;
  demoWalkerRef.current = demoWalker;

  // 1. Initialize MapLibre once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    activeStyleRef.current = themeRef.current;
    walkAnimStartRef.current = performance.now();
    const map = new maplibregl.Map({
      container: el,
      style: themeRef.current === "dark" ? DARK_STYLE : LIGHT_STYLE,
      center: [-0.138, 51.533],
      zoom: 13.8,
      // Camden's data extent (-0.213..-0.105, 51.513..51.572) plus a margin (wider on the east so Camden sits mid-screen); users can't pan or zoom out past it
      maxBounds: [
        [-0.23, 51.5],
        [-0.07, 51.585],
      ],
      pitch: 55,
      // North-up and no user rotation, so drags line up with the Camden maxBounds box
      bearing: 0,
      dragRotate: false,
      attributionControl: false,
    });
    map.touchZoomRotate.disableRotation();

    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
    mapRef.current = map;

    const attachCustomLayers = () => {
      const isDark = themeRef.current === "dark";
      loadedRef.current = true;

      // Optional 3D buildings if basemap vector source has "building" layer
      const style = map.getStyle();
      const vecSource = Object.keys(style.sources ?? {}).find(
        (k) => style.sources?.[k]?.type === "vector",
      );
      if (vecSource && !map.getLayer("camden-3d-buildings")) {
        try {
          map.addLayer({
            id: "camden-3d-buildings",
            source: vecSource,
            "source-layer": "building",
            type: "fill-extrusion",
            minzoom: 13.5,
            paint: {
              "fill-extrusion-color": isDark ? "#123B60" : "#DCE5EF",
              "fill-extrusion-height": ["coalesce", ["get", "render_height"], 14],
              "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
              "fill-extrusion-opacity": isDark ? 0.5 : 0.45,
            },
          });
        } catch {
          // Basemap may not expose building layer — safe to skip
        }
      }

      if (map.getSource("street-lights")) {
        setStyleVersion((v) => v + 1);
        return;
      }

      // Sources for all static GeoJSON datasets
      map.addSource("street-lights", { type: "geojson", data: datasets.streetLights });
      map.addSource("crime-hotspots", { type: "geojson", data: datasets.crimeHotspots });
      map.addSource("bike-theft", { type: "geojson", data: datasets.bikeTheft });
      map.addSource("road-noise", { type: "geojson", data: datasets.roadNoise });
      map.addSource("steps", { type: "geojson", data: datasets.steps });
      map.addSource("blocked-lights", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // Route sources
      map.addSource("fastest-route", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("fastest-danger", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("safest-segments", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("guidance-route", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("demo-highlight-segment", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("walkers", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // Street lights warm amber glow heatmap
      map.addLayer({
        id: "street-lights-heat",
        type: "heatmap",
        source: "street-lights",
        paint: {
          "heatmap-weight": ["interpolate", ["linear"], ["get", "w"], 20, 0.35, 100, 1],
          "heatmap-intensity": 0.9,
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 12, 5, 15, 14, 17, 22],
          "heatmap-opacity": isDark ? 0.75 : 0.42,
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0, "rgba(251,191,36,0)",
            0.25, "rgba(245,158,11,0.25)",
            0.55, "rgba(245,158,11,0.5)",
            0.85, "rgba(251,191,36,0.72)",
            1, "rgba(254,243,199,0.88)",
          ],
        },
      });

      // Crime hotspots soft red heatmap
      map.addLayer({
        id: "crime-heat",
        type: "heatmap",
        source: "crime-hotspots",
        paint: {
          "heatmap-weight": ["interpolate", ["linear"], ["get", "count"], 5, 0.2, 200, 1],
          "heatmap-intensity": 0.85,
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 12, 16, 15, 32],
          "heatmap-opacity": 0.65,
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0, "rgba(248,113,113,0)",
            0.3, "rgba(239,68,68,0.28)",
            0.65, "rgba(220,38,38,0.56)",
            1, "rgba(254,202,202,0.82)",
          ],
        },
      });

      // Phone snatch layer filtered on theft_person > 0
      map.addLayer({
        id: "phone-snatch-circles",
        type: "circle",
        source: "crime-hotspots",
        filter: [">", ["get", "theft_person"], 8],
        layout: { visibility: "none" },
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["get", "theft_person"], 8, 6, 140, 22],
          "circle-color": "#fb7185",
          "circle-opacity": 0.45,
          "circle-stroke-color": "#fda4af",
          "circle-stroke-width": 1.5,
        },
      });

      // Bike theft layer
      map.addLayer({
        id: "bike-theft-circles",
        type: "circle",
        source: "bike-theft",
        layout: { visibility: "none" },
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["get", "count"], 3, 5, 25, 16],
          "circle-color": "#c084fc",
          "circle-opacity": 0.5,
          "circle-stroke-color": "#e9d5ff",
          "circle-stroke-width": 1,
        },
      });

      // Loud roads layer
      map.addLayer({
        id: "loud-roads-circles",
        type: "circle",
        source: "road-noise",
        layout: { visibility: "none" },
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["get", "db"], 65, 3, 77, 7],
          "circle-color": [
            "interpolate",
            ["linear"],
            ["get", "db"],
            65, "#f59e0b",
            72, "#f97316",
            77, "#ef4444",
          ],
          "circle-opacity": 0.42,
        },
      });

      // Steps layer
      map.addLayer({
        id: "steps-circles",
        type: "circle",
        source: "steps",
        layout: { visibility: "none" },
        paint: {
          "circle-radius": 4,
          "circle-color": "#2878C8",
          "circle-opacity": 0.8,
          "circle-stroke-color": "#123B60",
          "circle-stroke-width": 1,
        },
      });

      // Blocked streets ("Streets I don't like")
      map.addLayer({
        id: "blocked-lights-layer",
        type: "circle",
        source: "blocked-lights",
        paint: {
          "circle-radius": 7,
          "circle-color": "#ef4444",
          "circle-opacity": 0.55,
          "circle-blur": 0.6,
        },
      });

      // Safest route crisp casing (Google Maps / Citymapper style)
      map.addLayer({
        id: "safest-glow",
        type: "line",
        source: "safest-segments",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": isDark ? "#0C1F32" : "#FFFFFF",
          "line-width": 9.5,
          "line-opacity": 0.92,
        },
      });

      // Safest route crisp emerald core
      map.addLayer({
        id: "safest-core",
        type: "line",
        source: "safest-segments",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 5.5,
          "line-opacity": 0.98,
        },
      });

      // Fastest (alternative) route urban blue animated marching dash
      map.addLayer({
        id: "fastest-dash",
        type: "line",
        source: "fastest-route",
        layout: { "line-cap": "butt", "line-join": "round" },
        paint: {
          "line-color": "#2878C8",
          "line-width": 4,
          "line-opacity": 0.88,
          "line-dasharray": [2, 2],
        },
      });

      // Fastest route pulsing red danger stretches
      map.addLayer({
        id: "fastest-danger-pulse",
        type: "line",
        source: "fastest-danger",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#DC2626",
          "line-width": 6,
          "line-blur": 1.5,
          "line-opacity": 0.75,
        },
      });

      // Safe Haven / Followed guidance route
      map.addLayer({
        id: "guidance-glow",
        type: "line",
        source: "guidance-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#159A80",
          "line-width": 10,
          "line-opacity": 0.35,
        },
      });
      map.addLayer({
        id: "guidance-core",
        type: "line",
        source: "guidance-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#43C88B",
          "line-width": 5,
          "line-opacity": 0.98,
        },
      });

      // Demo Scene 4 inspected hazard segment pulse
      map.addLayer({
        id: "demo-highlight-pulse",
        type: "line",
        source: "demo-highlight-segment",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#DC2626",
          "line-width": 12,
          "line-blur": 4,
          "line-opacity": 0.9,
        },
      });

      // Wide transparent hit targets so hovering or tapping thin route lines feels effortless
      const hitLayers: Array<{ id: string; source: string }> = [
        { id: "fastest-hit", source: "fastest-route" },
        { id: "fastest-danger-hit", source: "fastest-danger" },
        { id: "safest-hit", source: "safest-segments" },
      ];
      for (const hit of hitLayers) {
        map.addLayer({
          id: hit.id,
          type: "line",
          source: hit.source,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#000000",
            "line-width": 18,
            "line-opacity": 0.01,
          },
        });
      }

      // Dual animated walker dots
      map.addLayer({
        id: "walkers-halo",
        type: "circle",
        source: "walkers",
        paint: {
          "circle-radius": 13,
          "circle-color": ["get", "color"],
          "circle-opacity": 0.28,
          "circle-blur": 0.4,
        },
      });
      map.addLayer({
        id: "walkers-core",
        type: "circle",
        source: "walkers",
        paint: {
          "circle-radius": 5.5,
          "circle-color": ["get", "color"],
          "circle-stroke-color": isDark ? "#0C1F32" : "#FFFFFF",
          "circle-stroke-width": 2,
        },
      });

      setStyleVersion((v) => v + 1);
    };

    map.on("style.load", attachCustomLayers);

    // Interactive hover & click info for route segments
    const interactiveLayers = ["safest-hit", "fastest-danger-hit", "fastest-hit"];

    const readSegmentProps = (
      feature: maplibregl.MapGeoJSONFeature | undefined,
    ): SegmentFeatureProps | null => {
      const p = feature?.properties;
      if (!p || typeof p["statusLabel"] !== "string") return null;
      return {
        routeKind: p["routeKind"] as SegmentFeatureProps["routeKind"],
        color: String(p["color"] ?? "#159A80"),
        statusLabel: String(p["statusLabel"]),
        streetName: String(p["streetName"] ?? "Camden street"),
        reason: String(p["reason"] ?? ""),
        safety: Number(p["safety"] ?? 0),
        lighting: Number(p["lighting"] ?? 0),
        lightCount: Number(p["lightCount"] ?? 0),
        rawIncidents: Number(p["rawIncidents"] ?? 0),
        theftPerson: Number(p["theftPerson"] ?? 0),
        nearestHavenM: Number(p["nearestHavenM"] ?? 9999),
        isBlocked: Boolean(p["isBlocked"]),
      };
    };

    const showRoutePopup = (
      lngLat: maplibregl.LngLatLike,
      props: SegmentFeatureProps,
      pin: boolean,
      pointY: number,
    ) => {
      const anchor = pointY < 260 ? "top" : "bottom";
      if (pin || !routePopupRef.current) {
        routePopupRef.current?.remove();
        const popup = new maplibregl.Popup({
          closeButton: pin,
          closeOnClick: false,
          anchor,
          offset: 12,
          maxWidth: "260px",
        })
          .setLngLat(lngLat)
          .setHTML(buildSegmentPopupHtml(props))
          .addTo(map);
        popup.on("close", () => {
          if (routePopupRef.current === popup) {
            routePopupRef.current = null;
            routePopupPinnedRef.current = false;
          }
        });
        routePopupRef.current = popup;
        routePopupPinnedRef.current = pin;
      } else {
        routePopupRef.current.setLngLat(lngLat).setHTML(buildSegmentPopupHtml(props));
      }
    };

    map.on("mousemove", (e: maplibregl.MapMouseEvent) => {
      if (blockModeRef.current || !loadedRef.current) return;
      const existingLayers = interactiveLayers.filter((id) => Boolean(map.getLayer(id)));
      if (existingLayers.length === 0) return;
      const features = map.queryRenderedFeatures(e.point, { layers: existingLayers });
      const top = readSegmentProps(features[0]);
      if (top) {
        map.getCanvas().style.cursor = "pointer";
        if (!routePopupPinnedRef.current) {
          showRoutePopup(e.lngLat, top, false, e.point.y);
        }
      } else {
        map.getCanvas().style.cursor = "";
        if (!routePopupPinnedRef.current && routePopupRef.current) {
          routePopupRef.current.remove();
          routePopupRef.current = null;
        }
      }
    });

    // Click handler for "Streets I don't like"
    map.on("click", (e: maplibregl.MapMouseEvent) => {
      if (reportPickModeRef.current && onPickReportCoordsRef.current) {
        onPickReportCoordsRef.current([e.lngLat.lng, e.lngLat.lat]);
        return;
      }
      if (blockModeRef.current) {
        const nearby = spatialRef.current.lights.queryRadius([e.lngLat.lng, e.lngLat.lat], 55);
        const street = nearby[0]?.properties.street;
        if (street) onBlockRef.current(street);
        return;
      }

      if (!loadedRef.current) return;
      const existingLayers = interactiveLayers.filter((id) => Boolean(map.getLayer(id)));
      const features =
        existingLayers.length > 0
          ? map.queryRenderedFeatures(e.point, { layers: existingLayers })
          : [];
      const top = readSegmentProps(features[0]);
      if (top) {
        showRoutePopup(e.lngLat, top, true, e.point.y);
      } else if (routePopupRef.current) {
        routePopupRef.current.remove();
        routePopupRef.current = null;
        routePopupPinnedRef.current = false;
      }
    });

    // Animation loop: marching dash + pulsing red danger + dual walkers
    let rafId = 0;
    const dashSteps: number[][] = [
      [2, 2],
      [1.5, 2, 0.5, 0],
      [1, 2, 1, 0],
      [0.5, 2, 1.5, 0],
      [0, 2, 2, 0],
      [0, 1.5, 2, 0.5],
      [0, 1, 2, 1],
      [0, 0.5, 2, 1.5],
    ];
    let frame = 0;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const SLOWEST_WALK_MS = 9000;
    const END_PAUSE_MS = 1200;

    const tick = (now: number) => {
      if (loadedRef.current && mapRef.current) {
        const m = mapRef.current;
        if (!reducedMotion) {
          frame++;
          if (frame % 6 === 0 && m.getLayer("fastest-dash")) {
            const idx = Math.floor(now / 120) % dashSteps.length;
            const pattern = dashSteps[idx];
            if (pattern) m.setPaintProperty("fastest-dash", "line-dasharray", pattern);
          }
          if (m.getLayer("fastest-danger-pulse")) {
            const pulse = 0.42 + 0.45 * (0.5 + 0.5 * Math.sin(now / 360));
            m.setPaintProperty("fastest-danger-pulse", "line-opacity", pulse);
          }
          if (m.getLayer("demo-highlight-pulse")) {
            const pulse = 0.5 + 0.48 * (0.5 + 0.5 * Math.sin(now / 220));
            m.setPaintProperty("demo-highlight-pulse", "line-opacity", pulse);
          }
        }
        const walkerSrc = m.getSource("walkers") as maplibregl.GeoJSONSource | undefined;
        if (walkerSrc) {
          if (demoActiveRef.current) {
            const dw = demoWalkerRef.current;
            walkerSrc.setData({
              type: "FeatureCollection",
              features: dw
                ? [
                    {
                      type: "Feature",
                      geometry: { type: "Point", coordinates: dw.coords },
                      properties: { color: dw.color },
                    },
                  ]
                : [],
            });
          } else {
            const j = journeyRef.current;
            const { fastestT, safestT } = reducedMotion
              ? { fastestT: 0, safestT: 0 }
              : computeWalkerProgress(
                  now - walkAnimStartRef.current,
                  j.fastest.durationS,
                  j.safest.durationS,
                  SLOWEST_WALK_MS,
                  END_PAUSE_MS,
                );
            const pFast = pointAlongLine(j.fastest.coordinates, fastestT);
            const pSafe = pointAlongLine(j.safest.coordinates, safestT);
            walkerSrc.setData({
              type: "FeatureCollection",
              features: [
                {
                  type: "Feature",
                  geometry: { type: "Point", coordinates: pFast },
                  properties: { color: "#2878C8" },
                },
                {
                  type: "Feature",
                  geometry: { type: "Point", coordinates: pSafe },
                  properties: { color: "#159A80" },
                },
              ],
            });
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      routePopupRef.current?.remove();
      routePopupRef.current = null;
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
  }, [datasets]);

  // Switch basemap cleanly when Light / Dark mode toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeStyleRef.current === theme) return;
    activeStyleRef.current = theme;
    loadedRef.current = false;
    map.setStyle(theme === "dark" ? DARK_STYLE : LIGHT_STYLE);
  }, [theme]);

  // 2. Sync route geometries & danger callouts + cinematic flyTo on journey change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleVersion === 0) return;
    // Start a fresh synchronized walker cycle when switching journeys or reloading style
    walkAnimStartRef.current = performance.now();

    const fastSrc = map.getSource("fastest-route") as maplibregl.GeoJSONSource | undefined;
    const visibleFastCount =
      demoRouteReveal < 1
        ? Math.max(1, Math.ceil(fastestAnalysis.segments.length * demoRouteReveal))
        : fastestAnalysis.segments.length;
    fastSrc?.setData({
      type: "FeatureCollection",
      features: fastestAnalysis.segments.slice(0, visibleFastCount).map((s) => ({
        type: "Feature" as const,
        geometry: { type: "LineString" as const, coordinates: s.coordinates },
        properties: { ...describeSegment(s, "fastest") },
      })),
    });

    const dangerSrc = map.getSource("fastest-danger") as maplibregl.GeoJSONSource | undefined;
    dangerSrc?.setData({
      type: "FeatureCollection",
      features: fastestAnalysis.segments
        .filter((s) => s.lighting < 35 || s.risk > 55 || s.isBlocked)
        .map((s) => ({
          type: "Feature" as const,
          geometry: { type: "LineString" as const, coordinates: s.coordinates },
          properties: { ...describeSegment(s, "fastest-danger") },
        })),
    });

    const safeSrc = map.getSource("safest-segments") as maplibregl.GeoJSONSource | undefined;
    const visibleSafeCount =
      demoRouteReveal < 1
        ? Math.max(1, Math.ceil(safestAnalysis.segments.length * demoRouteReveal))
        : safestAnalysis.segments.length;
    safeSrc?.setData({
      type: "FeatureCollection",
      features: safestAnalysis.segments.slice(0, visibleSafeCount).map((s) => ({
        type: "Feature" as const,
        geometry: { type: "LineString" as const, coordinates: s.coordinates },
        properties: { ...describeSegment(s, "safest") },
      })),
    });
  }, [styleVersion, journey, fastestAnalysis, safestAnalysis, demoRouteReveal]);

  // 3. Cinematic flyTo when journey changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || demoActive) return;
    walkAnimStartRef.current = performance.now();
    const allCoords = [...journey.fastest.coordinates, ...journey.safest.coordinates];
    if (allCoords.length === 0) return;
    const bounds = allCoords.reduce(
      (b, c) => b.extend(c),
      new maplibregl.LngLatBounds(allCoords[0]!, allCoords[0]!),
    );
    map.fitBounds(bounds, {
      padding: { top: 140, bottom: 260, left: 48, right: 48 },
      pitch: 55,
      bearing: 0,
      duration: 1300,
      maxZoom: 15.2,
    });
  }, [journey.id, demoActive]);

  // 4. Fly to a specific spot when user taps "What you avoided"
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToSpot) return;
    map.flyTo({
      center: flyToSpot.coords,
      zoom: flyToSpot.zoom ?? 16.3,
      pitch: 60,
      duration: 1100,
      essential: true,
    });
  }, [flyToSpot]);

  // 5. Street lights intensity + layer toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleVersion === 0) return;

    const setVis = (id: string, visible: boolean) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
      }
    };
    setVis("street-lights-heat", layers.streetLights);
    setVis("crime-heat", layers.crimeHotspots);
    setVis("phone-snatch-circles", layers.phoneSnatches);
    setVis("bike-theft-circles", layers.bikeTheft);
    setVis("loud-roads-circles", layers.loudRoads);
    setVis("steps-circles", layers.steps);

    if (map.getLayer("street-lights-heat")) {
      const isDark = theme === "dark";
      map.setPaintProperty(
        "street-lights-heat",
        "heatmap-intensity",
        isDark ? 0.45 + nightIntensity * 0.95 : 0.3 + nightIntensity * 0.55,
      );
      map.setPaintProperty(
        "street-lights-heat",
        "heatmap-opacity",
        isDark ? 0.35 + nightIntensity * 0.55 : 0.22 + nightIntensity * 0.35,
      );
    }
  }, [styleVersion, layers, nightIntensity, theme]);

  // 6. Blocked streets highlight
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleVersion === 0) return;
    const src = map.getSource("blocked-lights") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const set = new Set(blockedStreets.map((s) => s.toLowerCase()));
    src.setData({
      type: "FeatureCollection",
      features:
        set.size === 0
          ? []
          : datasets.streetLights.features.filter((f) => set.has(f.properties.street.toLowerCase())),
    });
  }, [styleVersion, blockedStreets, datasets.streetLights]);

  // 7. Safe Haven & Police Station HTML markers (re-evaluated with selectedDate)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const mk of havenMarkersRef.current) mk.remove();
    havenMarkersRef.current = [];

    if (layers.safeHavens !== "off") {
      for (const h of datasets.safeHavens.features) {
        const open = isOpen(h.properties.opening_hours, selectedDate);
        if (layers.safeHavens === "open" && !open) continue;

        const el = document.createElement("button");
        el.type = "button";
        el.setAttribute("aria-label", h.properties.name);
        const isDemoTarget = demoTargetHavenId === h.properties.id;
        el.className = isDemoTarget
          ? "relative flex h-11 w-11 items-center justify-center cursor-pointer"
          : "relative flex h-7 w-7 items-center justify-center cursor-pointer";
        if (open) {
          el.innerHTML = `
            <span class="animate-haven-ripple absolute inset-0 rounded-full bg-[#43C88B]/55"></span>
            <span class="relative flex ${isDemoTarget ? "h-8 w-8" : "h-6 w-6"} items-center justify-center rounded-full bg-[#159A80] border-2 border-white text-white shadow-md">
              <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                <path d="M12 3 3 10.5h2.5V20h13v-9.5H21L12 3zm0 13.8-2.6-2.4a1.8 1.8 0 0 1 2.6-2.5 1.8 1.8 0 0 1 2.6 2.5L12 16.8z"/>
              </svg>
            </span>
          `;
        } else {
          el.innerHTML = `
            <span class="relative flex h-5 w-5 items-center justify-center rounded-full bg-[#64748B]/90 border border-white/90 text-white shadow-sm">
              <svg viewBox="0 0 24 24" class="h-3 w-3" fill="currentColor" aria-hidden="true">
                <path d="M12 3 3 10.5h2.5V20h13v-9.5H21L12 3z"/>
              </svg>
            </span>
          `;
        }

        const status = getOpenStatusLabel(h.properties.opening_hours, selectedDate);
        const popup = new maplibregl.Popup({ offset: 14, closeButton: false }).setHTML(`
          <div style="font-size:12px;line-height:1.35;max-width:210px">
            <div style="font-weight:700;margin-bottom:2px">${h.properties.name}</div>
            <div style="color:${open ? "#159A80" : "#64748B"};font-weight:600;margin-bottom:3px">${status}</div>
            <div style="opacity:0.75;font-size:11px">${h.properties.address}</div>
          </div>
        `);

        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onSelectHaven(h.properties.id);
        });

        const mk = new maplibregl.Marker({ element: el })
          .setLngLat(h.geometry.coordinates)
          .setPopup(popup)
          .addTo(map);
        havenMarkersRef.current.push(mk);
      }
    }

    for (const mk of policeMarkersRef.current) mk.remove();
    policeMarkersRef.current = [];
    if (layers.policeStations) {
      for (const p of datasets.policeStations.features) {
        const el = document.createElement("button");
        el.type = "button";
        el.setAttribute("aria-label", p.properties.name);
        el.className =
          "flex h-7 w-7 items-center justify-center rounded-full bg-[#2878C8] border-2 border-white text-white shadow-md cursor-pointer";
        el.innerHTML = `
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 2.5 4.5 5.5v5.8c0 4.9 3.2 9.1 7.5 10.2 4.3-1.1 7.5-5.3 7.5-10.2V5.5L12 2.5z" fill="currentColor" fill-opacity="0.22"/>
            <path d="m12 7.8 1.1 2.2 2.4.3-1.8 1.7.4 2.4L12 13.2l-2.1 1.2.4-2.4-1.8-1.7 2.4-.3L12 7.8z" fill="currentColor" stroke="none"/>
          </svg>
        `;
        const status = getOpenStatusLabel(p.properties.opening_hours, selectedDate);
        const popup = new maplibregl.Popup({ offset: 14, closeButton: false }).setHTML(`
          <div style="font-size:12px;line-height:1.35;max-width:210px">
            <div style="font-weight:700;margin-bottom:2px">${p.properties.name}</div>
            <div style="color:#2878C8;font-weight:600;margin-bottom:3px">${status}</div>
            <div style="opacity:0.75;font-size:11px">${p.properties.address}</div>
          </div>
        `);
        const mk = new maplibregl.Marker({ element: el })
          .setLngLat(p.geometry.coordinates)
          .setPopup(popup)
          .addTo(map);
        policeMarkersRef.current.push(mk);
      }
    }
  }, [datasets, selectedDate, layers.safeHavens, layers.policeStations, onSelectHaven, demoTargetHavenId]);

  // 8. Active Safe Haven / "I feel followed" glowing guidance route
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleVersion === 0) return;
    const src = map.getSource("guidance-route") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    if (!guidance) {
      src.setData({ type: "FeatureCollection", features: [] });
      return;
    }

    src.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "LineString", coordinates: guidance.coordinates },
          properties: {},
        },
      ],
    });

    // Red -> Emerald transition when "I feel followed" triggers
    if (guidance.mode === "followed") {
      map.setPaintProperty("guidance-glow", "line-color", "#DC2626");
      map.setPaintProperty("guidance-core", "line-color", "#FCA5A5");
      setTimeout(() => {
        if (mapRef.current?.getLayer("guidance-glow")) {
          mapRef.current.setPaintProperty("guidance-glow", "line-color", "#159A80");
          mapRef.current.setPaintProperty("guidance-core", "line-color", "#43C88B");
        }
      }, 650);
    } else {
      map.setPaintProperty("guidance-glow", "line-color", "#159A80");
      map.setPaintProperty("guidance-core", "line-color", "#43C88B");
    }

    if (!demoActive) {
      const bounds = guidance.coordinates.reduce(
        (b, c) => b.extend(c),
        new maplibregl.LngLatBounds(guidance.coordinates[0]!, guidance.coordinates[0]!),
      );
      map.fitBounds(bounds, {
        padding: { top: 150, bottom: 260, left: 60, right: 60 },
        pitch: 58,
        duration: 950,
        maxZoom: 16,
      });
    }
  }, [styleVersion, guidance, demoActive]);

  // 9. Highlight recommended route when community reports switch the recommendation
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleVersion === 0) return;
    if (!map.getLayer("fastest-dash") || !map.getLayer("safest-core")) return;
    if (recommendedRouteKey === "fastest") {
      map.setPaintProperty("fastest-dash", "line-color", "#159A80");
      map.setPaintProperty("fastest-dash", "line-width", 5.5);
      map.setPaintProperty("fastest-dash", "line-opacity", 0.96);
      map.setPaintProperty("safest-core", "line-opacity", 0.45);
      map.setPaintProperty("safest-glow", "line-opacity", 0.12);
    } else {
      map.setPaintProperty("fastest-dash", "line-color", "#2878C8");
      map.setPaintProperty("fastest-dash", "line-width", 4);
      map.setPaintProperty("fastest-dash", "line-opacity", 0.88);
      map.setPaintProperty("safest-core", "line-opacity", 0.96);
      map.setPaintProperty("safest-glow", "line-opacity", 0.28);
    }
  }, [styleVersion, recommendedRouteKey]);

  // 10. Community Report markers (independently toggleable layer)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const mk of reportMarkersRef.current) mk.remove();
    reportMarkersRef.current = [];

    if (!layers.communityReports) return;
    const nowMs = Date.now();

    for (const rep of communityReports) {
      const status = computeReportStatus(rep, nowMs);
      const isUrgent = rep.severity === "urgent" || status === "conflicting";
      const isResolved = status === "resolved" || status === "expired";
      const isSelected = rep.id === selectedReportId;
      const bg = isResolved
        ? "#64748B"
        : isUrgent
          ? "#DC2626"
          : rep.duration === "temporary" || rep.group === "physical_accessibility"
            ? "#D97706"
            : "#2878C8";
      const meta = getCategoryMeta(rep.category);

      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `Community report: ${meta.label} on ${rep.streetName}`);
      el.className = "relative flex h-7 w-7 items-center justify-center cursor-pointer";
      el.innerHTML = `
        ${isSelected ? `<span class="animate-haven-ripple absolute inset-0 rounded-full" style="background:${bg}55"></span>` : ""}
        <span class="relative flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-white shadow-md" style="background:${bg}">
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 9v4"/>
            <path d="M12 17h.01"/>
            <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>
          </svg>
        </span>
      `;
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onSelectReportRef.current?.(rep.id);
      });
      const mk = new maplibregl.Marker({ element: el }).setLngLat(rep.coordinates).addTo(map);
      reportMarkersRef.current.push(mk);
    }
  }, [communityReports, layers.communityReports, selectedReportId]);

  // 11. Draft report pin while choosing a location on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    draftMarkerRef.current?.remove();
    draftMarkerRef.current = null;

    if (!reportPickMode || !draftReportCoords) return;
    const el = document.createElement("div");
    el.className = "relative flex h-8 w-8 items-center justify-center";
    el.innerHTML = `
      <span class="animate-haven-ripple absolute inset-0 rounded-full bg-[#2878C8]/45"></span>
      <span class="relative flex h-6 w-6 items-center justify-center rounded-full bg-[#2878C8] border-2 border-white text-white shadow-lg text-[11px] font-bold">+</span>
    `;
    draftMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat(draftReportCoords)
      .addTo(map);
  }, [reportPickMode, draftReportCoords]);

  // 12. Disable/enable user map interactions while scripted demo runs
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handlers = [
      map.dragPan,
      map.scrollZoom,
      map.boxZoom,
      map.dragRotate,
      map.keyboard,
      map.doubleClickZoom,
      map.touchZoomRotate,
    ];
    for (const h of handlers) {
      if (demoActive) h.disable();
      else h.enable();
    }
  }, [demoActive, styleVersion]);

  // 13. Demo camera choreography (ease-in-out)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleVersion === 0 || !demoCamera) return;
    const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

    if (demoCamera.mode === "fit-journey") {
      const allCoords = [...journey.fastest.coordinates, ...journey.safest.coordinates];
      if (allCoords.length === 0) return;
      const bounds = allCoords.reduce(
        (b, c) => b.extend(c),
        new maplibregl.LngLatBounds(allCoords[0]!, allCoords[0]!),
      );
      map.fitBounds(bounds, {
        padding: { top: 130, bottom: 220, left: 48, right: 48 },
        pitch: 55,
        bearing: -14,
        duration: 1400,
        maxZoom: 15.1,
        easing: easeInOut,
      });
    } else if (demoCamera.mode === "spot" && demoCamera.center) {
      map.flyTo({
        center: demoCamera.center,
        zoom: demoCamera.zoom ?? 16.4,
        pitch: demoCamera.pitch ?? 60,
        bearing: demoCamera.bearing ?? -12,
        duration: 1200,
        easing: easeInOut,
        essential: true,
      });
    } else if ((demoCamera.mode === "orbit" || demoCamera.mode === "outro") && demoCamera.center) {
      map.jumpTo({
        center: demoCamera.center,
        zoom: demoCamera.zoom ?? 13.3,
        pitch: demoCamera.pitch ?? 55,
        bearing: demoCamera.bearing ?? -14,
      });
    } else if (demoCamera.mode === "chase" && demoCamera.center) {
      map.easeTo({
        center: demoCamera.center,
        zoom: demoCamera.zoom ?? 16.5,
        pitch: demoCamera.pitch ?? 60,
        bearing: demoCamera.bearing ?? 0,
        duration: 280,
        easing: easeInOut,
      });
    }
  }, [demoCamera, styleVersion, journey]);

  // 14. Demo Scene 4 highlighted hazard segment
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleVersion === 0) return;
    const src = map.getSource("demo-highlight-segment") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: "FeatureCollection",
      features:
        demoHighlightCoords && demoHighlightCoords.length >= 2
          ? [
              {
                type: "Feature",
                geometry: { type: "LineString", coordinates: demoHighlightCoords },
                properties: {},
              },
            ]
          : [],
    });
  }, [demoHighlightCoords, styleVersion]);

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 h-full w-full ${blockStreetMode || reportPickMode ? "cursor-crosshair" : ""}`}
      aria-label="CamZen Camden interactive night safety map"
    />
  );
}