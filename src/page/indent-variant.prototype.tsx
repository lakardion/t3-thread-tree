/**
 * PROTOTYPE, throwaway: nested-group indent and stack PR chain below 720 px.
 * `?indent=` A today · B tight steps · C rail only, no step.
 * `?chain=` wrap (today) · line (own line under the head) · scroll (one line, scrolls) · short (first … last).
 * The row itself is pinned to row variant C by the bar.
 */
const q = new URLSearchParams(location.search);
const IND = ["A", "B", "C"] as const;
const CH = ["wrap", "line", "scroll", "short"] as const;
type I = (typeof IND)[number];
type C = (typeof CH)[number];
const IND_NAMES: Record<I, string> = { A: "Today", B: "Tight steps", C: "Rail only" };

export const IND_V: I = (IND as readonly string[]).includes(q.get("indent") ?? "") ? (q.get("indent") as I) : "A";
export const CH_V: C = (CH as readonly string[]).includes(q.get("chain") ?? "") ? (q.get("chain") as C) : "wrap";

export const iv = (m: Partial<Record<I, string>>) => m[IND_V] ?? "";
export const cv = (m: Partial<Record<C, string>>) => m[CH_V] ?? "";

const cycle = <T extends string>(param: string, keys: readonly T[], cur: T, d: number) => {
  const u = new URL(location.href);
  u.searchParams.set(param, keys[(keys.indexOf(cur) + d + keys.length) % keys.length]!);
  u.searchParams.set("variant", "C");
  location.href = u.toString();
};

export function IndentVariantBar() {
  return (
    <div className="fixed bottom-12 left-1/2 z-[999] flex -translate-x-1/2 items-center gap-3 rounded-full bg-sky-800 px-3 py-1 font-mono text-xs whitespace-nowrap text-white shadow-lg">
      <button onClick={() => cycle("indent", IND, IND_V, -1)}>◀</button>
      <span>
        indent {IND_V} ({IND_NAMES[IND_V]})
      </span>
      <button onClick={() => cycle("indent", IND, IND_V, 1)}>▶</button>
      <span className="opacity-50">|</span>
      <button onClick={() => cycle("chain", CH, CH_V, -1)}>◀</button>
      <span>chain {CH_V}</span>
      <button onClick={() => cycle("chain", CH, CH_V, 1)}>▶</button>
    </div>
  );
}
