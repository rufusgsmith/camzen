import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Clock,
  FastForward,
  Pause,
  Play,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  DemoArrivalHaven,
  DemoTapEvent,
  DemoWalkReassurance,
} from "@/lib/demoConfig";
import type { DangerCallout } from "@/types/safestride";

function simpleHazardCopy(kind: DangerCallout["kind"]): { title: string; subtitle: string } {
  if (kind === "snatch") {
    return { title: "High-risk hotspot", subtitle: "Your route goes around it" };
  }
  if (kind === "dark") {
    return { title: "Dark stretch", subtitle: "Your route stays well lit" };
  }
  if (kind === "steps") {
    return { title: "Steps on the fast route", subtitle: "Your route has no steps" };
  }
  return { title: "Avoided area", subtitle: "Your route goes around it" };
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
  avoidedList: DangerCallout[] | null;
  walkReassurance: DemoWalkReassurance | null;
  arrivalHaven: DemoArrivalHaven | null;
  onTogglePause: () => void;
  onNextScene: () => void;
  onExit: () => void;
}

const TYPE_MS_PER_CHAR = 32;

// Reveals text letter by letter with no cursor; the untyped rest stays invisible so the box never resizes
function TypedText({ text }: { text: string }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(text.length);
      return;
    }
    setShown(0);
    const id = window.setInterval(() => {
      setShown((n) => {
        if (n >= text.length) window.clearInterval(id);
        return Math.min(text.length, n + 1);
      });
    }, TYPE_MS_PER_CHAR);
    return () => window.clearInterval(id);
  }, [text]);

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.slice(0, shown)}
        <span className="invisible">{text.slice(shown)}</span>
      </span>
    </>
  );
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
  avoidedList,
  walkReassurance,
  arrivalHaven,
  onTogglePause,
  onNextScene,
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

      {/* Everything the route avoided, as one list on the left */}
      <AnimatePresence>
        {avoidedList && (
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.3 }}
            className="surface-elevated max-sm:hidden pointer-events-none fixed left-3 top-36 z-[60] w-[calc(100%-24px)] max-w-[17rem] rounded-2xl border-risk/45 px-3.5 py-3 sm:left-5"
          >
            <div className="mb-2 text-xs font-bold text-ocean">Avoided on your route</div>
            <ul className="space-y-2">
              {[...new Map(avoidedList.map((c) => [c.kind, simpleHazardCopy(c.kind)])).entries()].map(
                ([kind, copy]) => (
                  <li key={kind} className="flex items-center gap-2.5">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-risk" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ocean">{copy.title}</div>
                      <div className="text-[11px] text-muted-foreground">{copy.subtitle}</div>
                    </div>
                  </li>
                ),
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live walking reassurance pill (no road names) */}
      <AnimatePresence>
        {walkReassurance && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="surface-elevated max-sm:hidden pointer-events-none fixed left-1/2 top-36 z-[60] flex w-[calc(100%-24px)] max-w-xs -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border-safe/45 px-4 py-2.5"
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
            className="surface-elevated max-sm:hidden pointer-events-none fixed left-1/2 top-1/2 z-[62] w-[calc(100%-24px)] max-w-xs -translate-x-1/2 -translate-y-1/2 rounded-2xl border-safe/50 p-4"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 shrink-0 text-safe" />
              <h3 className="font-display text-base font-bold text-ocean">Arrived at the Haven</h3>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-safe">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>{arrivalHaven.openUntil}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Speaker caption, above the walker at screen centre */}
      <AnimatePresence mode="wait">
        {caption && (
          <motion.div
            key={caption}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.35 }}
            className="pointer-events-none fixed inset-x-3 top-[30%] z-[68] mx-auto max-w-lg rounded-2xl bg-[#123B60]/90 px-5 py-3 text-center shadow-xl backdrop-blur-sm"
          >
            <p className="font-display text-base font-semibold leading-snug text-white sm:text-xl">
              <TypedText text={caption} />
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Animated white tap indicator */}
      <TapRipple tapEvent={tapEvent} />
    </>
  );
}