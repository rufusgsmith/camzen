import { useEffect, useRef, useState } from "react";
import { ChevronUp, Info, Shield } from "lucide-react";
import {
  MAP_SYMBOL_ITEMS,
  ROUTE_LEGEND_ITEMS,
  type LegendItem,
  type SymbolItem,
} from "@/lib/routeLegend";

function RouteSwatch({ swatch }: { swatch: LegendItem["swatch"] }) {
  if (swatch === "solid-safe") {
    return <span className="inline-block h-1.5 w-6 shrink-0 rounded-full bg-safe" />;
  }
  if (swatch === "solid-caution") {
    return <span className="inline-block h-1.5 w-6 shrink-0 rounded-full bg-caution" />;
  }
  if (swatch === "solid-risk") {
    return <span className="inline-block h-1.5 w-6 shrink-0 rounded-full bg-risk" />;
  }
  if (swatch === "dashed-urban") {
    return (
      <span className="inline-block h-0 w-6 shrink-0 border-t-[3px] border-dashed border-urban" />
    );
  }
  if (swatch === "pulse-risk") {
    return (
      <span className="inline-flex w-6 shrink-0 items-center justify-center">
        <span className="h-2 w-6 rounded-full bg-risk/30 p-0.5">
          <span className="block h-1 w-full rounded-full bg-risk" />
        </span>
      </span>
    );
  }
  return <span className="inline-block h-1.5 w-6 shrink-0 rounded-full bg-fresh" />;
}

function SymbolSwatch({ kind }: { kind: SymbolItem["kind"] }) {
  if (kind === "haven-open") {
    return (
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-fresh/45" />
        <span className="relative flex h-4 w-4 items-center justify-center rounded-full border border-surface bg-safe text-safe-foreground">
          <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="currentColor" aria-hidden="true">
            <path d="M12 3 3 10.5h2.5V20h13v-9.5H21L12 3zm0 13.8-2.6-2.4a1.8 1.8 0 0 1 2.6-2.5 1.8 1.8 0 0 1 2.6 2.5L12 16.8z" />
          </svg>
        </span>
      </span>
    );
  }
  if (kind === "haven-closed") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center">
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-muted-foreground/70 text-surface">
          <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="currentColor" aria-hidden="true">
            <path d="M12 3 3 10.5h2.5V20h13v-9.5H21L12 3z" />
          </svg>
        </span>
      </span>
    );
  }
  if (kind === "police") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center">
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-urban text-urban-foreground">
          <Shield className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
        </span>
      </span>
    );
  }
  if (kind === "lights") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center">
        <span className="h-3 w-3 rounded-full bg-caution/55 ring-2 ring-caution/25" />
      </span>
    );
  }
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center">
      <span className="h-3 w-3 rounded-full bg-risk/55 ring-2 ring-risk/25" />
    </span>
  );
}

export function RouteLegend() {
  const [expanded, setExpanded] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [expanded]);

  const inspectedId = activeId ?? pinnedId;
  const allItems = [...ROUTE_LEGEND_ITEMS, ...MAP_SYMBOL_ITEMS];
  const inspectedItem = allItems.find((item) => item.id === inspectedId) ?? null;

  const handleToggleItem = (id: string) => {
    setPinnedId((prev) => (prev === id ? null : id));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label="Route legend"
        title="Route legend"
        className={`surface-elevated flex h-11 w-9 max-sm:h-9 max-sm:w-8 items-center justify-center rounded-xl transition-colors sm:w-10 ${
          expanded
            ? "border-safe bg-mint text-safe"
            : "text-ocean hover:border-urban hover:text-urban"
        }`}
      >
        <Info className="h-4 w-4" />
      </button>

      {expanded && (
        <aside
          aria-label="Route colour legend"
          className="surface-elevated absolute top-[calc(100%+8px)] right-0 z-50 max-h-[calc(100dvh-110px)] w-[272px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl p-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-safe" />
              <h2 className="font-display text-xs font-bold text-ocean">Route & Map Legend</h2>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Collapse route legend"
              aria-expanded={true}
              className="rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mb-2 text-[11px] leading-snug text-muted-foreground">
            Hover or tap any item below — or any route line on the map — to see why it has that colour.
          </p>

          <ul className="space-y-1">
            {ROUTE_LEGEND_ITEMS.map((item) => {
              const isSelected = inspectedId === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveId(item.id)}
                    onMouseLeave={() => setActiveId(null)}
                    onFocus={() => setActiveId(item.id)}
                    onBlur={() => setActiveId(null)}
                    onClick={() => handleToggleItem(item.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                      isSelected ? "bg-mint text-mint-foreground" : "hover:bg-muted/70"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <RouteSwatch swatch={item.swatch} />
                      <span className="truncate font-medium text-foreground">{item.label}</span>
                    </span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">{item.short}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="mt-2 border-t border-surface-border pt-2">
            <div className="mb-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              Map symbols
            </div>
            <div className="grid grid-cols-2 gap-1">
              {MAP_SYMBOL_ITEMS.map((item) => {
                const isSelected = inspectedId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveId(item.id)}
                    onMouseLeave={() => setActiveId(null)}
                    onFocus={() => setActiveId(item.id)}
                    onBlur={() => setActiveId(null)}
                    onClick={() => handleToggleItem(item.id)}
                    className={`flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-left transition-colors ${
                      isSelected ? "bg-mint text-mint-foreground" : "hover:bg-muted/70"
                    }`}
                  >
                    <SymbolSwatch kind={item.kind} />
                    <span className="truncate text-[11px] font-medium text-foreground">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {inspectedItem && (
            <div
              role="status"
              className="mt-2 rounded-xl bg-mint/80 px-2.5 py-2 text-[11px] leading-snug text-mint-foreground"
            >
              <div className="font-semibold text-ocean">{inspectedItem.label}</div>
              <p className="mt-0.5">{inspectedItem.detail}</p>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}