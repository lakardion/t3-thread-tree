import type { Group, LinearKeyState } from "../shared/tree.ts";
import { FACETS, GROUP_FACETS, type Condition, type FacetId, type GroupFacet, type View } from "../shared/views.ts";
import type { ActiveView } from "./active-view.ts";
import { facetValues, matches, nodesOf } from "./match.ts";
import type { Rule } from "./prefs.ts";
import { facetOrder } from "./view.ts";

export type Option = { key: string; label: string };

/** The facets whose thread values may be several: the PR facets and Watched label. The others give one value to a thread. */
const MANY = new Set<FacetId>(["pr", "checks", "review", "label"]);

/**
 * What the page sends to `/events`. `data`: `linear=1`, the Linear project and milestone of each thread. `tree`:
 * `tree=linear`, the Linear layout. Group by Linear project needs both. A Linear project condition and the Filter menu
 * need the data only, while the key works.
 */
export function linearParams(p: {
  group: string;
  conditions: Condition[];
  linearKey: LinearKeyState | undefined;
  menuOpened: boolean;
}): { data: boolean; tree: boolean } {
  const tree = p.group === "linear" && p.linearKey !== "no-key";
  const wanted = p.menuOpened || p.conditions.some((c) => c.facet === "linear");
  return { data: tree || (p.linearKey === "ok" && wanted), tree };
}

/** The values of one facet, in menu order. A value in `held` that no list has goes last, labelled by its key. */
export function facetOptions(
  facet: FacetId,
  projects: Group[],
  labels: string[],
  rules: readonly Rule[],
  held: readonly string[] = [],
): Option[] {
  const seen = new Map<string, Option>();
  const see = (key: string, label = key) => seen.has(key) || seen.set(key, { key, label });
  const nodes = projects.flatMap((p) => nodesOf(p).map((t) => ({ t, p })));
  let listed: Option[];
  if (facet === "t3") {
    for (const p of projects) if (p.kind === "project") see(p.id, p.label);
    for (const { t } of nodes) if (t.t3Project) see(t.t3Project.id, t.t3Project.label);
    listed = [...seen.values()];
  } else if (facet === "linear") {
    for (const { t } of nodes) if (t.linear?.project) see(t.linear.project.id, t.linear.project.name);
    listed = [...seen.values(), { key: "none", label: "No project" }];
  } else if (facet === "key") {
    for (const { t } of nodes) if (t.key) see(t.key);
    listed = [...seen.values()].toSorted((a, b) => a.key.localeCompare(b.key));
    listed.push({ key: "none", label: "No key" });
  } else if ((GROUP_FACETS as readonly FacetId[]).includes(facet)) {
    for (const { t, p } of nodes) for (const v of facetValues(t, facet, p)) see(v);
    listed = facetOrder(facet as GroupFacet, labels, [...seen.keys()]);
    if (facet === "stack" && rules.find((r) => r.id === "stack")?.on === false)
      listed = listed.filter((o) => o.key !== "virtual" && o.key !== "joined");
  } else listed = [...(FACETS[facet].values ?? [])];
  const known = new Set(listed.map((o) => o.key));
  return [...listed, ...held.filter((v) => !known.has(v)).map((key) => ({ key, label: key }))];
}

/**
 * The threads each value of `facet` would show: the unsettled, unheld nodes that pass every condition except the one on
 * `facet`, counted once for each value they hold.
 */
export function valueCounts(facet: FacetId, projects: Group[], conditions: Condition[]): Map<string, number> {
  const rest = conditions.filter((c) => c.facet !== facet);
  const counts = new Map<string, number>();
  for (const p of projects)
    for (const t of nodesOf(p))
      if (matches(t, rest, p))
        for (const v of new Set(facetValues(t, facet, p))) counts.set(v, (counts.get(v) ?? 0) + 1);
  return counts;
}

/** The keys a condition passes. No condition passes all. */
export const letsThrough = (c: Condition | undefined, keys: readonly string[]): string[] =>
  keys.filter((k) => !c || c.values.includes(k) === (c.op === "is"));

/**
 * Whether two conditions are one filter. On a one-value facet, when they pass the same keys. On a many-value facet,
 * "is not [merged]" and "is [the others]" match different threads, so only an equal op and value set is the same.
 */
function sameFilter(facet: FacetId, a: Condition | undefined, b: Condition | undefined, keys: readonly string[]) {
  if (MANY.has(facet))
    return !a || !b
      ? a === b
      : a.op === b.op && a.values.length === b.values.length && a.values.every((v) => b.values.includes(v));
  const all = [...new Set([...keys, ...(a?.values ?? []), ...(b?.values ?? [])])];
  return letsThrough(a, all).join() === letsThrough(b, all).join();
}

/**
 * Sets the one condition of `facet`. An empty `c` is no condition. Values keep the order of `keys`. The facet's tweak
 * drops when the result is the same filter as the view's own, and else takes the place of the old tweak.
 */
export function setCondition(
  active: ActiveView,
  view: View,
  facet: FacetId,
  c: Condition | null,
  keys: readonly string[],
): ActiveView {
  const next =
    c && c.values.length > 0
      ? { ...c, values: [...keys.filter((k) => c.values.includes(k)), ...c.values.filter((v) => !keys.includes(v))] }
      : null;
  const saved = view.conditions.find((x) => x.facet === facet);
  const others = active.tweaks.filter((t) => t.facet !== facet);
  if (sameFilter(facet, saved, next ?? undefined, keys)) return { ...active, tweaks: others };
  const tweak = { facet, condition: next };
  const at = active.tweaks.findIndex((t) => t.facet === facet);
  return { ...active, tweaks: at < 0 ? [...others, tweak] : active.tweaks.map((t, i) => (i === at ? tweak : t)) };
}

export const tweakFacets = (active: ActiveView): FacetId[] => active.tweaks.map((t) => t.facet);

const part = (labels: string[], word: string) =>
  labels.length > 0 ? `${labels[0]}${labels.length > 1 ? ` +${labels.length - 1}` : ""} ${word}` : "";

/** The change of a facet that the view holds, in plain words, for example "Snoozed shown, Idle hidden". */
export function tweakText(
  saved: Condition | undefined,
  current: Condition | undefined,
  options: readonly Option[],
): string {
  const keys = options.map((o) => o.key);
  const was = letsThrough(saved, keys);
  const now = letsThrough(current, keys);
  const named = (list: string[]) => list.map((k) => options.find((o) => o.key === k)!.label);
  return (
    [
      part(named(now.filter((k) => !was.includes(k))), "shown"),
      part(named(was.filter((k) => !now.includes(k))), "hidden"),
    ]
      .filter(Boolean)
      .join(", ") || "changed"
  );
}
