import { describe, expect, it } from "vitest";
import { describeSegment, segmentColor } from "@/lib/routeLegend";
import type { ScoredSegment } from "@/types/safestride";

const baseSegment: ScoredSegment = {
  index: 0,
  coordinates: [
    [-0.135, 51.525],
    [-0.134, 51.526],
  ],
  midpoint: [-0.1345, 51.5255],
  lengthM: 60,
  lighting: 82,
  lightCount: 5,
  risk: 15,
  rawIncidents: 2,
  theftPerson: 0,
  havenProximity: 85,
  nearestHavenM: 140,
  noiseDb: 60,
  hasSteps: false,
  isBlocked: false,
  safety: 84,
  streetName: "Gower Street",
};

describe("routeLegend colour classification and explanations", () => {
  it("maps safety scores to emerald, amber, and red", () => {
    expect(segmentColor(80)).toBe("#159A80");
    expect(segmentColor(68)).toBe("#159A80");
    expect(segmentColor(67)).toBe("#D97706");
    expect(segmentColor(46)).toBe("#D97706");
    expect(segmentColor(45)).toBe("#DC2626");
  });

  it("explains why a safest segment is green, amber, or red", () => {
    const green = describeSegment(baseSegment, "safest");
    expect(green.color).toBe("#159A80");
    expect(green.statusLabel).toContain("Well-lit & safe");
    expect(green.reason).toContain("Well-lit (82% lighting)");
    expect(green.reason).toContain("Open Safe Haven 140m away");

    const amber = describeSegment({ ...baseSegment, safety: 55, lighting: 50, rawIncidents: 10 }, "safest");
    expect(amber.color).toBe("#D97706");
    expect(amber.statusLabel).toContain("Moderate caution");

    const danger = describeSegment(
      { ...baseSegment, safety: 30, lighting: 22, risk: 70, rawIncidents: 35, nearestHavenM: 900 },
      "fastest-danger",
    );
    expect(danger.color).toBe("#DC2626");
    expect(danger.statusLabel).toContain("Danger stretch");
    expect(danger.reason).toContain("Dim street lighting (22%)");
    expect(danger.reason).toContain("35 nearby incidents");
  });
});