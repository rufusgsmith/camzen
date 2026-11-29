import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Clock,
  Layers,
  Moon,
  Play,
  Square,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { CAMDEN_PLACES } from "@/data/journeys";
import { RouteLegend } from "@/components/RouteLegend";
import { formatTime24 } from "@/lib/openingHours";
import type { Journey, Place } from "@/types/safestride";

const TIME_PRESETS = [
  { label: "6pm", min: 0 },
  { label: "9pm", min: 180 },
  { label: "11pm", min: 300 },
  { label: "2am", min: 480 },
];

interface TopBarProps {
  journeys: Journey[];
  activeJourneyId: string;
  onSelectJourney: (id: string) => void;
  onFocusPlace: (place: Place) => void;
  onOpenLayers: () => void;
  onOpenProfile: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  blockStreetMode: boolean;
  onExitBlockMode: () => void;
  timeMode: "now" | "custom";
  timeOffsetMin: number;
  selectedDate: Date;
  openHavensCount: number;
  totalHavens: number;
  onSelectLeaveNow: () => void;
  onSelectCustomTime: (offsetMin: number) => void;
  onStartDemo: () => void;
  onStopDemo: () => void;
  demoActive?: boolean;
}

export function TopBar({
  journeys,
  activeJourneyId,
  onSelectJourney,
  onFocusPlace,
  onOpenLayers,
  onOpenProfile,
  theme,
  onToggleTheme,
  blockStreetMode,
  onExitBlockMode,
  timeMode,
  timeOffsetMin,
  selectedDate,
  openHavensCount,
  totalHavens,
  onSelectLeaveNow,
  onSelectCustomTime,
  onStartDemo,
  onStopDemo,
  demoActive = false,
}: TopBarProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [timingOpen, setTimingOpen] = useState(false);
  const timingRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!timingOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (timingRef.current && !timingRef.current.contains(e.target as Node)) {
        setTimingOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [timingOpen]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CAMDEN_PLACES;
    return CAMDEN_PLACES.filter(
      (p) => p.name.toLowerCase().includes(q) || p.shortName.toLowerCase().includes(q),
    );
  }, [query]);

  const handlePickPlace = (place: Place) => {
    setQuery(place.shortName);
    setOpen(false);
    // If a demo journey starts or ends here, load it; otherwise fly to the place
    const matching = journeys.find((j) => j.from.id === place.id || j.to.id === place.id);
    if (matching) onSelectJourney(matching.id);
    onFocusPlace(place);
  };

  return (
    <header
      className={`pointer-events-none fixed inset-x-0 top-0 z-40 flex flex-col gap-2 max-sm:gap-1.5 px-3 sm:px-5 ${
        demoActive ? "pt-14" : "pt-3 sm:pt-4"
      }`}
    >
      <div className="pointer-events-auto mx-auto flex w-full max-w-2xl items-center gap-2">
        <div className="surface-elevated relative flex min-w-0 flex-1 items-center gap-2 rounded-2xl px-2.5 py-2 max-sm:py-1.5 sm:gap-2.5 sm:px-3">
          <div className="flex h-8 w-8 max-sm:h-7 max-sm:w-7 shrink-0 items-center justify-center rounded-xl bg-safe text-safe-foreground">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-display text-xs font-bold tracking-wide text-ocean uppercase">
                CamZen
              </span>
              <span className="rounded-full bg-mint px-1.5 py-0.2 text-[10px] font-semibold text-mint-foreground">
                Camden
              </span>
            </div>
            <div className="relative flex items-center">
              <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 160)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpen(true);
                }}
                placeholder="Search UCL, Camden Town, King's Cross..."
                aria-label="Search Camden places"
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {open && suggestions.length > 0 && (
            <ul className="surface-elevated absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl py-1">
              {suggestions.map((place) => (
                <li key={place.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handlePickPlace(place);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-mint/70"
                  >
                    <span className="font-medium text-ocean">{place.shortName}</span>
                    <span className="truncate pl-2 text-xs text-muted-foreground">{place.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={demoActive ? onStopDemo : onStartDemo}
            aria-label={demoActive ? "Stop demo" : "Play demo"}
            title={demoActive ? "Stop demo" : "Play demo"}
            className="surface-elevated flex h-11 w-9 max-sm:h-9 max-sm:w-8 items-center justify-center rounded-xl text-ocean transition-colors hover:border-urban hover:text-urban sm:w-10"
          >
            {demoActive ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenLayers}
            aria-label="Map layers"
            title="Map layers"
            className="surface-elevated flex h-11 w-9 max-sm:h-9 max-sm:w-8 items-center justify-center rounded-xl text-ocean transition-colors hover:border-urban hover:text-urban sm:w-10"
          >
            <Layers className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Safety profile"
            title="Safety profile"
            className="surface-elevated flex h-11 w-9 max-sm:h-9 max-sm:w-8 items-center justify-center rounded-xl text-ocean transition-colors hover:border-urban hover:text-urban sm:w-10"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            className="surface-elevated flex h-11 w-9 max-sm:h-9 max-sm:w-8 items-center justify-center rounded-xl text-ocean transition-colors hover:border-urban hover:text-urban sm:w-10"
          >
            {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          <RouteLegend />
        </div>
      </div>

      {/* Route timing selector (Google Maps-style) + preset demo journey chips */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-2xl items-center gap-1.5">
        <div ref={timingRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setTimingOpen((v) => !v)}
            aria-expanded={timingOpen}
            aria-label="Choose departure timing"
            className={`flex w-[9rem] items-center gap-1.5 rounded-full px-3 py-1.5 max-sm:py-1 text-[11px] font-semibold transition-colors ${
              timeMode === "custom"
                ? "bg-urban text-urban-foreground shadow-sm"
                : "surface-card text-ocean hover:border-urban hover:text-urban"
            }`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            {/* Fixed button width + monospace time so nothing in this row moves as the time ticks */}
            <span className="min-w-0 flex-1 truncate text-left">
              {timeMode === "now" ? (
                "Leave now"
              ) : (
                <>
                  Depart <span className="font-mono">{formatTime24(selectedDate)}</span>
                </>
              )}
            </span>
            <ChevronDown className="h-3 w-3 shrink-0 opacity-80" />
          </button>

          {timingOpen && (
            <div className="surface-elevated absolute top-[calc(100%+8px)] left-0 z-50 w-[290px] max-w-[calc(100vw-24px)] rounded-2xl p-3 text-xs">
              <div className="flex items-center justify-between gap-2 pb-2">
                <span className="font-display text-xs font-bold text-ocean">Departure timing</span>
                <button
                  type="button"
                  onClick={() => setTimingOpen(false)}
                  aria-label="Close departure timing"
                  className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onSelectLeaveNow}
                  className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                    timeMode === "now"
                      ? "bg-safe text-safe-foreground"
                      : "bg-secondary text-ocean hover:bg-mint/70"
                  }`}
                >
                  Leave now
                </button>
                <button
                  type="button"
                  onClick={() => onSelectCustomTime(timeOffsetMin)}
                  className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                    timeMode === "custom"
                      ? "bg-urban text-urban-foreground"
                      : "bg-secondary text-ocean hover:bg-mint/70"
                  }`}
                >
                  Depart at {formatTime24(selectedDate)}
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-1">
                {TIME_PRESETS.map((p) => {
                  const active = timeMode === "custom" && Math.abs(timeOffsetMin - p.min) <= 15;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onSelectCustomTime(p.min)}
                      className={`flex-1 rounded-lg py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? "bg-urban text-urban-foreground"
                          : "bg-secondary/80 text-muted-foreground hover:text-ocean"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                <span className="font-mono text-[10px] text-muted-foreground">18:00</span>
                <input
                  type="range"
                  min={0}
                  max={600}
                  step={15}
                  value={timeOffsetMin}
                  onChange={(e) => onSelectCustomTime(Number(e.target.value))}
                  aria-label="Planned departure time from 6pm to 4am"
                  className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-secondary accent-[var(--urban)]"
                />
                <span className="font-mono text-[10px] text-muted-foreground">04:00</span>
              </div>

              <div
                className={`mt-2.5 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${
                  openHavensCount <= 3
                    ? "border border-caution/40 bg-caution/15 text-foreground"
                    : "bg-mint text-mint-foreground"
                }`}
              >
                {openHavensCount <= 3 ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-caution" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-safe" />
                )}
                <span>
                  Safe Havens open: {openHavensCount} of {totalHavens}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                Updates which Safe Havens are open and street-lighting visibility for your walk time.
              </p>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {journeys.map((j) => {
            const active = j.id === activeJourneyId;
            return (
              <button
                key={j.id}
                type="button"
              data-demo-target={`journey-${j.id}`}
                onClick={() => onSelectJourney(j.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 max-sm:py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? "bg-safe text-safe-foreground shadow-sm"
                    : "surface-card text-ocean hover:border-urban hover:text-urban"
                }`}
              >
                {j.label}
              </button>
            );
          })}
        </div>
      </div>

      {blockStreetMode && (
        <div className="pointer-events-auto mx-auto flex w-full max-w-2xl items-center justify-between rounded-xl border border-risk/40 bg-surface px-3.5 py-2 text-xs font-medium text-foreground shadow-sm">
          <span>Tap any street on the map to add it to Streets I don&apos;t like.</span>
          <button
            type="button"
            onClick={onExitBlockMode}
            className="rounded-lg bg-risk px-2.5 py-1 font-semibold text-risk-foreground"
          >
            Done
          </button>
        </div>
      )}
    </header>
  );
}