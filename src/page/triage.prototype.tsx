/**
 * PROTOTYPE, throwaway. Six looks for the Triage card in a narrow window, switched by `?variant=`:
 * A current card, B compact float, C bottom dock, D fold to a strip, E compact in the flow,
 * F a bottom drawer (vaul) that peeks and snaps open.
 * B to E apply only at 720 px and below; above, every variant shows the current card.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

export const VARIANTS = ["A", "B", "C", "D", "E", "F"] as const;
export type Variant = (typeof VARIANTS)[number];
const NAMES: Record<Variant, string> = {
  A: "Current",
  B: "Compact float",
  C: "Bottom dock",
  D: "Fold to strip",
  E: "Compact in flow",
  F: "Bottom drawer",
};

export const variant = (): Variant => {
  const v = new URLSearchParams(location.search).get("variant");
  return VARIANTS.includes(v as Variant) ? (v as Variant) : "A";
};

const QUERY = "(max-width: 720px)";

/** True at 720 px and below. */
export function useNarrow() {
  const [narrow, setNarrow] = useState(() => matchMedia(QUERY).matches);
  useEffect(() => {
    const m = matchMedia(QUERY);
    const on = () => setNarrow(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return narrow;
}

function go(d: number) {
  const p = new URLSearchParams(location.search);
  const i = VARIANTS.indexOf(variant());
  p.set("variant", VARIANTS[(i + d + VARIANTS.length) % VARIANTS.length]!);
  location.search = p.toString();
}

export function Switcher() {
  const v = variant();
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "[") go(-1);
      if (e.key === "]") go(1);
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  return (
    <div className="fixed top-2 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-full bg-fuchsia-700 px-2 py-1 text-xs font-medium text-white shadow-lg">
      <button className="rounded-full p-1 hover:bg-white/20" aria-label="Previous variant" onClick={() => go(-1)}>
        <ChevronLeft className="size-4" />
      </button>
      <span>
        {v} ({NAMES[v]}) · [ ]
      </span>
      <button className="rounded-full p-1 hover:bg-white/20" aria-label="Next variant" onClick={() => go(1)}>
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}
