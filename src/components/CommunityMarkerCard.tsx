import { AlertTriangle, CheckCircle2, Clock, Filter, Flag, ShieldCheck, ThumbsUp, X } from "lucide-react";
import {
  computeReportStatus,
  getCategoryMeta,
  REPORT_GROUPS,
  STATUS_LABELS,
  TRAVEL_MODE_LABELS,
} from "@/lib/communityIntelligence";
import type { CommunityFilters, CommunityReport, ReportGroup, ReportStatus } from "@/types/community";

function formatRelative(ts: number, nowMs: number): string {
  const mins = Math.max(0, Math.round((nowMs - ts) / 60_000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

interface CommunityMarkerCardProps {
  report: CommunityReport;
  nowMs: number;
  onAction: (reportId: string, action: "confirm" | "resolve" | "flag_incorrect") => void;
  onClose: () => void;
}

export function CommunityMarkerCard({ report, nowMs, onAction, onClose }: CommunityMarkerCardProps) {
  const status = computeReportStatus(report, nowMs);
  const meta = getCategoryMeta(report.category);
  const isUrgent = report.severity === "urgent";

  return (
    <div className="surface-elevated w-full max-w-md rounded-2xl p-3.5 shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                status === "officially_corroborated"
                  ? "bg-safe/15 text-safe"
                  : status === "community_corroborated"
                    ? "bg-urban/15 text-urban"
                    : status === "conflicting"
                      ? "bg-risk/15 text-risk"
                      : status === "resolved"
                        ? "bg-mint text-safe"
                        : "bg-caution/15 text-caution"
              }`}
            >
              {STATUS_LABELS[status]}
            </span>
            <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {report.source === "official" ? "Official council" : "Community"}
            </span>
            {report.simulated && (
              <span className="rounded-full bg-urban/15 px-2 py-0.5 text-[10px] font-semibold text-urban">
                Simulated demo
              </span>
            )}
          </div>
          <h4 className="font-display mt-1 text-sm font-bold text-ocean">{meta.label}</h4>
          <p className="text-[11px] text-muted-foreground">{report.streetName}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close issue details"
          className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-foreground">{report.description}</p>

      {report.photoDataUrl && (
        <img
          src={report.photoDataUrl}
          alt="Reported street condition"
          className="mt-2 h-24 w-full rounded-xl object-cover border border-border"
        />
      )}

      <div className="mt-2.5 flex flex-wrap gap-1">
        {report.affectedModes.map((m) => (
          <span key={m} className="rounded-full bg-mint px-2 py-0.5 text-[10px] font-medium text-ocean">
            {TRAVEL_MODE_LABELS[m]}
          </span>
        ))}
        {isUrgent && (
          <span className="flex items-center gap-1 rounded-full bg-risk/15 px-2 py-0.5 text-[10px] font-semibold text-risk">
            <AlertTriangle className="h-3 w-3" />
            Urgent
          </span>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <Clock className="h-3 w-3" />
          Reported {formatRelative(report.createdAt, nowMs)}
        </span>
        <span>Last confirmed {formatRelative(report.lastConfirmedAt, nowMs)}</span>
        <span className="font-semibold text-ocean">
          {report.confirmations} independent {report.confirmations === 1 ? "confirmation" : "confirmations"}
        </span>
      </div>

      {status !== "resolved" && status !== "expired" && (
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onAction(report.id, "confirm")}
            className="flex items-center justify-center gap-1 rounded-xl bg-safe/12 px-2 py-2 text-[11px] font-semibold text-safe hover:bg-safe/20"
          >
            <ThumbsUp className="h-3 w-3" />
            Still present
          </button>
          <button
            type="button"
            onClick={() => onAction(report.id, "resolve")}
            className="flex items-center justify-center gap-1 rounded-xl bg-mint px-2 py-2 text-[11px] font-semibold text-ocean hover:bg-mint/80"
          >
            <CheckCircle2 className="h-3 w-3" />
            Issue resolved
          </button>
          <button
            type="button"
            onClick={() => onAction(report.id, "flag_incorrect")}
            className="flex items-center justify-center gap-1 rounded-xl bg-risk/10 px-2 py-2 text-[11px] font-semibold text-risk hover:bg-risk/18"
          >
            <Flag className="h-3 w-3" />
            Incorrect
          </button>
        </div>
      )}
    </div>
  );
}

interface CommunityFilterPopoverProps {
  filters: CommunityFilters;
  totalCount: number;
  visibleCount: number;
  onChange: (next: CommunityFilters) => void;
}

export function CommunityFilterControls({
  filters,
  totalCount,
  visibleCount,
  onChange,
}: CommunityFilterPopoverProps) {
  return (
    <div className="mt-2.5 rounded-2xl border border-border bg-surface-subtle p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-ocean">
          <Filter className="h-3.5 w-3.5 text-urban" />
          Community report filters
        </span>
        <span className="text-[10px] font-mono text-muted-foreground">
          Showing {visibleCount} of {totalCount}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <select
          aria-label="Filter community reports by category"
          value={filters.group}
          onChange={(e) => onChange({ ...filters, group: e.target.value as ReportGroup | "all" })}
          className="rounded-xl border border-border bg-surface px-2 py-1.5 text-[11px] text-foreground"
        >
          <option value="all">All categories</option>
          {REPORT_GROUPS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter community reports by verification status"
          value={filters.status}
          onChange={(e) => onChange({ ...filters, status: e.target.value as ReportStatus | "all" })}
          className="rounded-xl border border-border bg-surface px-2 py-1.5 text-[11px] text-foreground"
        >
          <option value="all">All statuses</option>
          {(Object.keys(STATUS_LABELS) as ReportStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between gap-2">
        <select
          aria-label="Filter community reports by age"
          value={String(filters.maxAgeHours)}
          onChange={(e) =>
            onChange({
              ...filters,
              maxAgeHours: e.target.value === "all" ? "all" : Number(e.target.value),
            })
          }
          className="rounded-xl border border-border bg-surface px-2 py-1.5 text-[11px] text-foreground"
        >
          <option value="all">Any age</option>
          <option value="6">Last 6 hours</option>
          <option value="24">Last 24 hours</option>
          <option value="72">Last 3 days</option>
        </select>

        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-ocean">
          <input
            type="checkbox"
            checked={filters.relevantOnly}
            onChange={(e) => onChange({ ...filters, relevantOnly: e.target.checked })}
            className="h-3.5 w-3.5 accent-[var(--safe)]"
          />
          <ShieldCheck className="h-3.5 w-3.5 text-safe" />
          Relevant to me
        </label>
      </div>
    </div>
  );
}