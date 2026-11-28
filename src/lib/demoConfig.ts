import type { DangerCallout, LngLat } from "@/types/safestride";

export type DemoSceneId =
  | "set-scene"
  | "pick-journey"
  | "fast-route-risks"
  | "start-walking"
  | "feel-followed"
  | "outro";

export interface DemoSceneConfig {
  id: DemoSceneId;
  label: string;
  durationMs: number;
  caption: string;
}

/**
 * Single timing & caption config for the concise CamZen walkthrough (~38s total).
 * Adjust any scene's `durationMs` here to re-pace the demo.
 */
export const DEMO_SCENES: DemoSceneConfig[] = [
  {
    id: "set-scene",
    label: "After dark",
    durationMs: 4500,
    caption: "Walking home after dark? CamZen finds the safest way.",
  },
  {
    id: "pick-journey",
    label: "Compare routes",
    durationMs: 5000,
    caption: "Fastest route vs safest route.",
  },
  {
    id: "fast-route-risks",
    label: "What you avoided",
    durationMs: 8500,
    caption: "Your route avoids dark stretches and high-risk spots.",
  },
  {
    id: "start-walking",
    label: "Live guidance",
    durationMs: 6000,
    caption: "Stay on well-lit, busy streets.",
  },
  {
    id: "feel-followed",
    label: "I feel followed",
    durationMs: 8500,
    caption: "Feel unsafe? One tap guides you to an open Safe Haven.",
  },
  {
    id: "outro",
    label: "CamZen",
    durationMs: 6000,
    caption: "",
  },
];

export const DEMO_TOTAL_MS = DEMO_SCENES.reduce((sum, s) => sum + s.durationMs, 0);

export interface DemoCameraDirective {
  mode: "orbit" | "fit-journey" | "spot" | "chase" | "outro";
  center?: LngLat;
  zoom?: number;
  pitch?: number;
  bearing?: number;
  seq: number;
}

export interface DemoWalkerState {
  coords: LngLat;
  bearing: number;
  color: string;
  paused?: boolean;
}

export interface DemoWalkReassurance {
  minsRemaining: number;
}

export interface DemoArrivalHaven {
  id?: string;
  openUntil: string;
}

export interface DemoHighlightSpot {
  callout: DangerCallout;
  segmentCoords: LngLat[];
}

export interface DemoTapEvent {
  target: string;
  seq: number;
}