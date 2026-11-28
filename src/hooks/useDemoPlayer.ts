import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SpatialIndices } from "@/context/DataProvider";
import { DEMO_SCENES, DEMO_TOTAL_MS } from "@/lib/demoConfig";
import type {
  DemoArrivalHaven,
  DemoCameraDirective,
  DemoHighlightSpot,
  DemoTapEvent,
  DemoWalkerState,
  DemoWalkReassurance,
} from "@/lib/demoConfig";
import { bearingDeg, distM, pointAlongLine } from "@/lib/geo";
import { getOpenUntilLabel, sliderMinutesToDate } from "@/lib/openingHours";
import { computeFollowedForwardReroute } from "@/lib/routeScoring";
import demoHavenRoute from "@/data/demoHavenRoute.json";
import type {
  ActiveGuidance,
  CamdenDatasets,
  DangerCallout,
  Journey,
  LngLat,
  LayerVisibility,
  ProfilePrefs,
  RouteAnalysis,
} from "@/types/safestride";

interface AppStateSnapshot {
  journeyId: string;
  timeOffsetMin: number;
  layers: LayerVisibility;
  prefs: ProfilePrefs;
  activePanel: "layers" | "profile" | "share" | null;
  guidance: ActiveGuidance | null;
}

interface UseDemoPlayerArgs {
  ready: boolean;
  datasets: CamdenDatasets | null;
  spatial: SpatialIndices | null;
  journeys: Journey[];
  journey: Journey;
  fastestAnalysis: RouteAnalysis | null;
  safestAnalysis: RouteAnalysis | null;
  timeOffsetMin: number;
  layers: LayerVisibility;
  prefs: ProfilePrefs;
  activePanel: "layers" | "profile" | "share" | null;
  guidance: ActiveGuidance | null;
  setJourneyId: (id: string) => void;
  setTimeOffsetMin: (min: number) => void;
  setLayers: (next: LayerVisibility) => void;
  setPrefs: (next: ProfilePrefs) => void;
  setActivePanel: (panel: "layers" | "profile" | "share" | null) => void;
  setGuidance: (g: ActiveGuidance | null) => void;
  setBlockStreetMode: (v: boolean) => void;
}

const BASE_DEMO_LAYERS: LayerVisibility = {
  safeHavens: "all",
  policeStations: true,
  streetLights: true,
  crimeHotspots: true,
  phoneSnatches: false,
  bikeTheft: false,
  loudRoads: false,
  steps: false,
  communityReports: true,
};

export function useDemoPlayer(args: UseDemoPlayerArgs) {
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [sceneElapsedMs, setSceneElapsedMs] = useState(0);

  const [camera, setCamera] = useState<DemoCameraDirective | null>(null);
  const [walker, setWalker] = useState<DemoWalkerState | null>(null);
  const [routeReveal, setRouteReveal] = useState<number>(1);
  const [highlightSpot, setHighlightSpot] = useState<DemoHighlightSpot | null>(null);
  const [avoidedList, setAvoidedList] = useState<DangerCallout[] | null>(null);
  const [tapEvent, setTapEvent] = useState<DemoTapEvent | null>(null);
  const [redVignette, setRedVignette] = useState(false);
  const [pulseFollowed, setPulseFollowed] = useState(false);
  const [walkReassurance, setWalkReassurance] = useState<DemoWalkReassurance | null>(null);
  const [arrivalHaven, setArrivalHaven] = useState<DemoArrivalHaven | null>(null);
  const [sheetMode, setSheetMode] = useState<"expanded" | "collapsed" | null>(null);
  const [highlightHeadline, setHighlightHeadline] = useState(false);
  const [targetHavenId, setTargetHavenId] = useState<string | null>(null);

  const snapshotRef = useRef<AppStateSnapshot | null>(null);
  const firedRef = useRef<Set<string>>(new Set());
  const seqRef = useRef(0);
  const followedGuidanceRef = useRef<ActiveGuidance | null>(null);
  const autoStartedRef = useRef(false);

  // Keep latest mutable args in a ref for the RAF loop
  const argsRef = useRef(args);
  argsRef.current = args;

  const emitTap = useCallback((target: string) => {
    seqRef.current += 1;
    setTapEvent({ target, seq: seqRef.current });
  }, []);

  const emitCamera = useCallback((directive: Omit<DemoCameraDirective, "seq">) => {
    seqRef.current += 1;
    setCamera({ ...directive, seq: seqRef.current });
  }, []);

  const resetTransientOverlays = useCallback(() => {
    setWalker(null);
    setRouteReveal(1);
    setHighlightSpot(null);
    setAvoidedList(null);
    setRedVignette(false);
    setPulseFollowed(false);
    setWalkReassurance(null);
    setArrivalHaven(null);
    setSheetMode(null);
    setHighlightHeadline(false);
    setTargetHavenId(null);
  }, []);

  const start = useCallback(() => {
    const a = argsRef.current;
    if (!a.ready) return;
    if (!snapshotRef.current) {
      snapshotRef.current = {
        journeyId: a.journey.id,
        timeOffsetMin: a.timeOffsetMin,
        layers: { ...a.layers },
        prefs: { ...a.prefs, blockedStreets: [...a.prefs.blockedStreets] },
        activePanel: a.activePanel,
        guidance: a.guidance,
      };
    }
    a.setBlockStreetMode(false);
    a.setGuidance(null);
    a.setActivePanel(null);
    a.setLayers(BASE_DEMO_LAYERS);
    a.setTimeOffsetMin(0);
    firedRef.current.clear();
    followedGuidanceRef.current = null;
    resetTransientOverlays();
    setSceneIndex(0);
    setSceneElapsedMs(0);
    setPaused(false);
    setActive(true);
  }, [resetTransientOverlays]);

  const exit = useCallback(() => {
    const a = argsRef.current;
    setActive(false);
    setPaused(false);
    resetTransientOverlays();
    setCamera(null);
    firedRef.current.clear();
    followedGuidanceRef.current = null;
    const snap = snapshotRef.current;
    if (snap) {
      a.setJourneyId(snap.journeyId);
      a.setTimeOffsetMin(snap.timeOffsetMin);
      a.setLayers(snap.layers);
      a.setPrefs(snap.prefs);
      a.setActivePanel(snap.activePanel);
      a.setGuidance(snap.guidance);
      snapshotRef.current = null;
    }
  }, [resetTransientOverlays]);

  const nextScene = useCallback(() => {
    setSceneIndex((prev) => {
      if (prev >= DEMO_SCENES.length - 1) return prev;
      firedRef.current.clear();
      setSceneElapsedMs(0);
      return prev + 1;
    });
  }, []);

  const togglePause = useCallback(() => setPaused((p) => !p), []);

  // Auto-start when ?demo=1 is in URL
  useEffect(() => {
    if (!args.ready || autoStartedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") {
      autoStartedRef.current = true;
      start();
    }
  }, [args.ready, start]);

  // Esc key exits demo cleanly
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") exit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, exit]);

  // Advance clock with requestAnimationFrame
  useEffect(() => {
    if (!active || paused) return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      setSceneElapsedMs((prev) => {
        const scene = DEMO_SCENES[sceneIndex];
        if (!scene) return prev;
        const next = prev + dt;
        if (next >= scene.durationMs) {
          if (sceneIndex < DEMO_SCENES.length - 1) {
            firedRef.current.clear();
            setSceneIndex((idx) => idx + 1);
            return 0;
          }
          // Hold the final zoomed-out frame once finished
          return scene.durationMs;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active, paused, sceneIndex]);

  // Pick 3 distinct real callouts (snatch, dark, steps) for Scene 4
  const scene4Callouts = useMemo<DangerCallout[]>(() => {
    const all = args.fastestAnalysis?.callouts ?? [];
    const pick: DangerCallout[] = [];
    for (const kind of ["snatch", "dark", "steps"] as const) {
      const found = all.find((c) => c.kind === kind && !pick.includes(c));
      if (found) pick.push(found);
    }
    for (const c of all) {
      if (pick.length >= 3) break;
      if (!pick.includes(c)) pick.push(c);
    }
    return pick;
  }, [args.fastestAnalysis]);

  // Execute scene choreography whenever sceneIndex / sceneElapsedMs advances
  useEffect(() => {
    if (!active) return;
    const a = argsRef.current;
    const scene = DEMO_SCENES[sceneIndex];
    if (!scene) return;
    const t = sceneElapsedMs;
    const p = Math.min(1, t / scene.durationMs);
    const once = (key: string, fn: () => void) => {
      if (firedRef.current.has(key)) return;
      firedRef.current.add(key);
      fn();
    };

    if (scene.id === "set-scene") {
      once("s1-init", () => {
        a.setActivePanel(null);
        a.setGuidance(null);
        a.setLayers(BASE_DEMO_LAYERS);
        setSheetMode("collapsed");
        setHighlightSpot(null);
        setWalkReassurance(null);
        setArrivalHaven(null);
        setWalker(null);
        setRouteReveal(1);
      });
      // Animate time slider smoothly from 18:00 (0) to 23:00 (300)
      const minutes = Math.round(Math.min(1, p / 0.85) * 300);
      if (minutes !== a.timeOffsetMin) a.setTimeOffsetMin(minutes);
      emitCamera({
        mode: "orbit",
        center: [-0.138, 51.535],
        zoom: 13.3,
        pitch: 55,
        bearing: -24 + p * 28,
      });
    } else if (scene.id === "pick-journey") {
      once("s3-init", () => {
        a.setActivePanel(null);
        a.setTimeOffsetMin(300);
        setSheetMode("collapsed");
        setRouteReveal(0.02);
      });
      if (t >= 450) {
        once("s3-tap", () => {
          emitTap("journey-kx-camden");
          a.setJourneyId("kx-camden");
          emitCamera({ mode: "fit-journey" });
        });
      }
      if (t >= 700) {
        const drawP = Math.min(1, (t - 700) / 3600);
        setRouteReveal(drawP);
      }
    } else if (scene.id === "fast-route-risks") {
      once("s4-init", () => {
        a.setJourneyId("kx-camden");
        setRouteReveal(1);
        setSheetMode("collapsed");
        setHighlightHeadline(false);
        a.setLayers({ ...BASE_DEMO_LAYERS, phoneSnatches: true, steps: true });
      });
      // One list card of everything avoided, shown for a few seconds while the camera visits each spot
      if (t >= 400 && scene4Callouts.length > 0) once("s4-list", () => setAvoidedList(scene4Callouts));
      if (t >= 5400) once("s4-list-hide", () => setAvoidedList(null));
      const count = scene4Callouts.length;
      if (t >= 400 && count > 0) {
        const slotMs = (scene.durationMs - 600) / count;
        const idx = Math.min(count - 1, Math.floor((t - 400) / slotMs));
        const callout = scene4Callouts[idx];
        if (callout) {
          once(`s4-spot-${idx}`, () => {
            const seg = a.fastestAnalysis?.segments.find(
              (s) => distM(s.midpoint, callout.coords) < 35,
            );
            setHighlightSpot({
              callout,
              segmentCoords: seg?.coordinates ?? [callout.coords, callout.coords],
            });
            emitCamera({
              mode: "spot",
              center: callout.coords,
              zoom: 16.4,
              pitch: 60,
              bearing: -10 + idx * 18,
            });
          });
        }
      }
    } else if (scene.id === "start-walking") {
      once("s5-init", () => {
        a.setLayers(BASE_DEMO_LAYERS);
        setHighlightSpot(null);
        setAvoidedList(null);
        setHighlightHeadline(false);
        setSheetMode("collapsed");
        a.setGuidance(null);
      });
      const coords = a.journey.safest.coordinates;
      const frac = 0.02 + p * 0.38; // Walk from 2% to 40%
      const pos = pointAlongLine(coords, frac);
      const ahead = pointAlongLine(coords, Math.min(1, frac + 0.04));
      const brg = bearingDeg(pos, ahead);
      setWalker({ coords: pos, bearing: brg, color: "#2DD4BF" });
      emitCamera({ mode: "chase", center: pos, zoom: 16.5, pitch: 60, bearing: brg });

      const remainingM = Math.max(80, Math.round(a.journey.safest.distanceM * (1 - frac)));
      setWalkReassurance({
        minsRemaining: Math.max(1, Math.ceil(remainingM / 80)),
      });
    } else if (scene.id === "feel-followed") {
      const coords = a.journey.safest.coordinates;
      const origin = pointAlongLine(coords, 0.4);
      const ahead = pointAlongLine(coords, 0.44);
      const travelBrg = bearingDeg(origin, ahead);

      once("s6-pause", () => {
        setWalkReassurance(null);
        setWalker({ coords: origin, bearing: travelBrg, color: "#2DD4BF", paused: true });
      });

      if (t >= 900) {
        once("s6-tap-followed", () => {
          setPulseFollowed(true);
          emitTap("feel-followed");
        });
      }

      if (t >= 1650) {
        once("s6-reroute", () => {
          setRedVignette(true);
          setTimeout(() => setRedVignette(false), 950);
          if (a.datasets && a.spatial) {
            const computed = computeFollowedForwardReroute(
              origin,
              travelBrg,
              a.datasets,
              a.spatial,
              sliderMinutesToDate(300),
            );
            // Walk the cached street route (scripts/cacheDemoHavenRoute.ts) instead of the straight-ish light-hop path
            const g =
              computed.targetId === demoHavenRoute.havenId
                ? {
                    ...computed,
                    coordinates: demoHavenRoute.coordinates as LngLat[],
                    distanceM: demoHavenRoute.distanceM,
                  }
                : computed;
            followedGuidanceRef.current = g;
            a.setGuidance(g);
            if (g.targetId) setTargetHavenId(g.targetId);
          }
          setPulseFollowed(false);
        });
      }

      // Walk along reroute path from t=2200ms to t=7600ms
      const g = followedGuidanceRef.current;
      if (g && t >= 2200) {
        const walkP = Math.min(1, (t - 2200) / 4200);
        const pos = pointAlongLine(g.coordinates, walkP);
        const nextPos = pointAlongLine(g.coordinates, Math.min(1, walkP + 0.06));
        const brg = walkP < 0.96 ? bearingDeg(pos, nextPos) : travelBrg;
        setWalker({ coords: pos, bearing: brg, color: "#2DD4BF" });
        emitCamera({ mode: "chase", center: pos, zoom: 16.4, pitch: 60, bearing: brg });
      }

      // Arrival card at t >= 6400ms
      if (g && t >= 6400) {
        once("s6-arrive", () => {
          setArrivalHaven({
            ...(g.targetId ? { id: g.targetId } : {}),
            openUntil: getOpenUntilLabel(g.openingHours, sliderMinutesToDate(300)),
          });
        });
      }
    } else if (scene.id === "outro") {
      once("s8-init", () => {
        setArrivalHaven(null);
        a.setActivePanel(null);
        a.setGuidance(null);
        setWalker(null);
        setTargetHavenId(null);
        setSheetMode("collapsed");
      });
      emitCamera({
        mode: "outro",
        center: [-0.138, 51.535],
        zoom: 13.2,
        pitch: 55,
        bearing: -18 + p * 24,
      });
    }
  }, [active, sceneIndex, sceneElapsedMs, scene4Callouts, emitTap, emitCamera]);

  const totalElapsedMs = useMemo(() => {
    let sum = 0;
    for (let i = 0; i < sceneIndex; i++) sum += DEMO_SCENES[i]?.durationMs ?? 0;
    return sum + sceneElapsedMs;
  }, [sceneIndex, sceneElapsedMs]);

  const currentScene = DEMO_SCENES[sceneIndex];

  return {
    active,
    paused,
    sceneIndex,
    totalScenes: DEMO_SCENES.length,
    progress: DEMO_TOTAL_MS > 0 ? totalElapsedMs / DEMO_TOTAL_MS : 0,
    caption: currentScene?.caption ?? "",
    camera,
    walker,
    routeReveal,
    highlightSpot,
    avoidedList,
    tapEvent,
    redVignette,
    pulseFollowed,
    walkReassurance,
    arrivalHaven,
    sheetMode,
    highlightHeadline,
    targetHavenId,
    start,
    replay: start,
    exit,
    nextScene,
    togglePause,
  };
}