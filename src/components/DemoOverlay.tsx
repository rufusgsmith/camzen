import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Clock,
  Compass,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  DemoArrivalHaven,
  DemoHighlightSpot,
  DemoTapEvent,
  DemoWalkReassurance,
} from "@/lib/demoConfig";
import type { DangerCallout } from "@/types/safestride";

function simpleHazardCopy(kind: DangerCallout["kind"]): { title: string; subtitle: string } {
  if (kind === "snatch") {
    return { title: "High-risk hotspot", subtitle: "Avoided on your route" };
  }
  if (kind === "dark") {
    return { title: "Dark stretch", subtitle: "Your route stays well lit" };
  }
  if (kind === "steps") {
    return { title: "Steps on the fast route", subtitle: "Avoided on your route" };
  }
  return { title: "Avoided area", subtitle: "Skipped on your route" };
}

interface DemoOverlayProps {
  active: boolean;
  paused: boolean;
  progress: number; // 0..1
  sceneIndex: number;
  totalScenes: number;
  caption: string;
  tapEvent: DemoTapEvent | null;
  redVignette: boolean;
  highlightSpot: DemoHighlightSpot | null;
  walkReassurance: DemoWalkReassurance | null;
  arrivalHaven: DemoArrivalHaven | null;
  showOutro: boolean;
  outroStats: {
    minutesAdded: number;
    incidentDropPct: number;
    openHavensCount: number;
  };
  onTogglePause: () => void;
  onNextScene: () => void;
  onReplay: () => void;
  onExit: () => void;
}

function TapRipple({ tapEvent }: { tapEvent: DemoTapEvent | null }) {
  const [pos, setPos] = useState<{ x: number; y: number; seq: number } | null>(null);

  useEffect(() => {
    if (!tapEvent) return;
    const el = document.querySelector(`[data-demo-target="${tapEvent.target}"]`);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;
    setPos({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, seq: tapEvent.seq });
  }, [tapEvent]);

  return (
    <AnimatePresence>
      {pos && (
        <motion.div
          key={pos.seq}
          initial={{ opacity: 0.95, scale: 0.35 }}
          animate={{ opacity: 0, scale: 2.3 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          style={{ left: pos.x, top: pos.y }}
          className="pointer-events-none fixed z-[80] h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground/90 bg-foreground/30 shadow-[0_0_24px_rgba(255,255,255,0.55)]"
        />
      )}
    </AnimatePresence>
  );
}

export function DemoOverlay({
  active,
  paused,
  progress,
  sceneIndex,
  totalScenes,
  caption,
  tapEvent,
  redVignette,
  highlightSpot,
  walkReassurance,
  arrivalHaven,
  showOutro,
  outroStats,
  onTogglePause,
  onNextScene,
  onReplay,
  onExit,
}: DemoOverlayProps) {
  if (!active) return null;

  return (
    <>
      {/* Slim top progress bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-1 bg-background/60">
        <div
          className="h-full bg-safe transition-[width] duration-150 ease-linear"
          style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
        />
      </div>

      {/* Small demo controls */}
      <div className="surface-elevated fixed right-3 top-2.5 z-[75] flex items-center gap-1 rounded-full px-2 py-1 text-xs text-foreground sm:right-5">
        <span className="px-1.5 font-mono text-[10px] font-semibold text-safe">
          {sceneIndex + 1}/{totalScenes}
        </span>
        <button
          type="button"
          onClick={onTogglePause}
          aria-label={paused ? "Resume demo" : "Pause demo"}
          className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium hover:bg-secondary"
        >
          {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          <span className="hidden sm:inline">{paused ? "Resume" : "Pause"}</span>
        </button>
        <button
          type="button"
          onClick={onNextScene}
          aria-label="Next scene"
          className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium hover:bg-secondary"
        >
          <FastForward className="h-3 w-3" />
          <span className="hidden sm:inline">Next</span>
        </button>
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit demo"
          className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-3 w-3" />
          <span className="hidden sm:inline">Exit</span>
        </button>
      </div>

      {/* Scene 6 subtle red vignette flash */}
      <AnimatePresence>
        {redVignette && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="pointer-events-none fixed inset-0 z-[55]"
            style={{
              background:
                "radial-gradient(circle at center, transparent 42%, rgba(239, 68, 68, 0.38) 100%)",
            }}
          />
        )}
      </AnimatePresence>

      {/* Floating hazard badge (plain, no road names or raw stats) */}
      <AnimatePresence>
        {highlightSpot && (() => {
          const copy = simpleHazardCopy(highlightSpot.callout.kind);
          return (
            <motion.div
              key={highlightSpot.callout.id}
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.28 }}
              className="surface-elevated pointer-events-none fixed left-1/2 top-36 z-[60] w-[calc(100%-24px)] max-w-xs -translate-x-1/2 rounded-2xl border-risk/45 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-risk" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-ocean">{copy.title}</div>
                  <div className="text-[11px] text-muted-foreground">{copy.subtitle}</div>
                </div>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Live walking reassurance pill (no road names) */}
      <AnimatePresence>
        {walkReassurance && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="surface-elevated pointer-events-none fixed left-1/2 top-36 z-[60] flex w-[calc(100%-24px)] max-w-xs -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border-safe/45 px-4 py-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-safe">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Well-lit route</span>
            </div>
            <span className="rounded-lg bg-mint px-2.5 py-1 font-mono text-xs font-bold text-ocean">
              ~{walkReassurance.minsRemaining} min
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Safe Haven Arrival Card (just name + open status) */}
      <AnimatePresence>
        {arrivalHaven && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="surface-elevated pointer-events-none fixed left-1/2 top-1/2 z-[62] w-[calc(100%-24px)] max-w-xs -translate-x-1/2 -translate-y-1/2 rounded-2xl border-safe/50 p-4"
          >
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-safe uppercase">
              <ShieldCheck className="h-4 w-4" />
              <span>Safe Haven reached</span>
            </div>
            <h3 className="font-display mt-1.5 text-base font-bold text-ocean">
              {arrivalHaven.name}
            </h3>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-safe">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>{arrivalHaven.openUntil}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Outro End Card */}
      <AnimatePresence>
        {showOutro && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[65] flex items-center justify-center bg-ocean/30 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
              className="surface-elevated w-full max-w-md rounded-3xl border-safe/40 p-6 text-center"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-mint text-safe">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="font-display mt-3 text-2xl font-bold text-ocean sm:text-3xl">
                CamZen
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">
                The fastest route isn&apos;t always the safest.
              </p>

              <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-mint/60 p-3">
                <div>
                  <div className="font-mono text-lg font-bold text-safe">
                    +{outroStats.minutesAdded}m
                  </div>
                  <div className="text-[11px] text-muted-foreground">Added walk</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-bold text-safe">
                    {outroStats.incidentDropPct}%
                  </div>
                  <div className="text-[11px] text-muted-foreground">Fewer incidents</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-bold text-safe">
                    {outroStats.openHavensCount}
                  </div>
                  <div className="text-[11px] text-muted-foreground">Open havens</div>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={onReplay}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-safe/45 bg-mint px-4 py-3 text-sm font-bold text-safe transition-colors hover:bg-mint/80"
                >
                  <RotateCcw className="h-4 w-4" />
                  Replay demo
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-safe px-4 py-3 text-sm font-bold text-safe-foreground transition-colors hover:bg-safe/90"
                >
                  <Compass className="h-4 w-4" />
                  Explore the app
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom-centre caption bar */}
      <AnimatePresence mode="wait">
        {caption && !showOutro && (
          <motion.div
            key={caption}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.35 }}
            className="surface-elevated pointer-events-none fixed inset-x-3 bottom-4 z-[68] mx-auto max-w-lg rounded-2xl px-5 py-3 text-center sm:bottom-6"
          >
            <p className="font-display text-sm font-semibold leading-snug text-ocean sm:text-lg">
              {caption}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Animated white tap indicator */}
      <TapRipple tapEvent={tapEvent} />
    </>
  );
}