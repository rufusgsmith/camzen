import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  Sparkles,
  X,
} from "lucide-react";
import { interpretCommunityReport } from "@/lib/communityAi.functions";
import {
  getCategoryMeta,
  REPORT_CATEGORIES,
  REPORT_GROUPS,
  TRAVEL_MODE_LABELS,
} from "@/lib/communityIntelligence";
import type { InterpretedReport, ReportCategory } from "@/types/community";
import type { LngLat } from "@/types/safestride";

export type LocationPickMode = "current" | "map" | "route";

interface ReportIssueSheetProps {
  selectedCoords: LngLat;
  streetName: string;
  routeCoords: LngLat[];
  locationMode: LocationPickMode;
  initialDescription?: string;
  onChangeLocationMode: (mode: LocationPickMode) => void;
  onPickCoords: (coords: LngLat) => void;
  onSubmit: (payload: {
    coordinates: LngLat;
    streetName: string;
    interpreted: InterpretedReport;
    photoDataUrl?: string;
  }) => void;
  onClose: () => void;
}

export function ReportIssueSheet({
  selectedCoords,
  streetName,
  routeCoords,
  locationMode,
  initialDescription = "",
  onChangeLocationMode,
  onPickCoords,
  onSubmit,
  onClose,
}: ReportIssueSheetProps) {
  const interpretFn = useServerFn(interpretCommunityReport);
  const [description, setDescription] = useState(initialDescription);
  const [selectedCategory, setSelectedCategory] = useState<ReportCategory | "">("");
  const [routeFraction, setRouteFraction] = useState(45);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [interpreting, setInterpreting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interpreted, setInterpreted] = useState<InterpretedReport | null>(null);

  const handleRouteSlide = (pct: number) => {
    setRouteFraction(pct);
    if (routeCoords.length > 0) {
      const idx = Math.min(routeCoords.length - 1, Math.floor((pct / 100) * routeCoords.length));
      const pt = routeCoords[idx];
      if (pt) onPickCoords(pt);
    }
  };

  const handleUseCurrentLocation = () => {
    onChangeLocationMode("current");
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => onPickCoords([pos.coords.longitude, pos.coords.latitude]),
        () => {
          // Fallback to route midpoint in Camden for prototype preview
          const mid = routeCoords[Math.floor(routeCoords.length * 0.45)];
          if (mid) onPickCoords(mid);
        },
        { timeout: 3000 },
      );
    } else {
      const mid = routeCoords[Math.floor(routeCoords.length * 0.45)];
      if (mid) onPickCoords(mid);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleInterpret = async () => {
    const trimmed = description.trim();
    if (trimmed.length < 4) {
      setError("Please describe what you noticed (at least a few words).");
      return;
    }
    setError(null);
    setInterpreting(true);
    try {
      const res = await interpretFn({
        data: {
          description: trimmed,
          ...(selectedCategory ? { selectedCategory } : {}),
          streetName,
        },
      });
      setInterpreted(res);
    } catch {
      setError("Could not interpret the report right now. Please try again.");
    } finally {
      setInterpreting(false);
    }
  };

  const handleConfirmSubmit = () => {
    if (!interpreted) return;
    onSubmit({
      coordinates: selectedCoords,
      streetName,
      interpreted,
      ...(photoDataUrl ? { photoDataUrl } : {}),
    });
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-2 sm:p-4 pointer-events-none">
      <div className="surface-elevated pointer-events-auto w-full max-w-lg rounded-3xl p-4 shadow-xl max-h-[82vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-caution/15 text-caution">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-ocean">Report a street issue</h3>
              <p className="text-[10px] text-muted-foreground">
                Local prototype store · Unverified until corroborated
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report sheet"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!interpreted ? (
          <div className="mt-3 space-y-3">
            {/* Location selector */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-ocean">1. Location</span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {streetName} ({selectedCoords[1].toFixed(4)}, {selectedCoords[0].toFixed(4)})
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors ${
                    locationMode === "current"
                      ? "bg-safe text-safe-foreground"
                      : "bg-surface-subtle text-ocean border border-border hover:border-urban/50"
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Current
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLocationMode("map")}
                  className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors ${
                    locationMode === "map"
                      ? "bg-urban text-urban-foreground"
                      : "bg-surface-subtle text-ocean border border-border hover:border-urban/50"
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Tap map
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeLocationMode("route");
                    handleRouteSlide(routeFraction);
                  }}
                  className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors ${
                    locationMode === "route"
                      ? "bg-safe text-safe-foreground"
                      : "bg-surface-subtle text-ocean border border-border hover:border-urban/50"
                  }`}
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Along route
                </button>
              </div>
              {locationMode === "map" && (
                <p className="mt-1.5 rounded-xl bg-urban/10 px-2.5 py-1.5 text-[11px] text-urban">
                  Tap anywhere on the map behind this sheet to move the report pin.
                </p>
              )}
              {locationMode === "route" && (
                <div className="mt-2 flex items-center gap-2 rounded-xl bg-surface-subtle px-3 py-2">
                  <span className="text-[10px] font-medium text-muted-foreground">Start</span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={routeFraction}
                    onChange={(e) => handleRouteSlide(Number(e.target.value))}
                    aria-label="Position along current route"
                    className="h-1.5 flex-1 cursor-pointer accent-[var(--safe)]"
                  />
                  <span className="text-[10px] font-medium text-muted-foreground">End</span>
                </div>
              )}
            </div>

            {/* Natural language description */}
            <div>
              <label htmlFor="issue-desc" className="mb-1 block text-[11px] font-semibold text-ocean">
                2. Describe what you noticed
              </label>
              <textarea
                id="issue-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. There is scaffolding outside this building and the pavement is too narrow for wheelchairs to pass."
                className="w-full rounded-2xl border border-border bg-surface-subtle px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-urban focus:outline-none"
              />
            </div>

            {/* Optional category & photo */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="issue-cat" className="mb-1 block text-[11px] font-semibold text-ocean">
                  Category (optional — AI detects)
                </label>
                <select
                  id="issue-cat"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as ReportCategory | "")}
                  className="w-full rounded-xl border border-border bg-surface-subtle px-2.5 py-2 text-xs text-foreground focus:border-urban focus:outline-none"
                >
                  <option value="">Let AI categorise automatically</option>
                  {REPORT_GROUPS.map((g) => (
                    <optgroup key={g.id} label={g.label}>
                      {REPORT_CATEGORIES.filter((c) => c.group === g.id).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-semibold text-ocean">
                  Photo (optional)
                </span>
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-surface-subtle px-3 py-2 text-xs font-medium text-muted-foreground hover:border-urban hover:text-ocean">
                  <Camera className="h-3.5 w-3.5" />
                  <span>{photoDataUrl ? "Photo attached" : "Attach photo"}</span>
                  <input type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
                </label>
              </div>
            </div>

            {photoDataUrl && (
              <div className="relative inline-block">
                <img src={photoDataUrl} alt="Attached street issue preview" className="h-16 w-24 rounded-xl object-cover border border-border" />
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(undefined)}
                  aria-label="Remove attached photo"
                  className="absolute -top-1.5 -right-1.5 rounded-full bg-ocean p-0.5 text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            {error && <p className="text-xs font-medium text-risk">{error}</p>}

            <button
              type="button"
              disabled={interpreting}
              onClick={handleInterpret}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-safe py-2.5 text-xs font-bold text-safe-foreground transition-colors hover:bg-safe/90 disabled:opacity-60"
            >
              {interpreting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Interpreting with AI...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Review AI interpretation
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="rounded-2xl border border-safe/35 bg-mint/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[11px] font-bold text-safe">
                  <Sparkles className="h-3.5 w-3.5" />
                  {interpreted.aiPowered ? "AI-interpreted report" : "Structured report preview"}
                </span>
                <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-ocean">
                  Moderation: {interpreted.moderationStatus}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-semibold text-ocean">
                {getCategoryMeta(interpreted.category).label}
              </p>
              <p className="mt-1 text-xs text-foreground">{interpreted.conciseDescription}</p>

              <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="rounded-xl bg-surface/85 px-2.5 py-1.5">
                  <span className="text-muted-foreground">Severity: </span>
                  <span className="font-semibold capitalize text-ocean">{interpreted.severity}</span>
                </div>
                <div className="rounded-xl bg-surface/85 px-2.5 py-1.5">
                  <span className="text-muted-foreground">Duration: </span>
                  <span className="font-semibold capitalize text-ocean">{interpreted.duration}</span>
                </div>
              </div>

              <div className="mt-2 text-[11px] text-muted-foreground">
                <span className="font-semibold text-ocean">Accessibility: </span>
                {interpreted.accessibilityImplications}
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                {interpreted.affectedModes.map((m) => (
                  <span
                    key={m}
                    className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium text-ocean"
                  >
                    {TRAVEL_MODE_LABELS[m]}
                  </span>
                ))}
              </div>

              <p className="mt-2 text-[10px] text-muted-foreground">
                Coordinates locked to your pin ({streetName}). Submitted as an unverified community observation, not confirmed fact.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setInterpreted(null)}
                className="flex-1 rounded-2xl border border-border bg-surface-subtle py-2.5 text-xs font-semibold text-ocean"
              >
                Edit details
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-safe py-2.5 text-xs font-bold text-safe-foreground hover:bg-safe/90"
              >
                <CheckCircle2 className="h-4 w-4" />
                Confirm &amp; submit
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}