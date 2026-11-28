import { describe, expect, it } from "vitest";
import { computeWalkerProgress } from "@/lib/geo";

describe("computeWalkerProgress", () => {
  it("lets the faster route finish before the slower route", () => {
    // UCL -> Camden Town: fastest 1615s, safest 1947s
    const { fastestT, safestT } = computeWalkerProgress(7500, 1615, 1947, 9000, 1200);
    expect(fastestT).toBe(1);
    expect(safestT).toBeLessThan(1);
  });

  it("keeps the faster walker at the destination until the slower walker finishes", () => {
    const midWait = computeWalkerProgress(8200, 1615, 1947, 9000, 1200);
    expect(midWait.fastestT).toBe(1);
    expect(midWait.safestT).toBeGreaterThan(0.85);
    expect(midWait.safestT).toBeLessThan(1);

    const bothDone = computeWalkerProgress(9100, 1615, 1947, 9000, 1200);
    expect(bothDone.fastestT).toBe(1);
    expect(bothDone.safestT).toBe(1);
  });

  it("starts the next cycle together only after both walkers have finished", () => {
    const { cycleMs } = computeWalkerProgress(0, 1615, 1947, 9000, 1200);
    expect(cycleMs).toBe(10200);

    // Right before cycle wraps, both are still at the end
    const beforeWrap = computeWalkerProgress(cycleMs - 50, 1615, 1947, 9000, 1200);
    expect(beforeWrap.fastestT).toBe(1);
    expect(beforeWrap.safestT).toBe(1);

    // Right after cycle wraps, both restart together from the start
    const afterWrap = computeWalkerProgress(cycleMs + 100, 1615, 1947, 9000, 1200);
    expect(afterWrap.fastestT).toBeGreaterThan(0);
    expect(afterWrap.fastestT).toBeLessThan(0.05);
    expect(afterWrap.safestT).toBeGreaterThan(0);
    expect(afterWrap.safestT).toBeLessThan(afterWrap.fastestT);
  });
});