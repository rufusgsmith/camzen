import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import type { RouteReassessment } from "@/types/community";
import type { DangerCallout, LngLat, RouteAnalysis } from "@/types/safestride";

interface ComparisonSheetProps {
  fastest: RouteAnalysis;
  safest: RouteAnalysis;
  onFlyToSpot: (coords: LngLat) => void;
  forceCollapsed?: boolean;
  reassessment?: RouteReassessment | null;
  onFinishJourney?: () => void;
  demoExpanded?: boolean | null;
  demoHighlightHeadline?: boolean;
}

export function ComparisonSheet({
  fastest,
  safest,
  onFlyToSpot,
  forceCollapsed = false,
  reassessment = null,
  onFinishJourney,
  demoExpanded = null,
  demoHighlightHeadline = false,
}: ComparisonSheetProps) {
  const [expanded, setExpanded] = useState(false);

  const isExpanded =
    demoExpanded !== null ? demoExpanded : !forceCollapsed && expanded;

  const timeDiff = Math.max(0, safest.durationMin - fastest.durationMin);
  const incidentDropPct =
    fastest.crimeIncidents > 0
      ? Math.max(0, Math.round(((fastest.crimeIncidents - safest.crimeIncidents) / fastest.crimeIncidents) * 100))
      : 0;

  const headline =
    reassessment?.switched
      ? `Recommended route updated · Alternative scores ${reassessment.fastestAdjustedScore}/100`
      : incidentDropPct > 0
      ? `+${timeDiff} minute${timeDiff === 1 ? "" : "s"}. ${incidentDropPct}% fewer reported incidents along the way.`
      : `+${timeDiff} minute${timeDiff === 1 ? "" : "s"}. ${safest.wellLitPct}% well-lit main roads all the way.`;

  const rows: { label: string; fast: string; safe: string; safeBetter?: boolean }[] = [
    {
      label: "Walking time",
      fast: `${fastest.durationMin} min`,
      safe: `${safest.durationMin} min (+${timeDiff} min)`,
    },
    {
      label: "Well-lit route",
      fast: `${fastest.wellLitPct}%`,
      safe: `${safest.wellLitPct}%`,
      safeBetter: safest.wellLitPct >= fastest.wellLitPct,
    },
    {
      label: "Dark stretches",
      fast: String(fastest.darkStretches),
      safe: String(safest.darkStretches),
      safeBetter: safest.darkStretches <= fastest.darkStretches,
    },
    {
      label: "Crime incidents (75m)",
      fast: String(fastest.crimeIncidents),
      safe: String(safest.crimeIncidents),
      safeBetter: safest.crimeIncidents <= fastest.crimeIncidents,
    },
    {
      label: "Phone snatches nearby",
      fast: String(fastest.phoneSnatches),
      safe: String(safest.phoneSnatches),
      safeBetter: safest.phoneSnatches <= fastest.phoneSnatches,
    },
    {
      label: "Open Safe Havens (150m)",
      fast: String(fastest.openHavensNearby),
      safe: String(safest.openHavensNearby),
      safeBetter: safest.openHavensNearby >= fastest.openHavensNearby,
    },
  ];

  const avoided: DangerCallout[] = fastest.callouts;

  return (
    <section className="surface-elevated overflow-hidden rounded-t-3xl sm:rounded-3xl">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className={`flex w-full items-center justify-between gap-3 bg-mint/75 px-4 py-3 text-left max-sm:px-3 max-sm:py-2 transition-all hover:bg-mint ${
          demoHighlightHeadline ? "ring-2 ring-inset ring-safe/80 bg-mint" : ""
        }`}
      >
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-wider text-safe uppercase max-sm:text-[9px]">
            {reassessment?.switched
              ? "Route reassessed from community report"
              : "What the fast route doesn't tell you"}
          </p>
          <h2 className="font-display mt-0.5 text-base font-bold leading-snug text-ocean max-sm:text-[13px] sm:text-lg">
            {headline}
          </h2>
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface max-sm:h-6 max-sm:w-6 text-ocean shadow-xs">
          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </span>
      </button>

      {reassessment?.reason && (
        <div
          className={`flex items-start gap-2 border-t px-4 py-2 text-[11px] leading-snug ${
            reassessment.switched
              ? "border-caution/35 bg-caution/12 text-ocean"
              : "border-safe/25 bg-mint/45 text-ocean"
          }`}
        >
          <Sparkles className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${reassessment.switched ? "text-caution" : "text-safe"}`} />
          <span>{reassessment.reason}</span>
        </div>
      )}

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="max-h-[38vh] overflow-y-auto max-sm:max-h-[30vh] px-4 pt-3 pb-3.5 sm:max-h-[42vh]">
              {/* Comparison table */}
              <div className="overflow-hidden rounded-2xl border border-border bg-surface-subtle">
                <div className="grid grid-cols-[1.2fr_0.85fr_0.95fr] border-b border-border px-3 py-2 text-[11px] font-semibold uppercase tracking-wide">
                  <span className="text-muted-foreground">Metric</span>
                  <span className="flex items-center justify-end gap-1.5 text-right text-urban">
                    <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-urban" aria-hidden="true" />
                    Fastest
                  </span>
                  <span className="flex items-center justify-end gap-1 text-right text-safe">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Safest
                  </span>
                </div>
                {rows.map((r) => (
                  <div
                    key={r.label}
                    className="grid grid-cols-[1.2fr_0.85fr_0.95fr] items-center border-b border-border/60 px-3 py-2 text-xs last:border-b-0"
                  >
                    <span className="text-muted-foreground">{r.label}</span>
                    <span className="font-mono text-right font-medium text-foreground">{r.fast}</span>
                    <span
                      className={`font-mono text-right font-semibold ${
                        r.safeBetter ? "text-safe" : "text-foreground"
                      }`}
                    >
                      {r.safe}
                    </span>
                  </div>
                ))}
              </div>

              {/* What you avoided */}
              {avoided.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    What you avoided — tap to inspect
                  </p>
                  <div className="space-y-1.5">
                    {avoided.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onFlyToSpot(item.coords)}
                        className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-risk/30 bg-risk/8 px-3 py-2 text-left transition-colors hover:border-risk/55 hover:bg-risk/14"
                      >
                        <div className="flex min-w-0 items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-risk" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-foreground">
                              {item.title}
                            </div>
                            <div className="truncate text-[11px] text-muted-foreground">
                              {item.detail}
                            </div>
                          </div>
                        </div>
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-risk" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
                Data: Camden Open Data, Metropolitan Police (Sep 2025–Aug 2026), Defra noise 2012,
                OpenStreetMap.
              </p>

              {onFinishJourney && (
                <button
                  type="button"
                  onClick={onFinishJourney}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl bg-urban py-2.5 text-xs font-bold text-urban-foreground hover:bg-urban/90"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Finish journey &amp; give feedback
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}