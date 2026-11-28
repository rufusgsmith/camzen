import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { CommunityMarkerCard } from "@/components/CommunityMarkerCard";
import { ComparisonSheet } from "@/components/ComparisonSheet";
import { DemoOverlay } from "@/components/DemoOverlay";
import { HavenGuidanceBar } from "@/components/HavenGuidanceBar";
import { JourneyFeedbackSheet } from "@/components/JourneyFeedbackSheet";
import { LayersPanel, ProfileModal, SharePanel } from "@/components/Panels";
import { ReportIssueSheet, type LocationPickMode } from "@/components/ReportIssueSheet";
import { TopBar } from "@/components/TopBar";
import { DataProvider, useCamdenData } from "@/context/DataProvider";
import { DEMO_JOURNEYS } from "@/data/journeys";
import { useDemoPlayer } from "@/hooks/useDemoPlayer";
import {
  applyReportAction,
  DEFAULT_WEIGHTS,
  filterCommunityReports,
  getEffectiveWeights,
  mergeOrCreateReport,
  reassessRoutesWithReports,
} from "@/lib/communityIntelligence";
import { bearingDeg } from "@/lib/geo";
import { isOpen, sliderMinutesToDate } from "@/lib/openingHours";
import {
  computeFollowedForwardReroute,
  computeNearestSafeHavenGuidance,
  scoreRoute,
} from "@/lib/routeScoring";
import type {
  CommunityFilters,
  CommunityReport,
  InterpretedReport,
  JourneyFeedbackEntry,
  PreferenceSuggestion,
} from "@/types/community";
import type { ActiveGuidance, LayerVisibility, LngLat, ProfilePrefs } from "@/types/safestride";

const CamdenMap = lazy(() => import("@/components/CamdenMap"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CamZen — Night-Time Safe Walking in Camden" },
      {
        name: "description",
        content:
          "Compare Camden's fastest vs safest well-lit walking routes, see live open Safe Havens, and get guided to safety in one tap.",
      },
      { property: "og:title", content: "CamZen — Night-Time Safe Walking in Camden" },
      {
        property: "og:description",
        content:
          "Compare Camden's fastest vs safest well-lit walking routes, see live open Safe Havens, and get guided to safety in one tap.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SafeStridePage,
});

const PREFS_KEY = "safestride_camden_prefs_v1";
const THEME_KEY = "safestride_camden_theme_v1";
const REPORTS_KEY = "camzen_community_reports_v1";
const FEEDBACK_KEY = "camzen_feedback_history_v1";

const DEFAULT_PREFS: ProfilePrefs = {
  brightMainRoads: true,
  avoidCrime: true,
  avoidLoudRoads: false,
  stepFree: false,
  blockedStreets: [],
  onboardingDone: false,
  travelMode: "pedestrian",
  weights: { ...DEFAULT_WEIGHTS },
};

const DEFAULT_LAYERS: LayerVisibility = {
  safeHavens: "all",
  policeStations: true,
  streetLights: true,
  crimeHotspots: true,
  phoneSnatches: false,
  bikeTheft: false,
  loudRoads: false,
  steps: false,
  communityReports: true,
};

const DEFAULT_COMMUNITY_FILTERS: CommunityFilters = {
  group: "all",
  status: "all",
  maxAgeHours: "all",
  relevantOnly: false,
};

function SafeStrideApp() {
  const { datasets, spatial, ready, error } = useCamdenData();
  // Fetch the map chunk alongside the data rather than waiting for the data to finish first
  useEffect(() => {
    void import("@/components/CamdenMap");
  }, []);
  const [journeyId, setJourneyId] = useState(DEMO_JOURNEYS[0]!.id);
  // Default to "Leave now"; users can optionally pick a planned departure time in the route bar
  const [timeMode, setTimeMode] = useState<"now" | "custom">("now");
  const [nowDate, setNowDate] = useState<Date>(() => sliderMinutesToDate(300));
  const [timeOffsetMin, setTimeOffsetMin] = useState(300);
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
  const [prefs, setPrefs] = useState<ProfilePrefs>(DEFAULT_PREFS);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [activePanel, setActivePanel] = useState<"layers" | "profile" | "share" | null>(null);
  const [blockStreetMode, setBlockStreetMode] = useState(false);
  const [guidance, setGuidance] = useState<ActiveGuidance | null>(null);
  const [sharedContacts, setSharedContacts] = useState<string[]>([]);
  const [flyToSpot, setFlyToSpot] = useState<{ coords: LngLat; zoom?: number; seq: number } | null>(
    null,
  );
  const [communityReports, setCommunityReports] = useState<CommunityReport[]>([]);
  const [communityFilters, setCommunityFilters] = useState<CommunityFilters>(
    DEFAULT_COMMUNITY_FILTERS,
  );
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [reportLocationMode, setReportLocationMode] = useState<LocationPickMode>("route");
  const [draftReportCoords, setDraftReportCoords] = useState<LngLat | null>(null);
  const [draftReportText, setDraftReportText] = useState("");
  const [feedbackSheetOpen, setFeedbackSheetOpen] = useState(false);
  const [feedbackPreset, setFeedbackPreset] = useState<{
    text: string;
    tags: string[];
    simulated?: boolean;
  } | null>(null);
  const [feedbackHistory, setFeedbackHistory] = useState<JourneyFeedbackEntry[]>([]);

  // Hydrate saved profile preferences from localStorage safely after mount
  useEffect(() => {
    setNowDate(new Date());
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) setPrefs({ ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<ProfilePrefs>) });
      const savedTheme = localStorage.getItem(THEME_KEY);
      if (savedTheme === "dark" || savedTheme === "light") {
        setTheme(savedTheme);
      }
      const savedReports = localStorage.getItem(REPORTS_KEY);
      if (savedReports) setCommunityReports(JSON.parse(savedReports) as CommunityReport[]);
      const savedFeedback = localStorage.getItem(FEEDBACK_KEY);
      if (savedFeedback) setFeedbackHistory(JSON.parse(savedFeedback) as JourneyFeedbackEntry[]);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  }, []);

  const updatePrefs = useCallback((next: ProfilePrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveReports = useCallback((next: CommunityReport[]) => {
    setCommunityReports(next);
    try {
      localStorage.setItem(REPORTS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveFeedbackHistory = useCallback((next: JourneyFeedbackEntry[]) => {
    setFeedbackHistory(next);
    try {
      localStorage.setItem(FEEDBACK_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const journey = useMemo(
    () => DEMO_JOURNEYS.find((j) => j.id === journeyId) ?? DEMO_JOURNEYS[0]!,
    [journeyId],
  );

  const selectedDate = useMemo(
    () => (timeMode === "now" ? nowDate : sliderMinutesToDate(timeOffsetMin)),
    [timeMode, nowDate, timeOffsetMin],
  );

  // 6pm = 0.35, 9pm = 0.72, 11pm–4am = 1.0
  const nightIntensity = useMemo(() => {
    if (timeMode === "custom") {
      return Math.min(1, 0.35 + (timeOffsetMin / 300) * 0.65);
    }
    const h = selectedDate.getHours() + selectedDate.getMinutes() / 60;
    if (h >= 23 || h < 5) return 1;
    if (h >= 18) return Math.min(1, 0.35 + ((h - 18) / 5) * 0.65);
    return 0.4;
  }, [timeMode, timeOffsetMin, selectedDate]);

  const openHavensCount = useMemo(() => {
    if (!datasets) return 0;
    return datasets.safeHavens.features.filter((h) =>
      isOpen(h.properties.opening_hours, selectedDate),
    ).length;
  }, [datasets, selectedDate]);

  const fastestAnalysis = useMemo(() => {
    if (!datasets || !spatial) return null;
    return scoreRoute(journey.fastest, datasets, spatial, selectedDate, prefs);
  }, [journey, datasets, spatial, selectedDate, prefs]);

  const safestAnalysis = useMemo(() => {
    if (!datasets || !spatial) return null;
    return scoreRoute(journey.safest, datasets, spatial, selectedDate, prefs);
  }, [journey, datasets, spatial, selectedDate, prefs]);

  const nowMs = selectedDate.getTime();
  const visibleCommunityReports = useMemo(
    () => filterCommunityReports(communityReports, communityFilters, prefs, selectedDate, nowMs),
    [communityReports, communityFilters, prefs, selectedDate, nowMs],
  );

  const reassessment = useMemo(() => {
    if (!fastestAnalysis || !safestAnalysis) return null;
    return reassessRoutesWithReports(
      journey.fastest,
      journey.safest,
      fastestAnalysis,
      safestAnalysis,
      communityReports,
      prefs,
      selectedDate,
      nowMs,
    );
  }, [journey, fastestAnalysis, safestAnalysis, communityReports, prefs, selectedDate, nowMs]);

  const selectedReport = useMemo(
    () => communityReports.find((r) => r.id === selectedReportId) ?? null,
    [communityReports, selectedReportId],
  );

  const resolveStreetName = useCallback(
    (coords: LngLat): string => {
      const nearby = spatial?.lights.queryRadius(coords, 60);
      return nearby?.[0]?.properties.street || "Camden Street";
    },
    [spatial],
  );

  const openReportSheet = useCallback(
    (initialText = "") => {
      const mid =
        journey.safest.coordinates[Math.floor(journey.safest.coordinates.length * 0.45)] ??
        journey.from.coords;
      setDraftReportCoords(mid);
      setDraftReportText(initialText);
      setReportLocationMode("route");
      setSelectedReportId(null);
      setReportSheetOpen(true);
    },
    [journey],
  );

  const handleSubmitReport = useCallback(
    (payload: {
      coordinates: LngLat;
      streetName: string;
      interpreted: InterpretedReport;
      photoDataUrl?: string;
    }) => {
      const { reports: nextReports, affectedReport } = mergeOrCreateReport(
        communityReports,
        payload,
        Date.now(),
      );
      saveReports(nextReports);
      setLayers((l) => ({ ...l, communityReports: true }));
      setReportSheetOpen(false);
      setSelectedReportId(affectedReport.id);
      handleFlyToSpot(affectedReport.coordinates, 15.8);
    },
    [communityReports, saveReports],
  );

  const handleReportAction = useCallback(
    (reportId: string, action: "confirm" | "resolve" | "flag_incorrect") => {
      saveReports(applyReportAction(communityReports, reportId, action, Date.now()));
    },
    [communityReports, saveReports],
  );

  const handleCompleteFeedback = useCallback(
    (payload: {
      rating: number;
      tags: string[];
      freeText: string;
      acceptedSuggestions: PreferenceSuggestion[];
      simulated?: boolean;
    }) => {
      if (payload.acceptedSuggestions.length > 0) {
        const currentW = getEffectiveWeights(prefs);
        const nextW = { ...currentW };
        for (const s of payload.acceptedSuggestions) {
          nextW[s.field] = s.to;
        }
        updatePrefs({
          ...prefs,
          weights: nextW,
          avoidLoudRoads: nextW.quietRouteWeight >= 7 ? true : prefs.avoidLoudRoads,
        });
      }
      const entry: JourneyFeedbackEntry = {
        id: `fb-${Date.now()}`,
        journeyId: journey.id,
        journeyLabel: journey.label,
        createdAt: Date.now(),
        rating: payload.rating,
        tags: payload.tags,
        freeText: payload.freeText,
        appliedAdjustments: payload.acceptedSuggestions,
        ...(payload.simulated ? { simulated: true } : {}),
      };
      saveFeedbackHistory([entry, ...feedbackHistory]);
      setFeedbackSheetOpen(false);
      setFeedbackPreset(null);
    },
    [prefs, updatePrefs, journey, feedbackHistory, saveFeedbackHistory],
  );

  const handleFlyToSpot = useCallback((coords: LngLat, zoom = 16.3) => {
    setFlyToSpot((prev) => ({ coords, zoom, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleGuideToHaven = useCallback(() => {
    if (!datasets || !spatial) return;
    const midIdx = Math.floor(journey.safest.coordinates.length * 0.45);
    const origin = journey.safest.coordinates[midIdx] ?? journey.from.coords;
    setGuidance(computeNearestSafeHavenGuidance(origin, datasets, spatial, selectedDate));
  }, [datasets, spatial, journey, selectedDate]);

  const handleFeelFollowed = useCallback(() => {
    if (!datasets || !spatial) return;
    const coords = journey.fastest.coordinates;
    const midIdx = Math.floor(coords.length * 0.45);
    const origin = coords[midIdx] ?? journey.from.coords;
    const ahead = coords[Math.min(coords.length - 1, midIdx + 3)] ?? journey.to.coords;
    const travelBearing = bearingDeg(origin, ahead);
    setGuidance(
      computeFollowedForwardReroute(origin, travelBearing, datasets, spatial, selectedDate),
    );
  }, [datasets, spatial, journey, selectedDate]);

  const handleBlockStreet = useCallback(
    (street: string) => {
      if (prefs.blockedStreets.includes(street)) return;
      updatePrefs({ ...prefs, blockedStreets: [...prefs.blockedStreets, street] });
    },
    [prefs, updatePrefs],
  );

  const handleSelectHaven = useCallback(
    (havenId: string) => {
      const found = datasets?.safeHavens.features.find((h) => h.properties.id === havenId);
      if (found) handleFlyToSpot(found.geometry.coordinates, 16);
    },
    [datasets, handleFlyToSpot],
  );

  const handleToggleSharedContact = useCallback((name: string) => {
    setSharedContacts((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name],
    );
  }, []);

  const setDemoTimeOffsetMin = useCallback((min: number) => {
    setTimeOffsetMin(min);
    setTimeMode("custom");
  }, []);

  const demo = useDemoPlayer({
    ready,
    datasets,
    spatial,
    journeys: DEMO_JOURNEYS,
    journey,
    fastestAnalysis,
    safestAnalysis,
    timeOffsetMin,
    layers,
    prefs,
    activePanel,
    guidance,
    setJourneyId,
    setTimeOffsetMin: setDemoTimeOffsetMin,
    setLayers,
    setPrefs: updatePrefs,
    setActivePanel,
    setGuidance,
    setBlockStreetMode,
  });

  const outroStats = useMemo(() => {
    const fast = fastestAnalysis;
    const safe = safestAnalysis;
    const minutesAdded = fast && safe ? Math.max(0, safe.durationMin - fast.durationMin) : 0;
    const incidentDropPct =
      fast && safe && fast.crimeIncidents > 0
        ? Math.max(
            0,
            Math.round(((fast.crimeIncidents - safe.crimeIncidents) / fast.crimeIncidents) * 100),
          )
        : 0;
    return {
      minutesAdded,
      incidentDropPct,
      openHavensCount: safe?.openHavensNearby ?? openHavensCount,
    };
  }, [fastestAnalysis, safestAnalysis, openHavensCount]);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-background text-foreground">
      {ready && datasets && spatial && fastestAnalysis && safestAnalysis ? (
        <ClientOnly fallback={<div className="absolute inset-0 bg-background" />}>
          <Suspense fallback={<div className="absolute inset-0 bg-background" />}>
            <CamdenMap
              datasets={datasets}
              spatial={spatial}
              journey={journey}
              fastestAnalysis={fastestAnalysis}
              safestAnalysis={safestAnalysis}
              selectedDate={selectedDate}
              nightIntensity={nightIntensity}
              layers={layers}
              guidance={guidance}
              flyToSpot={flyToSpot}
              blockStreetMode={blockStreetMode}
              blockedStreets={prefs.blockedStreets}
              theme={theme}
              onBlockStreet={handleBlockStreet}
              onSelectHaven={handleSelectHaven}
              communityReports={visibleCommunityReports}
              selectedReportId={selectedReportId}
              reportPickMode={reportSheetOpen && reportLocationMode === "map"}
              draftReportCoords={draftReportCoords}
              recommendedRouteKey={reassessment?.recommendedKey ?? "safest"}
              onPickReportCoords={(coords) => setDraftReportCoords(coords)}
              onSelectReport={(id) => {
                setSelectedReportId(id);
                const found = communityReports.find((r) => r.id === id);
                if (found) handleFlyToSpot(found.coordinates, 15.9);
              }}
              demoActive={demo.active}
              demoCamera={demo.camera}
              demoWalker={demo.walker}
              demoRouteReveal={demo.routeReveal}
              demoHighlightCoords={demo.highlightSpot?.segmentCoords ?? null}
              demoTargetHavenId={demo.targetHavenId}
            />
          </Suspense>
        </ClientOnly>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-background">
          {error ? (
            <p className="rounded-xl border border-risk/40 bg-risk/15 px-4 py-2 text-sm text-risk">
              {error}
            </p>
          ) : null}
        </div>
      )}

      <TopBar
        journeys={DEMO_JOURNEYS}
        activeJourneyId={journey.id}
        onSelectJourney={(id) => {
          setJourneyId(id);
          setGuidance(null);
        }}
        onFocusPlace={(place) => handleFlyToSpot(place.coords, 15.5)}
        onOpenLayers={() => setActivePanel("layers")}
        onOpenProfile={() => setActivePanel("profile")}
        theme={theme}
        onToggleTheme={toggleTheme}
        blockStreetMode={blockStreetMode}
        onExitBlockMode={() => setBlockStreetMode(false)}
        timeMode={timeMode}
        timeOffsetMin={timeOffsetMin}
        selectedDate={selectedDate}
        openHavensCount={openHavensCount}
        totalHavens={datasets?.safeHavens.features.length ?? 17}
        onSelectLeaveNow={() => {
          setNowDate(new Date());
          setTimeMode("now");
        }}
        onSelectCustomTime={(nextMin) => {
          setTimeOffsetMin(nextMin);
          setTimeMode("custom");
        }}
        onStartDemo={demo.start}
        demoActive={demo.active}
      />

      {/* Compact floating map action pills (Waze / Google Maps inspired) */}
      {!reportSheetOpen && !demo.active && (
        <div className="pointer-events-none fixed right-3 bottom-44 z-30 flex flex-col items-end gap-2 sm:right-5 sm:bottom-48">
          <button
            type="button"
            onClick={() => openReportSheet()}
            aria-label="Report a street issue"
            className="surface-elevated pointer-events-auto flex items-center gap-1.5 rounded-full border-caution/45 bg-surface px-3.5 py-2.5 text-xs font-bold text-ocean shadow-md transition-colors hover:border-caution hover:bg-mint/60"
          >
            <AlertTriangle className="h-4 w-4 text-caution" />
            <span>Report an issue</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedbackPreset(null);
              setFeedbackSheetOpen(true);
            }}
            aria-label="Finish journey"
            className="surface-elevated pointer-events-auto flex items-center gap-1.5 rounded-full border-safe/35 bg-surface px-3 py-2 text-xs font-semibold text-safe shadow-md transition-colors hover:bg-mint/60"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Finish journey</span>
          </button>
        </div>
      )}

      {/* Bottom floating controls stack */}
      <div
        className={`pointer-events-none fixed inset-x-0 z-30 flex flex-col gap-2 px-0 sm:px-5 ${
          demo.active ? "bottom-20 sm:bottom-24" : "bottom-0 sm:pb-4"
        }`}
      >
        {selectedReport && !reportSheetOpen && (
          <div className="pointer-events-auto mx-auto flex w-full max-w-xl justify-center px-3 sm:px-0">
            <CommunityMarkerCard
              report={selectedReport}
              nowMs={Date.now()}
              onAction={handleReportAction}
              onClose={() => setSelectedReportId(null)}
            />
          </div>
        )}

        <div className="pointer-events-auto mx-auto flex w-full max-w-xl flex-col gap-2 px-3 sm:px-0">
          <HavenGuidanceBar
            guidance={guidance}
            onGuideToHaven={handleGuideToHaven}
            onFeelFollowed={handleFeelFollowed}
            onShareLive={() => setActivePanel("share")}
            sharedCount={sharedContacts.length}
            onDismiss={() => setGuidance(null)}
            demoActive={demo.active}
            demoPulseFollowed={demo.pulseFollowed}
          />
        </div>

        {fastestAnalysis && safestAnalysis && (
          <div className="pointer-events-auto mx-auto w-full max-w-xl">
            <ComparisonSheet
              fastest={fastestAnalysis}
              safest={safestAnalysis}
              onFlyToSpot={(coords) => handleFlyToSpot(coords, 16.4)}
              forceCollapsed={Boolean(guidance)}
              reassessment={reassessment}
              onFinishJourney={() => {
                setFeedbackPreset(null);
                setFeedbackSheetOpen(true);
              }}
              demoExpanded={
                demo.sheetMode === "expanded"
                  ? true
                  : demo.sheetMode === "collapsed"
                    ? false
                    : null
              }
              demoHighlightHeadline={demo.highlightHeadline}
            />
          </div>
        )}
      </div>

      {activePanel === "layers" && (
        <LayersPanel
          layers={layers}
          onChange={setLayers}
          onClose={() => setActivePanel(null)}
          communityFilters={communityFilters}
          onChangeCommunityFilters={setCommunityFilters}
          totalReports={communityReports.length}
          visibleReports={visibleCommunityReports.length}
        />
      )}

      {activePanel === "share" && (
        <SharePanel
          journeyLabel={journey.label}
          etaMin={safestAnalysis?.durationMin ?? 22}
          sharedWith={sharedContacts}
          onToggleContact={handleToggleSharedContact}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === "profile" && (
        <ProfileModal
          prefs={prefs}
          onChange={updatePrefs}
          onStartBlockMode={() => {
            setActivePanel(null);
            setBlockStreetMode(true);
          }}
          onClose={() => setActivePanel(null)}
          feedbackHistory={feedbackHistory}
          userReports={communityReports.filter((r) => r.submittedByUser)}
          onResetLearnedPrefs={() =>
            updatePrefs({ ...prefs, weights: { ...DEFAULT_WEIGHTS } })
          }
          onDeleteFeedbackHistory={() => saveFeedbackHistory([])}
        />
      )}

      {reportSheetOpen && draftReportCoords && (
        <ReportIssueSheet
          selectedCoords={draftReportCoords}
          streetName={resolveStreetName(draftReportCoords)}
          routeCoords={journey.safest.coordinates}
          locationMode={reportLocationMode}
          initialDescription={draftReportText}
          onChangeLocationMode={setReportLocationMode}
          onPickCoords={setDraftReportCoords}
          onSubmit={handleSubmitReport}
          onClose={() => setReportSheetOpen(false)}
        />
      )}

      {feedbackSheetOpen && (
        <JourneyFeedbackSheet
          journeyLabel={journey.label}
          currentWeights={getEffectiveWeights(prefs)}
          initialFreeText={feedbackPreset?.text ?? ""}
          initialTags={feedbackPreset?.tags ?? []}
          simulated={Boolean(feedbackPreset?.simulated)}
          onComplete={handleCompleteFeedback}
          onConvertToReport={(draftText) => {
            setFeedbackSheetOpen(false);
            openReportSheet(draftText);
          }}
          onClose={() => {
            setFeedbackSheetOpen(false);
            setFeedbackPreset(null);
          }}
        />
      )}

      <DemoOverlay
        active={demo.active}
        paused={demo.paused}
        progress={demo.progress}
        sceneIndex={demo.sceneIndex}
        totalScenes={demo.totalScenes}
        caption={demo.caption}
        tapEvent={demo.tapEvent}
        redVignette={demo.redVignette}
        highlightSpot={demo.highlightSpot}
        walkReassurance={demo.walkReassurance}
        arrivalHaven={demo.arrivalHaven}
        showOutro={demo.showOutro}
        outroStats={outroStats}
        onTogglePause={demo.togglePause}
        onNextScene={demo.nextScene}
        onReplay={demo.replay}
        onExit={demo.exit}
      />
    </main>
  );
}

function SafeStridePage() {
  return (
    <DataProvider>
      <SafeStrideApp />
    </DataProvider>
  );
}
