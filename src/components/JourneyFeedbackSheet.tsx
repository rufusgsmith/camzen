import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Check,
  Loader2,
  Pencil,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { interpretJourneyFeedback } from "@/lib/communityAi.functions";
import type {
  InterpretedFeedback,
  PreferenceSuggestion,
  PreferenceWeights,
} from "@/types/community";

const FEEDBACK_OPTIONS = [
  "The route suited my needs",
  "The journey was too long",
  "The streets were too noisy",
  "The lighting was inadequate",
  "The pavement was difficult to navigate",
  "The route was too crowded",
  "I felt uncomfortable",
  "I preferred having Safe Havens nearby",
  "Bicycle parking was unsuitable",
  "The accessibility information was incorrect",
  "Other feedback",
];

interface JourneyFeedbackSheetProps {
  journeyLabel: string;
  currentWeights: PreferenceWeights;
  initialFreeText?: string;
  initialTags?: string[];
  initialRating?: number;
  simulated?: boolean;
  onComplete: (payload: {
    rating: number;
    tags: string[];
    freeText: string;
    acceptedSuggestions: PreferenceSuggestion[];
    simulated?: boolean;
  }) => void;
  onConvertToReport: (draftText: string) => void;
  onClose: () => void;
}

export function JourneyFeedbackSheet({
  journeyLabel,
  currentWeights,
  initialFreeText = "",
  initialTags = [],
  initialRating = 4,
  simulated = false,
  onComplete,
  onConvertToReport,
  onClose,
}: JourneyFeedbackSheetProps) {
  const interpretFn = useServerFn(interpretJourneyFeedback);
  const [rating, setRating] = useState(initialRating);
  const [selectedTags, setSelectedTags] = useState<string[]>(initialTags);
  const [freeText, setFreeText] = useState(initialFreeText);
  const [loading, setLoading] = useState(false);
  const [interpreted, setInterpreted] = useState<InterpretedFeedback | null>(null);
  const [editableSuggestions, setEditableSuggestions] = useState<PreferenceSuggestion[]>([]);
  const [editing, setEditing] = useState(false);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleSubmitFeedback = async () => {
    setLoading(true);
    try {
      const res = await interpretFn({
        data: {
          rating,
          tags: selectedTags,
          freeText: freeText.trim(),
          currentWeights,
        },
      });
      setInterpreted(res);
      setEditableSuggestions(res.suggestions);
    } finally {
      setLoading(false);
    }
  };

  const updateSuggestionValue = (idx: number, nextVal: number) => {
    setEditableSuggestions((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, to: nextVal } : s)),
    );
  };

  const handleAccept = () => {
    onComplete({
      rating,
      tags: selectedTags,
      freeText: freeText.trim(),
      acceptedSuggestions: editableSuggestions,
      ...(simulated ? { simulated: true } : {}),
    });
  };

  const handleDismissSuggestions = () => {
    onComplete({
      rating,
      tags: selectedTags,
      freeText: freeText.trim(),
      acceptedSuggestions: [],
      ...(simulated ? { simulated: true } : {}),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/30 p-3 backdrop-blur-[2px] sm:items-center">
      <div className="surface-elevated w-full max-w-md rounded-3xl p-4 max-h-[85vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-base font-bold text-ocean">How was your journey?</h3>
              {simulated && (
                <span className="rounded-full bg-urban/15 px-2 py-0.5 text-[10px] font-semibold text-urban">
                  Simulated
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {journeyLabel} · Private to your device
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss journey feedback"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!interpreted ? (
          <div className="mt-3 space-y-3">
            {/* 1-5 rating */}
            <div className="flex items-center justify-between rounded-2xl border border-border bg-surface-subtle px-3 py-2.5">
              <span className="text-xs font-semibold text-ocean">Overall rating</span>
              <div className="flex items-center gap-1" role="radiogroup" aria-label="Journey rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    aria-label={`${n} out of 5`}
                    className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
                      n <= rating
                        ? "bg-safe text-safe-foreground"
                        : "bg-surface text-muted-foreground hover:text-ocean"
                    }`}
                  >
                    <Star className="h-4 w-4" fill={n <= rating ? "currentColor" : "none"} />
                  </button>
                ))}
              </div>
            </div>

            {/* Selectable feedback chips */}
            <div className="flex flex-wrap gap-1.5">
              {FEEDBACK_OPTIONS.map((opt) => {
                const active = selectedTags.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => toggleTag(opt)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? "bg-safe text-safe-foreground"
                        : "border border-border bg-surface-subtle text-foreground hover:border-urban/50"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {/* Optional free-text */}
            <div>
              <label htmlFor="journey-feedback-text" className="mb-1 block text-[11px] font-semibold text-ocean">
                Optional note
              </label>
              <textarea
                id="journey-feedback-text"
                rows={2}
                value={freeText}
                onChange={(e) => setFreeText(e.target.value)}
                placeholder="e.g. The route was fine, but I would prefer quieter streets even if it takes a little longer."
                className="w-full rounded-2xl border border-border bg-surface-subtle px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-urban focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-2xl border border-border bg-surface-subtle px-4 py-2.5 text-xs font-semibold text-muted-foreground hover:text-ocean"
              >
                Skip
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleSubmitFeedback}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-safe py-2.5 text-xs font-bold text-safe-foreground hover:bg-safe/90 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analysing feedback...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Submit feedback
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="rounded-2xl border border-safe/35 bg-mint/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-ocean">
                <Sparkles className="h-4 w-4 text-safe" />
                CamZen has learned something about your preferences
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{interpreted.summary}</p>

              {editableSuggestions.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {editableSuggestions.map((s, idx) => {
                    const isDetour = s.field === "maxDetourMin";
                    return (
                      <div key={s.field} className="rounded-xl bg-surface px-3 py-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-ocean">{s.label}</span>
                          <span className="font-mono font-bold text-safe">
                            {s.from}
                            {s.unit} → {s.to}
                            {s.unit}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{s.reason}</p>
                        {editing && (
                          <input
                            type="range"
                            min={isDetour ? 2 : 1}
                            max={isDetour ? 15 : 10}
                            value={s.to}
                            onChange={(e) => updateSuggestionValue(idx, Number(e.target.value))}
                            aria-label={`Adjust ${s.label}`}
                            className="mt-1.5 h-1.5 w-full cursor-pointer accent-[var(--safe)]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 rounded-xl bg-surface px-3 py-2 text-xs text-muted-foreground">
                  No preference weight changes needed right now.
                </p>
              )}

              <p className="mt-2.5 text-[10px] text-muted-foreground">
                Optional weights only — mandatory accessibility settings are never changed automatically.
              </p>
            </div>

            {interpreted.detectedStreetIssue && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-caution/40 bg-caution/10 p-3">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-caution" />
                  <div className="text-[11px] text-foreground">
                    <div className="font-semibold text-ocean">Mentioned a street issue?</div>
                    <div className="text-muted-foreground">
                      Personal feedback stays private. You can submit this separately as a community report.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onConvertToReport(interpreted.detectedStreetIssue!)}
                  className="shrink-0 rounded-xl bg-urban px-2.5 py-1.5 text-[11px] font-semibold text-urban-foreground"
                >
                  Report issue
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {editableSuggestions.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleAccept}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-safe px-3 py-2.5 text-xs font-bold text-safe-foreground hover:bg-safe/90"
                  >
                    <Check className="h-4 w-4" />
                    Accept changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing((e) => !e)}
                    className="flex items-center justify-center gap-1 rounded-2xl border border-border bg-surface-subtle px-3 py-2.5 text-xs font-semibold text-ocean"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {editing ? "Done" : "Edit"}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleDismissSuggestions}
                className="rounded-2xl border border-border bg-surface-subtle px-3 py-2.5 text-xs font-semibold text-muted-foreground hover:text-ocean"
              >
                {editableSuggestions.length > 0 ? "Dismiss" : "Done"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}