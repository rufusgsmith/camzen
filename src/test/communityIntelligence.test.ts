import { describe, expect, it } from "vitest";
import {
  applyReportAction,
  computeReportStatus,
  DEFAULT_WEIGHTS,
  evaluateReportPenalty,
  mergeOrCreateReport,
  reassessRoutesWithReports,
} from "@/lib/communityIntelligence";
import type { CommunityReport, InterpretedReport } from "@/types/community";
import type { ProfilePrefs, RouteAnalysis, RouteVariant } from "@/types/safestride";

const BASE_PREFS: ProfilePrefs = {
  brightMainRoads: true,
  avoidCrime: true,
  avoidLoudRoads: false,
  stepFree: false,
  blockedStreets: [],
  onboardingDone: true,
  travelMode: "pedestrian",
  weights: { ...DEFAULT_WEIGHTS },
};

const BLOCKED_PAVEMENT_INTERPRETED: InterpretedReport = {
  category: "blocked_pavement",
  group: "physical_accessibility",
  conciseDescription: "Reported scaffolding narrowing pavement for wheelchairs.",
  affectedModes: ["wheelchair", "pedestrian"],
  accessibilityImplications: "May block wheelchair passage.",
  severity: "urgent",
  duration: "temporary",
  moderationStatus: "approved",
  aiPowered: true,
};

function makeMockRoute(coords: [number, number][]): RouteVariant {
  return { coordinates: coords, distanceM: 800, durationS: 600, steps: [] };
}

function makeMockAnalysis(avgSafety: number, hasSteps = false): RouteAnalysis {
  return {
    segments: [
      {
        index: 0,
        coordinates: [
          [-0.14, 51.53],
          [-0.14, 51.535],
        ],
        midpoint: [-0.14, 51.5325],
        lengthM: 50,
        lighting: 80,
        lightCount: 3,
        risk: 20,
        rawIncidents: 5,
        theftPerson: 1,
        havenProximity: 80,
        nearestHavenM: 120,
        noiseDb: 62,
        hasSteps,
        isBlocked: false,
        safety: avgSafety,
        streetName: "Camden High Street",
      },
    ],
    durationMin: 10,
    distanceM: 800,
    wellLitPct: 85,
    darkStretches: 0,
    crimeIncidents: 5,
    phoneSnatches: 1,
    openHavensNearby: 2,
    avgSafety,
    callouts: [],
  };
}

describe("CamZen community intelligence & route reassessment", () => {
  it("groups duplicate nearby reports into one issue and upgrades to community_corroborated", () => {
    const now = Date.now();
    const first = mergeOrCreateReport(
      [],
      {
        coordinates: [-0.1419, 51.5391],
        streetName: "Camden High Street",
        interpreted: BLOCKED_PAVEMENT_INTERPRETED,
      },
      now,
    );
    expect(first.merged).toBe(false);
    expect(first.affectedReport.status).toBe("unverified");
    expect(first.affectedReport.observations).toHaveLength(1);

    // Second report ~15m away, same category, 20 min later
    const second = mergeOrCreateReport(
      first.reports,
      {
        coordinates: [-0.14185, 51.5392],
        streetName: "Camden High Street",
        interpreted: BLOCKED_PAVEMENT_INTERPRETED,
      },
      now + 20 * 60_000,
    );
    expect(second.merged).toBe(true);
    expect(second.reports).toHaveLength(1);
    expect(second.affectedReport.confirmations).toBe(2);
    expect(second.affectedReport.observations).toHaveLength(2);
    expect(second.affectedReport.status).toBe("community_corroborated");
  });

  it("handles confirm, resolve, conflict flagging, and temporary expiry", () => {
    const now = Date.now();
    const { reports, affectedReport } = mergeOrCreateReport(
      [],
      {
        coordinates: [-0.1419, 51.5391],
        streetName: "Camden High Street",
        interpreted: BLOCKED_PAVEMENT_INTERPRETED,
      },
      now,
    );

    const flagged = applyReportAction(reports, affectedReport.id, "flag_incorrect", now + 1000);
    expect(flagged[0]?.status).toBe("conflicting");

    const resolved = applyReportAction(reports, affectedReport.id, "resolve", now + 2000);
    expect(resolved[0]?.status).toBe("resolved");

    // Expires after 48h temporary window
    const afterExpiry = computeReportStatus(affectedReport, now + 49 * 3600_000);
    expect(afterExpiry).toBe("expired");
  });

  it("applies personalised penalties and switches recommended route for wheelchair user via Turf.js", () => {
    const now = Date.now();
    const date = new Date("2026-11-28T23:00:00Z");
    const safestRoute = makeMockRoute([
      [-0.142, 51.535],
      [-0.142, 51.542],
    ]);
    const fastestRoute = makeMockRoute([
      [-0.136, 51.535],
      [-0.136, 51.542],
    ]);

    const report: CommunityReport = mergeOrCreateReport(
      [],
      {
        coordinates: [-0.142, 51.5385], // directly on safest route
        streetName: "Camden High Street",
        interpreted: BLOCKED_PAVEMENT_INTERPRETED,
      },
      now,
    ).affectedReport;

    const wheelchairPrefs: ProfilePrefs = {
      ...BASE_PREFS,
      travelMode: "wheelchair",
      stepFree: true,
    };

    const wheelchairPen = evaluateReportPenalty(report, wheelchairPrefs, date, now);
    const pedestrianPen = evaluateReportPenalty(report, BASE_PREFS, date, now);
    expect(wheelchairPen.penalty).toBeGreaterThan(pedestrianPen.penalty);

    // Alternative is step-free -> should switch to fastest
    const switched = reassessRoutesWithReports(
      fastestRoute,
      safestRoute,
      makeMockAnalysis(74, false),
      makeMockAnalysis(82, false),
      [report],
      wheelchairPrefs,
      date,
      now,
    );
    expect(switched.recommendedKey).toBe("fastest");
    expect(switched.switched).toBe(true);
    expect(switched.reason).toContain("Switched recommended route");

    // Alternative has steps -> must NOT silently override mandatory accessibility constraint
    const keptStepFree = reassessRoutesWithReports(
      fastestRoute,
      safestRoute,
      makeMockAnalysis(74, true),
      makeMockAnalysis(82, false),
      [report],
      wheelchairPrefs,
      date,
      now,
    );
    expect(keptStepFree.recommendedKey).toBe("safest");
    expect(keptStepFree.switched).toBe(false);
  });
});