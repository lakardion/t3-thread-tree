/** PROTOTYPE, throwaway. Floating bar that cycles `?variant=`. Alt+←/→ also cycle: bare arrows belong to the PR graph card. */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

import { stubCounts } from "./data.ts";
import { ALL, enabled, getVariant, setVariant, subscribe } from "./variants.ts";

const MODEL = { none: "", opus: "Claude Opus", sol: "Codex sol" };

function step(by: number) {
  const i = ALL.indexOf(getVariant());
  setVariant(ALL[(i + by + ALL.length) % ALL.length].key);
}

export function ProtoSwitcher() {
  const v = useSyncExternalStore(subscribe, getVariant);
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, [contenteditable]")) return;
      e.preventDefault();
      step(e.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (!enabled) return null;
  const n = stubCounts();
  return (
    <div className="fixed bottom-4 left-1/2 z-[100] flex max-w-[calc(100vw-32px)] -translate-x-1/2 flex-col items-center gap-1 rounded-2xl bg-black/90 px-3 py-2 text-xs text-white shadow-xl ring-1 ring-white/20">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="rounded p-1 hover:bg-white/15"
          onClick={() => step(-1)}
          aria-label="Previous variant"
        >
          <ChevronLeft className="size-4" />
        </button>
        <select
          className="max-w-[60vw] truncate rounded bg-white/10 px-2 py-1 font-medium"
          value={v.key}
          onChange={(e) => setVariant(e.target.value)}
        >
          {ALL.map((o) => (
            <option key={o.key} value={o.key} className="text-black">
              {o.key} · {o.model === "none" ? o.name : `${MODEL[o.model]} · ${o.name}`}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="rounded p-1 hover:bg-white/15"
          onClick={() => step(1)}
          aria-label="Next variant"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="max-w-[80vw] text-center text-white/70">{v.idea}</div>
      <div className="text-white/50">
        stub: {n.open} open shown · {n.bot} bot and {n.resolved} resolved hidden · Alt+←/→
      </div>
    </div>
  );
}
