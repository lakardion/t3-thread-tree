/**
 * PROTOTYPE, throwaway (filter-views ticket 006). Never merge to main.
 * `?variant=<key>` replaces the "All / Needs you" toggle and the Layout and Group menus
 * with one variant of the View UI. State is in memory only.
 */
import { useEffect, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";

import { variants as claudeVariants } from "./claude.tsx";
import { variants as codexVariants } from "./codex.tsx";

/** What a variant renders: the header controls, plus `listTop` (chips, empty state) above the list. */
export type VariantProps = { listTop: HTMLElement | null };
export type Variant = { key: string; name: string; model: string; Component: ComponentType<VariantProps> };

const ALL: Variant[] = [...claudeVariants, ...codexVariants];

export const protoVariant = new URLSearchParams(location.search).get("variant");

function go(key: string) {
  const url = new URL(location.href);
  url.searchParams.set("variant", key);
  location.assign(url);
}

function Switcher({ current }: { current: string }) {
  const i = Math.max(
    0,
    ALL.findIndex((v) => v.key === current),
  );
  const step = (d: number) => go(ALL[(i + d + ALL.length) % ALL.length]!.key);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, [contenteditable], [role=menu], [role=dialog], [role=listbox]")) return;
      if (e.key === "ArrowLeft" && e.altKey) step(-1);
      if (e.key === "ArrowRight" && e.altKey) step(1);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  const v = ALL[i];
  return createPortal(
    <div className="fixed bottom-4 left-1/2 z-[1000] flex -translate-x-1/2 items-center gap-2 rounded-full bg-black px-3 py-1.5 font-mono text-xs text-white shadow-lg">
      <button type="button" onClick={() => step(-1)} aria-label="Previous variant">
        ◀
      </button>
      <span>{v ? `${v.key} · ${v.name} · ${v.model}` : "no variants yet"}</span>
      <button type="button" onClick={() => step(1)} aria-label="Next variant">
        ▶
      </button>
      <span className="opacity-60">⌥←/⌥→</span>
    </div>,
    document.body,
  );
}

/** The header slot. The list-top slot is the `#proto-list-top` element that app.tsx renders above the list. */
export function ViewUiPrototype({ variant }: { variant: string }) {
  const [listTop, setListTop] = useState<HTMLElement | null>(null);
  useEffect(() => setListTop(document.getElementById("proto-list-top")), []);
  const v = ALL.find((x) => x.key === variant);
  return (
    <>
      {v ? <v.Component listTop={listTop} /> : <span>Unknown variant</span>}
      <Switcher current={variant} />
    </>
  );
}
