/**
 * PROTOTYPE, throwaway: four thread-row layouts under 720 px, picked by `?variant=`.
 * A today (3 lines) · B two lines · C one line that sheds · D fluid wrap, no tiers.
 */
import { useEffect, useState } from "react";

const KEYS = ["A", "B", "C", "D"] as const;
type V = (typeof KEYS)[number];
const NAMES: Record<V, string> = {
  A: "Today: 3 lines",
  B: "Two lines",
  C: "One line, sheds",
  D: "Fluid wrap",
};

export const ROW_V: V = (KEYS as readonly string[]).includes(new URLSearchParams(location.search).get("variant") ?? "")
  ? (new URLSearchParams(location.search).get("variant") as V)
  : "A";

export const rv = (m: Partial<Record<V, string>>) => m[ROW_V] ?? "";

export function RowVariantBar() {
  const [w, setW] = useState(innerWidth);
  useEffect(() => {
    const on = () => setW(innerWidth);
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  const go = (d: number) => {
    const u = new URL(location.href);
    u.searchParams.set("variant", KEYS[(KEYS.indexOf(ROW_V) + d + KEYS.length) % KEYS.length]!);
    location.href = u.toString();
  };
  return (
    <div className="fixed bottom-3 left-1/2 z-[999] flex -translate-x-1/2 items-center gap-2 rounded-full bg-fuchsia-700 px-3 py-1 font-mono text-xs text-white shadow-lg">
      <button onClick={() => go(-1)}>◀</button>
      <span>
        {ROW_V} ({NAMES[ROW_V]}) · {w}px
      </span>
      <button onClick={() => go(1)}>▶</button>
    </div>
  );
}
