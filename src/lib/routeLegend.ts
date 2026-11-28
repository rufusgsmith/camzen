import type { ScoredSegment } from "@/types/safestride";

export type RouteKind = "safest" | "fastest" | "fastest-danger";

export interface LegendItem {
  id: string;
  label: string;
  short: string;
  detail: string;
  swatch: "solid-safe" | "solid-caution" | "solid-risk" | "dashed-urban" | "pulse-risk" | "solid-fresh";
}

export interface SymbolItem {
  id: string;
  label: string;
  detail: string;
  kind: "haven-open" | "haven-closed" | "police" | "lights" | "crime";
}

export interface SegmentFeatureProps {
  routeKind: RouteKind;
  color: string;
  statusLabel: string;
  streetName: string;
  reason: string;
  safety: number;
  lighting: number;
  lightCount: number;
  rawIncidents: number;
  theftPerson: number;
  nearestHavenM: number;
  isBlocked: boolean;
}

export const ROUTE_LEGEND_ITEMS: LegendItem[] = [
  {
    id: "safe",
    label: "Well-lit & safe",
    short: "Score 68–100",
    detail:
      "Recommended route segment with strong street lighting, lower crime density, or an open Safe Haven nearby.",
    swatch: "solid-safe",
  },
  {
    id: "caution",
    label: "Moderate caution",
    short: "Score 46–67",
    detail:
      "Part of the safest route where lighting is dimmer or nearby incidents are moderate — stay alert through this stretch.",
    swatch: "solid-caution",
  },
  {
    id: "risk",
    label: "Higher-risk stretch",
    short: "Score under 46",
    detail:
      "Lower-scoring stretch due to sparse street lighting, higher local incidents, or a street you marked to avoid.",
    swatch: "solid-risk",
  },
  {
    id: "fastest",
    label: "Fastest alternative",
    short: "Dashed blue",
    detail:
      "Shortest walking path shown for comparison. It saves minutes but can pass through quieter or dimmer side streets.",
    swatch: "dashed-urban",
  },
  {
    id: "fastest-danger",
    label: "Danger on fastest",
    short: "Pulsing red",
    detail:
      "Highlights dark stretches (under 35% lighting), crime hotspots, or blocked streets along the fastest route.",
    swatch: "pulse-risk",
  },
  {
    id: "guidance",
    label: "Safe Haven guidance",
    short: "Bright green",
    detail:
      "Active navigation line guiding you straight to the nearest open Safe Haven or a well-lit main road.",
    swatch: "solid-fresh",
  },
];

export const MAP_SYMBOL_ITEMS: SymbolItem[] = [
  {
    id: "haven-open",
    label: "Open Haven",
    detail: "Verified Camden Safe Haven open at the selected time — tap to inspect or navigate there.",
    kind: "haven-open",
  },
  {
    id: "haven-closed",
    label: "Closed Haven",
    detail: "Safe Haven venue currently closed at the selected time on the time slider.",
    kind: "haven-closed",
  },
  {
    id: "police",
    label: "Police station",
    detail: "Camden police station location with opening hours shown on tap.",
    kind: "police",
  },
  {
    id: "lights",
    label: "Street lights glow",
    detail: "Warm amber glow showing denser, brighter Camden street lighting.",
    kind: "lights",
  },
  {
    id: "crime",
    label: "Crime hotspot",
    detail: "Soft red heat area marking higher historical incident density.",
    kind: "crime",
  },
];

export function segmentColor(safety: number): string {
  if (safety >= 68) return "#159A80";
  if (safety >= 46) return "#D97706";
  return "#DC2626";
}

export function describeSegment(seg: ScoredSegment, routeKind: RouteKind): SegmentFeatureProps {
  const reasons: string[] = [];

  if (seg.isBlocked) {
    reasons.push("Marked as a street you want to avoid");
  }
  if (seg.lighting < 35) {
    reasons.push(`Dim street lighting (${seg.lighting}%)`);
  } else if (seg.lighting >= 70) {
    reasons.push(`Well-lit (${seg.lighting}% lighting)`);
  } else {
    reasons.push(`Moderate lighting (${seg.lighting}%)`);
  }

  if (seg.risk > 55) {
    reasons.push(`${seg.rawIncidents} nearby incidents`);
  } else if (seg.rawIncidents <= 4) {
    reasons.push("Low local incident density");
  }

  if (seg.theftPerson >= 8) {
    reasons.push(`${seg.theftPerson} phone snatches nearby`);
  }

  if (seg.nearestHavenM <= 250) {
    reasons.push(`Open Safe Haven ${seg.nearestHavenM}m away`);
  }

  if (routeKind === "fastest-danger") {
    return {
      routeKind,
      color: "#DC2626",
      statusLabel: "Fastest route · Danger stretch",
      streetName: seg.streetName,
      reason: reasons.slice(0, 3).join(" · "),
      safety: seg.safety,
      lighting: seg.lighting,
      lightCount: seg.lightCount,
      rawIncidents: seg.rawIncidents,
      theftPerson: seg.theftPerson,
      nearestHavenM: seg.nearestHavenM,
      isBlocked: seg.isBlocked,
    };
  }

  if (routeKind === "fastest") {
    return {
      routeKind,
      color: "#2878C8",
      statusLabel: "Fastest alternative route",
      streetName: seg.streetName,
      reason: reasons.slice(0, 3).join(" · "),
      safety: seg.safety,
      lighting: seg.lighting,
      lightCount: seg.lightCount,
      rawIncidents: seg.rawIncidents,
      theftPerson: seg.theftPerson,
      nearestHavenM: seg.nearestHavenM,
      isBlocked: seg.isBlocked,
    };
  }

  const color = segmentColor(seg.safety);
  const statusLabel =
    seg.safety >= 68
      ? "Safest route · Well-lit & safe"
      : seg.safety >= 46
        ? "Safest route · Moderate caution"
        : "Safest route · Higher caution";

  return {
    routeKind,
    color,
    statusLabel,
    streetName: seg.streetName,
    reason: reasons.slice(0, 3).join(" · "),
    safety: seg.safety,
    lighting: seg.lighting,
    lightCount: seg.lightCount,
    rawIncidents: seg.rawIncidents,
    theftPerson: seg.theftPerson,
    nearestHavenM: seg.nearestHavenM,
    isBlocked: seg.isBlocked,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildSegmentPopupHtml(props: SegmentFeatureProps): string {
  const havenText =
    props.nearestHavenM < 9000 ? `${Math.round(props.nearestHavenM)}m` : "None open";
  const swatchStyle =
    props.routeKind === "fastest"
      ? `width:18px;height:0;border-top:3px dashed ${props.color};display:inline-block;flex-shrink:0;`
      : `width:14px;height:4px;border-radius:999px;background:${props.color};display:inline-block;flex-shrink:0;`;

  return `
    <div style="font-size:12px;line-height:1.4;max-width:235px">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px">
        <span style="${swatchStyle}"></span>
        <span style="font-weight:700;color:${props.color}">${escapeHtml(props.statusLabel)}</span>
      </div>
      <div style="font-weight:600;margin-bottom:3px">${escapeHtml(props.streetName)}</div>
      <div style="opacity:0.82;font-size:11px;margin-bottom:6px">${escapeHtml(props.reason)}</div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px;font-size:11px;padding-top:5px;border-top:1px solid var(--surface-border)">
        <div><span style="opacity:0.65">Safety:</span> <strong>${Math.round(props.safety)}/100</strong></div>
        <div><span style="opacity:0.65">Lighting:</span> <strong>${Math.round(props.lighting)}%</strong></div>
        <div><span style="opacity:0.65">Incidents:</span> <strong>${Math.round(props.rawIncidents)}</strong></div>
        <div><span style="opacity:0.65">Haven:</span> <strong>${escapeHtml(havenText)}</strong></div>
      </div>
    </div>
  `;
}