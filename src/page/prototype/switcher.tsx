/**
 * Floating bar that cycles the prototype variants. Alt+←/→ also cycle: bare arrows belong to the PR graph card.
 * Portaled to `body` at the highest z-index so no menu, dialog or toast covers it.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { ALL, enabled, getVariant, setVariant, subscribe } from "./variants.ts";

function step(by: number) {
  const i = ALL.indexOf(getVariant());
  setVariant(ALL[(i + by + ALL.length) % ALL.length].key);
}

export function PrototypeSwitcher() {
  const v = useSyncExternalStore(subscribe, getVariant);
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      if (
        e.target instanceof Element &&
        e.target.closest("input, textarea, [contenteditable], [role=menu], [role=dialog], [role=listbox]")
      )
        return;
      e.preventDefault();
      step(e.key === "ArrowLeft" ? -1 : 1);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  if (!enabled) return null;
  return createPortal(
    <div
      className="fixed bottom-4 left-1/2 flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2 rounded-2xl bg-black/90 px-2 py-1.5 text-xs text-white shadow-xl ring-1 ring-white/20"
      style={{ zIndex: 2147483647 }}
    >
      <button
        type="button"
        className="rounded p-1 hover:bg-white/15"
        onClick={() => step(-1)}
        aria-label="Previous variant"
      >
        <ChevronLeft className="size-4" />
      </button>
      <div className="flex min-w-0 flex-col items-center">
        <span className="truncate font-medium">{[v.key, v.name, v.model].filter(Boolean).join(" · ")}</span>
        <span className="truncate text-white/70">{v.idea}</span>
      </div>
      <button type="button" className="rounded p-1 hover:bg-white/15" onClick={() => step(1)} aria-label="Next variant">
        <ChevronRight className="size-4" />
      </button>
      <span className="text-white/50">⌥←/→</span>
    </div>,
    document.body,
  );
}
