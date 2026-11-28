import { useEffect, useState } from "react";
import { Check, Copy, Eye, MapPinOff, RotateCcw, Shield, Sparkles, Star, Trash2, Users, X } from "lucide-react";
import { CommunityFilterControls } from "@/components/CommunityMarkerCard";
import {
  computeReportStatus,
  getCategoryMeta,
  getEffectiveTravelMode,
  getEffectiveWeights,
  STATUS_LABELS,
  TRAVEL_MODE_LABELS,
} from "@/lib/communityIntelligence";
import type {
  CommunityFilters,
  CommunityReport,
  JourneyFeedbackEntry,
  TravelMode,
} from "@/types/community";
import type { LayerVisibility, ProfilePrefs } from "@/types/safestride";

interface LayersPanelProps {
  layers: LayerVisibility;
  onChange: (next: LayerVisibility) => void;
  onClose: () => void;
  communityFilters?: CommunityFilters;
  onChangeCommunityFilters?: (next: CommunityFilters) => void;
  totalReports?: number;
  visibleReports?: number;
}

export function LayersPanel({
  layers,
  onChange,
  onClose,
  communityFilters,
  onChangeCommunityFilters,
  totalReports = 0,
  visibleReports = 0,
}: LayersPanelProps) {
  const toggles: { key: keyof Omit<LayerVisibility, "safeHavens">; label: string; sub: string }[] = [
    { key: "communityReports", label: "Community reports", sub: `${totalReports} local prototype reports` },
    { key: "streetLights", label: "Street lights glow", sub: "10,649 Camden lamps" },
    { key: "crimeHotspots", label: "Crime hotspots", sub: "733 police grid cells" },
    { key: "phoneSnatches", label: "Phone snatches", sub: "Theft from the person" },
    { key: "policeStations", label: "Police stations", sub: "3 Camden stations" },
    { key: "bikeTheft", label: "Bike theft hotspots", sub: "82 grid cells" },
    { key: "loudRoads", label: "Loud roads", sub: "3,308 points ≥65 dB" },
    { key: "steps", label: "Steps & stairs", sub: "1,220 step-free hazards" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/30 p-3 backdrop-blur-[2px] sm:items-center">
      <div className="surface-elevated w-full max-w-md rounded-3xl p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-ocean">Map Layers</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close layers"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 rounded-2xl border border-border bg-mint/65 p-3">
          <div className="text-xs font-semibold text-ocean">Safe Havens (17 accredited)</div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {(["all", "open", "off"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChange({ ...layers, safeHavens: mode })}
                className={`rounded-xl py-2 text-xs font-semibold capitalize transition-colors ${
                  layers.safeHavens === mode
                    ? "bg-safe text-safe-foreground"
                    : "bg-surface text-muted-foreground hover:text-ocean"
                }`}
              >
                {mode === "open" ? "Open only" : mode === "all" ? "All 17" : "Hidden"}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 max-h-[52vh] space-y-1.5 overflow-y-auto">
          {toggles.map((item) => {
            const active = layers[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onChange({ ...layers, [item.key]: !active })}
                className="flex w-full items-center justify-between rounded-2xl border border-border bg-surface-subtle px-3.5 py-2.5 text-left transition-colors hover:border-urban/50"
              >
                <div>
                  <div className="text-xs font-semibold text-foreground">{item.label}</div>
                  <div className="text-[11px] text-muted-foreground">{item.sub}</div>
                </div>
                <span
                  className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${
                    active ? "bg-safe justify-end" : "bg-secondary justify-start"
                  }`}
                >
                  <span className="h-5 w-5 rounded-full bg-surface shadow-xs" />
                </span>
              </button>
            );
          })}
          {layers.communityReports && communityFilters && onChangeCommunityFilters && (
            <CommunityFilterControls
              filters={communityFilters}
              totalCount={totalReports}
              visibleCount={visibleReports}
              onChange={onChangeCommunityFilters}
            />
          )}
        </div>
      </div>
    </div>
  );
}

interface SharePanelProps {
  journeyLabel: string;
  etaMin: number;
  sharedWith: string[];
  onToggleContact: (name: string) => void;
  onClose: () => void;
  demoSelectedContact?: string | null;
  demoFriendPreview?: boolean | undefined;
}

const CONTACTS = [
  { name: "Maya Patel", role: "Flatmate · 0.4 mi away", initials: "MP" },
  { name: "Hannah Brooks", role: "UCL coursemate", initials: "HB" },
  { name: "Samir Khan", role: "Emergency contact", initials: "SK" },
];

export function SharePanel({
  journeyLabel,
  etaMin,
  sharedWith,
  onToggleContact,
  onClose,
  demoSelectedContact = null,
  demoFriendPreview,
}: SharePanelProps) {
  const [copied, setCopied] = useState(false);
  const [friendPreview, setFriendPreview] = useState(false);

  useEffect(() => {
    if (demoSelectedContact && !sharedWith.includes(demoSelectedContact)) {
      onToggleContact(demoSelectedContact);
    }
  }, [demoSelectedContact, sharedWith, onToggleContact]);

  useEffect(() => {
    if (demoFriendPreview !== undefined) setFriendPreview(demoFriendPreview);
  }, [demoFriendPreview]);

  const shareUrl = `https://camzen.camden.demo/live/walk-94b2?eta=${etaMin}m`;

  const copyLink = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/30 p-3 backdrop-blur-[2px] sm:items-center">
      <div className="surface-elevated w-full max-w-md rounded-3xl p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-urban" />
            <h3 className="font-display text-base font-bold text-ocean">Share Live Walk</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {friendPreview ? (
          <div className="mt-3 space-y-3 rounded-2xl border border-safe/35 bg-mint p-3.5">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-safe px-2.5 py-0.5 text-[11px] font-semibold text-safe-foreground">
                Simulated Friend View
              </span>
              <span className="font-mono text-xs font-semibold text-ocean">ETA {etaMin} min</span>
            </div>
            <p className="font-display text-sm font-bold text-ocean">
              Walking on Safest Route · {journeyLabel}
            </p>
            <p className="text-xs text-mint-foreground/85">
              Currently on Camden High Street (well lit, 94% safety score). Nearest open Safe Haven:
              Wendy&apos;s (180m ahead). Battery 78%.
            </p>
            <button
              type="button"
              onClick={() => setFriendPreview(false)}
              className="w-full rounded-xl bg-surface py-2 text-xs font-semibold text-ocean shadow-xs"
            >
              Back to sharing options
            </button>
          </div>
        ) : (
          <>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Send a live link for <span className="text-foreground">{journeyLabel}</span> (ETA{" "}
              {etaMin} min). Demo simulation only.
            </p>

            <div className="mt-3 space-y-1.5">
              {CONTACTS.map((c, idx) => {
                const sent = sharedWith.includes(c.name);
                return (
                  <button
                    key={c.name}
                    type="button"
                    data-demo-target={`share-contact-${idx}`}
                    onClick={() => onToggleContact(c.name)}
                    className="flex w-full items-center justify-between rounded-2xl border border-border bg-surface-subtle px-3 py-2.5 text-left transition-colors hover:border-urban/50"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-mint font-display text-xs font-bold text-ocean">
                        {c.initials}
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-foreground">{c.name}</div>
                        <div className="text-[11px] text-muted-foreground">{c.role}</div>
                      </div>
                    </div>
                    <span
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                        sent
                          ? "bg-mint text-safe"
                          : "bg-urban/12 text-urban"
                      }`}
                    >
                      {sent ? "Sharing · Stop" : "Share live"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-surface-subtle px-3 py-2">
              <span className="truncate font-mono text-[11px] text-muted-foreground">
                {shareUrl}
              </span>
              <button
                type="button"
                onClick={copyLink}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-safe px-2.5 py-1 text-[11px] font-semibold text-safe-foreground"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            <button
              type="button"
              data-demo-target="share-friend-view"
              onClick={() => setFriendPreview(true)}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-urban/35 bg-urban/10 py-2.5 text-xs font-semibold text-urban transition-colors hover:bg-urban/16"
            >
              <Eye className="h-3.5 w-3.5" />
              Open simulated friend view
            </button>
          </>
        )}
      </div>
    </div>
  );
}

interface ProfileModalProps {
  prefs: ProfilePrefs;
  onChange: (next: ProfilePrefs) => void;
  onStartBlockMode: () => void;
  onClose: () => void;
  feedbackHistory?: JourneyFeedbackEntry[];
  userReports?: CommunityReport[];
  onResetLearnedPrefs?: () => void;
  onDeleteFeedbackHistory?: () => void;
  demoStep?: 0 | 1 | 2 | undefined;
}

export function ProfileModal({
  prefs,
  onChange,
  onStartBlockMode,
  onClose,
  feedbackHistory = [],
  userReports = [],
  onResetLearnedPrefs,
  onDeleteFeedbackHistory,
  demoStep,
}: ProfileModalProps) {
  const [tab, setTab] = useState<"prefs" | "insights">("prefs");
  const [step, setStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (demoStep !== undefined) {
      setTab("prefs");
      setStep(demoStep);
    }
  }, [demoStep]);
  const activeMode = getEffectiveTravelMode(prefs);
  const weights = getEffectiveWeights(prefs);
  const nowMs = Date.now();

  const finish = () => {
    onChange({ ...prefs, onboardingDone: true });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/30 p-3 backdrop-blur-[2px] sm:items-center">
      <div className="surface-elevated w-full max-w-md rounded-3xl p-5 max-h-[86vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 rounded-xl bg-surface-subtle p-1">
            <button
              type="button"
              onClick={() => setTab("prefs")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                tab === "prefs" ? "bg-safe text-safe-foreground" : "text-ocean hover:bg-surface"
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Preferences
            </button>
            <button
              type="button"
              onClick={() => setTab("insights")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                tab === "insights" ? "bg-safe text-safe-foreground" : "text-ocean hover:bg-surface"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Your journey insights
            </button>
          </div>
          <button
            type="button"
            onClick={finish}
            aria-label="Close profile"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {tab === "insights" ? (
          <div className="mt-3 space-y-3">
            <div className="rounded-2xl border border-border bg-mint/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ocean">Personalised preference weights</span>
                {onResetLearnedPrefs && (
                  <button
                    type="button"
                    onClick={onResetLearnedPrefs}
                    className="flex items-center gap-1 rounded-lg bg-surface px-2 py-1 text-[10px] font-semibold text-ocean hover:text-risk"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset learned
                  </button>
                )}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="rounded-xl bg-surface px-2.5 py-1.5">
                  <span className="text-muted-foreground">Mode: </span>
                  <span className="font-semibold text-ocean">{TRAVEL_MODE_LABELS[activeMode]}</span>
                </div>
                <div className="rounded-xl bg-surface px-2.5 py-1.5">
                  <span className="text-muted-foreground">Max detour: </span>
                  <span className="font-mono font-semibold text-ocean">{weights.maxDetourMin} min</span>
                </div>
                <div className="rounded-xl bg-surface px-2.5 py-1.5">
                  <span className="text-muted-foreground">Quiet streets: </span>
                  <span className="font-mono font-semibold text-ocean">{weights.quietRouteWeight}/10</span>
                </div>
                <div className="rounded-xl bg-surface px-2.5 py-1.5">
                  <span className="text-muted-foreground">Lighting: </span>
                  <span className="font-mono font-semibold text-ocean">{weights.lightingWeight}/10</span>
                </div>
                <div className="rounded-xl bg-surface px-2.5 py-1.5">
                  <span className="text-muted-foreground">Crime avoid: </span>
                  <span className="font-mono font-semibold text-ocean">{weights.crimeAvoidanceWeight}/10</span>
                </div>
                <div className="rounded-xl bg-surface px-2.5 py-1.5">
                  <span className="text-muted-foreground">Safe Havens: </span>
                  <span className="font-mono font-semibold text-ocean">{weights.safeHavenWeight}/10</span>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-ocean">
                  Recent journey feedback ({feedbackHistory.length})
                </span>
                {feedbackHistory.length > 0 && onDeleteFeedbackHistory && (
                  <button
                    type="button"
                    onClick={onDeleteFeedbackHistory}
                    className="flex items-center gap-1 text-[10px] font-semibold text-risk hover:underline"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete history
                  </button>
                )}
              </div>
              {feedbackHistory.length === 0 ? (
                <p className="rounded-xl border border-border bg-surface-subtle px-3 py-2.5 text-[11px] text-muted-foreground">
                  No journey feedback yet. Tap &quot;Finish journey&quot; after a walk to teach CamZen your preferences (stored privately on this device).
                </p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {feedbackHistory.map((entry) => (
                    <div key={entry.id} className="rounded-xl border border-border bg-surface-subtle p-2.5 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-ocean">{entry.journeyLabel}</span>
                        <span className="flex items-center gap-0.5 font-mono text-safe">
                          <Star className="h-3 w-3 fill-current" />
                          {entry.rating}/5
                        </span>
                      </div>
                      {entry.freeText && <p className="mt-1 text-foreground">{entry.freeText}</p>}
                      {entry.appliedAdjustments.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {entry.appliedAdjustments.map((adj) => (
                            <span key={adj.field} className="rounded-full bg-mint px-2 py-0.5 text-[10px] font-semibold text-safe">
                              {adj.label}: {adj.from}{adj.unit} → {adj.to}{adj.unit}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold text-ocean">
                Your community reports ({userReports.length})
              </span>
              {userReports.length === 0 ? (
                <p className="rounded-xl border border-border bg-surface-subtle px-3 py-2.5 text-[11px] text-muted-foreground">
                  No community reports submitted yet. Use the &quot;Report an issue&quot; button on the map to share a street update.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {userReports.map((rep) => {
                    const st = computeReportStatus(rep, nowMs);
                    return (
                      <div key={rep.id} className="rounded-xl border border-border bg-surface-subtle p-2.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-ocean truncate">
                            {getCategoryMeta(rep.category).label}
                          </span>
                          <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-urban">
                            {STATUS_LABELS[st]}
                          </span>
                        </div>
                        <p className="mt-0.5 text-muted-foreground truncate">{rep.streetName} · {rep.confirmations} confirmation{rep.confirmations === 1 ? "" : "s"}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
        {step === 0 && (
          <div className="mt-3">
            <h3 className="font-display text-lg font-bold text-ocean">
              How do you like to walk at night?
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Your preferences dynamically adjust how CamZen scores every 50m segment in Camden.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {(["pedestrian", "wheelchair", "cyclist", "sensory_sensitive"] as TravelMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...prefs,
                      travelMode: m,
                      stepFree: m === "wheelchair" ? true : prefs.stepFree,
                      avoidLoudRoads: m === "sensory_sensitive" ? true : prefs.avoidLoudRoads,
                    })
                  }
                  className={`rounded-xl px-2.5 py-2 text-left text-[11px] font-semibold transition-colors ${
                    activeMode === m
                      ? "bg-safe text-safe-foreground"
                      : "border border-border bg-surface-subtle text-ocean hover:border-urban/50"
                  }`}
                >
                  {TRAVEL_MODE_LABELS[m]}
                </button>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <label
                data-demo-target="pref-bright"
                className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-surface-subtle p-3"
              >
                <div>
                  <div className="text-xs font-semibold text-foreground">Prefer bright main roads</div>
                  <div className="text-[11px] text-muted-foreground">
                    Raises street-lighting weight in route scores
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.brightMainRoads}
                  onChange={(e) => onChange({ ...prefs, brightMainRoads: e.target.checked })}
                  className="h-4 w-4 accent-[var(--safe)]"
                />
              </label>

              <label
                data-demo-target="pref-crime"
                className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-surface-subtle p-3"
              >
                <div>
                  <div className="text-xs font-semibold text-foreground">Avoid crime hotspots</div>
                  <div className="text-[11px] text-muted-foreground">
                    Raises police incident &amp; phone-snatch penalty
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.avoidCrime}
                  onChange={(e) => onChange({ ...prefs, avoidCrime: e.target.checked })}
                  className="h-4 w-4 accent-[var(--safe)]"
                />
              </label>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="mt-3">
            <h3 className="font-display text-lg font-bold text-ocean">
              Comfort &amp; accessibility
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Uses Defra road-noise data and 1,220 mapped sets of Camden steps.
            </p>
            <div className="mt-4 space-y-2">
              <label
                data-demo-target="pref-stepfree"
                className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-surface-subtle p-3"
              >
                <div>
                  <div className="text-xs font-semibold text-foreground">Avoid loud / rowdy roads</div>
                  <div className="text-[11px] text-muted-foreground">
                    Penalises stretches ≥70 dB on main arteries
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.avoidLoudRoads}
                  onChange={(e) => onChange({ ...prefs, avoidLoudRoads: e.target.checked })}
                  className="h-4 w-4 accent-[var(--safe)]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-surface-subtle p-3">
                <div>
                  <div className="text-xs font-semibold text-foreground">Step-free walking</div>
                  <div className="text-[11px] text-muted-foreground">
                    Heavily penalises segments with stairs or steps
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.stepFree}
                  onChange={(e) => onChange({ ...prefs, stepFree: e.target.checked })}
                  className="h-4 w-4 accent-[var(--safe)]"
                />
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-3">
            <h3 className="font-display text-lg font-bold text-ocean">
              Streets I don&apos;t like
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Tap any street on the map to mark it dim red and warn routes away from it.
            </p>
            <button
              type="button"
              onClick={() => {
                onChange({ ...prefs, onboardingDone: true });
                onStartBlockMode();
              }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-risk/40 bg-risk/10 py-2.5 text-xs font-semibold text-risk hover:bg-risk/16"
            >
              <MapPinOff className="h-4 w-4" />
              Tap a street on the map to block it
            </button>

            {prefs.blockedStreets.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {prefs.blockedStreets.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...prefs,
                        blockedStreets: prefs.blockedStreets.filter((s) => s !== st),
                      })
                    }
                    className="flex items-center gap-1 rounded-full bg-risk/20 px-2.5 py-1 text-[11px] font-medium text-risk"
                  >
                    {st}
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? "w-6 bg-safe" : "w-2 bg-secondary"
                }`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 0 | 1 | 2)}
                className="rounded-xl bg-secondary px-3.5 py-2 text-xs font-semibold text-ocean"
              >
                Back
              </button>
            )}
            {step < 2 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as 0 | 1 | 2)}
                className="rounded-xl bg-safe px-4 py-2 text-xs font-bold text-safe-foreground"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="rounded-xl bg-safe px-4 py-2 text-xs font-bold text-safe-foreground"
              >
                Save profile
              </button>
            )}
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
}