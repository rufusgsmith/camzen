import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_SCENES, DEMO_TOTAL_MS } from "@/lib/demoConfig";
import {
  getOpenStatusLabel,
  getOpenUntilLabel,
  isOpen,
  sliderMinutesToDate,
} from "@/lib/openingHours";
import type { PointCollection, SafeHavenProps } from "@/types/safestride";

describe("SafeStride Camden opening_hours", () => {
  it("handles 24/7, overnight spans past midnight, and day ranges", () => {
    expect(isOpen("24/7", new Date(2026, 10, 28, 3, 0))).toBe(true);
    // Friday 23:00 -> Worlds End Underworld (Fr-Sa 12:00-01:00) is open
    expect(isOpen("Mo-Th 12:00-23:00; Fr-Sa 12:00-01:00; Su 12:00-23:30", new Date(2026, 10, 27, 23, 0))).toBe(true);
    // Saturday 00:30 -> still open from Friday's overnight span
    expect(isOpen("Mo-Th 12:00-23:00; Fr-Sa 12:00-01:00; Su 12:00-23:30", new Date(2026, 10, 28, 0, 30))).toBe(true);
    // Saturday 01:30 -> closed
    expect(isOpen("Mo-Th 12:00-23:00; Fr-Sa 12:00-01:00; Su 12:00-23:30", new Date(2026, 10, 28, 1, 30))).toBe(false);
    expect(getOpenStatusLabel("Mo-Fr 09:00-17:00", new Date(2026, 10, 27, 23, 0))).toBe("Closed — opens 09:00");
  });

  it("shows 3 of 17 real Camden Safe Havens open at 23:00 on Friday night", () => {
    const raw = readFileSync(resolve("public/data/safe-havens.geojson"), "utf-8");
    const havens = JSON.parse(raw) as PointCollection<SafeHavenProps>;
    expect(havens.features.length).toBe(17);

    const elevenPm = sliderMinutesToDate(300); // Fri 23:00
    const openAt11pm = havens.features.filter((h) => isOpen(h.properties.opening_hours, elevenPm));
    expect(openAt11pm.length).toBe(3);
  });

  it("formats real closing time with getOpenUntilLabel and keeps demo concise", () => {
    const elevenPm = sliderMinutesToDate(300);
    expect(
      getOpenUntilLabel("Mo-Th 12:00-23:00; Fr-Sa 12:00-01:00; Su 12:00-23:30", elevenPm),
    ).toBe("Open until 01:00");
    expect(getOpenUntilLabel("24/7", elevenPm)).toBe("Open 24/7");
    expect(DEMO_SCENES.length).toBe(6);
    expect(DEMO_TOTAL_MS).toBeGreaterThanOrEqual(30_000);
    expect(DEMO_TOTAL_MS).toBeLessThanOrEqual(45_000);
  });
});