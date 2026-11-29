import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AlertOctagon, Navigation, Phone, Radio, X } from "lucide-react";
import type { ActiveGuidance } from "@/types/safestride";

interface HavenGuidanceBarProps {
  guidance: ActiveGuidance | null;
  onGuideToHaven: () => void;
  onFeelFollowed: () => void;
  onShareLive: () => void;
  sharedCount: number;
  onDismiss: () => void;
  demoActive?: boolean;
  demoPulseFollowed?: boolean;
}

export function HavenGuidanceBar({
  guidance,
  onGuideToHaven,
  onFeelFollowed,
  onShareLive,
  sharedCount,
  onDismiss,
  demoActive = false,
  demoPulseFollowed = false,
}: HavenGuidanceBarProps) {
  const [remainingM, setRemainingM] = useState(guidance?.distanceM ?? 0);

  // Live calm countdown while in Reassurance Mode
  useEffect(() => {
    if (!guidance) return;
    setRemainingM(guidance.distanceM);
    const timer = window.setInterval(() => {
      setRemainingM((prev) => (prev > 12 ? prev - 4 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [guidance]);

  if (guidance) {
    if (demoActive) return null;
    const mins = Math.max(1, Math.ceil(remainingM / 80));
    const isFollowed = guidance.mode === "followed";

    return (
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="surface-elevated rounded-2xl border-safe/40 p-3.5 max-sm:p-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-haven-ripple absolute inset-0 rounded-full bg-fresh" />
              <span className="relative h-2.5 w-2.5 rounded-full bg-fresh" />
            </span>
            <span className="text-[11px] font-bold tracking-wider text-ocean uppercase">
              {isFollowed ? "Forward-only reroute · No U-turns" : "Reassurance Mode · Open Safe Haven"}
            </span>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Exit guidance"
            className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="font-display mt-2 text-base font-bold leading-snug text-ocean max-sm:mt-1 max-sm:text-sm sm:text-lg">
          {guidance.streetSummary} — well lit, {guidance.lightsAhead} street lights ahead
        </p>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-safe">→ {guidance.targetName}</div>
            <div className="text-[11px] text-muted-foreground">{guidance.address}</div>
          </div>

          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-mint px-3 py-1.5 text-right">
              <div className="font-mono text-base font-bold text-ocean">
                {remainingM === 0 ? "Arrived" : `${remainingM}m`}
              </div>
              <div className="text-[10px] text-muted-foreground">~{mins} min walk</div>
            </div>
            <button
              type="button"
              onClick={onShareLive}
              aria-label="Live share location to trusted contact"
              className={`flex h-11 items-center gap-1.5 rounded-xl px-3 max-sm:h-9 text-xs font-bold transition-colors ${
                sharedCount > 0
                  ? "bg-mint text-safe border border-safe/40"
                  : "bg-urban text-urban-foreground hover:bg-urban/90"
              }`}
            >
              <Radio className="h-4 w-4 shrink-0" />
              <span>{sharedCount > 0 ? `Live (${sharedCount})` : "Live share"}</span>
            </button>
            {guidance.contactNumber && (
              <a
                href={`tel:${guidance.contactNumber.replace(/\s+/g, "")}`}
                className="flex h-11 w-11 max-sm:h-9 max-sm:w-9 items-center justify-center rounded-xl bg-safe text-safe-foreground transition-colors hover:bg-safe/90"
                aria-label={`Call ${guidance.targetName}`}
              >
                <Phone className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="flex items-stretch gap-2 max-sm:gap-1.5">
      <button
        type="button"
        onClick={onGuideToHaven}
        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-safe px-3.5 py-3 max-sm:rounded-xl max-sm:px-2.5 max-sm:py-2 max-sm:text-xs whitespace-nowrap text-sm font-bold text-safe-foreground shadow-sm transition-colors hover:bg-safe/90 active:scale-[0.99]"
      >
        <Navigation className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">Guide to OPEN Safe Haven</span>
        <span className="sm:hidden">Safe Haven</span>
      </button>

      <button
        type="button"
        onClick={onShareLive}
        aria-label="Live share location to trusted contact"
        className={`surface-card flex shrink-0 items-center justify-center gap-1.5 rounded-2xl px-3.5 py-3 max-sm:rounded-xl max-sm:px-2.5 max-sm:py-2 text-xs font-bold transition-colors active:scale-[0.99] ${
          sharedCount > 0
            ? "border-safe/50 bg-mint text-safe"
            : "border-urban/45 text-urban hover:bg-urban/10"
        }`}
      >
        {sharedCount > 0 ? (
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-haven-ripple absolute inset-0 rounded-full bg-fresh" />
            <span className="relative h-2.5 w-2.5 rounded-full bg-safe" />
          </span>
        ) : (
          <Radio className="h-4 w-4 shrink-0" />
        )}
        <span>{sharedCount > 0 ? `Sharing (${sharedCount})` : "Live share"}</span>
      </button>

      <button
        type="button"
        data-demo-target="feel-followed"
        onClick={onFeelFollowed}
        className={`surface-card flex shrink-0 items-center justify-center gap-1.5 rounded-2xl border-risk/45 px-3.5 py-3 max-sm:rounded-xl max-sm:px-2.5 max-sm:py-2 text-xs font-bold transition-all active:scale-[0.99] ${
          demoPulseFollowed
            ? "scale-[1.04] border-risk bg-risk text-risk-foreground"
            : "text-risk hover:bg-risk/10"
        }`}
      >
        <AlertOctagon className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">I feel followed</span>
        <span className="sm:hidden">Followed?</span>
      </button>
    </div>
  );
}