import * as v from "valibot";

import { ConditionSchema, FACET_IDS, type Condition, type FacetId, type View } from "../shared/views.ts";
import type { Codec } from "./prefs.ts";

export const VIEW_KEY = "thread-tree:view";

const TweakSchema = v.object({ facet: v.picklist(FACET_IDS), condition: v.nullable(ConditionSchema) });
const ActiveViewSchema = v.object({ id: v.string(), tweaks: v.array(TweakSchema) });

/** A change of one facet that the view did not save. `condition` is null when the saved condition is removed. */
export type Tweak = { facet: FacetId; condition: Condition | null };
export type ActiveView = { id: string; tweaks: Tweak[] };

export const ALL: ActiveView = { id: "all", tweaks: [] };

/** The active view, stored as JSON. Bad or missing data reads as "All" with no tweak. */
export const activeView = (): Codec<ActiveView> => ({
  parse: (raw) => {
    try {
      const r = v.safeParse(ActiveViewSchema, JSON.parse(raw ?? "null"));
      return r.success ? r.output : ALL;
    } catch {
      return ALL;
    }
  },
  format: (a) => JSON.stringify(a),
});

/** The view of `a` (All when the id is unknown) and its conditions with the tweaks applied. */
export function resolveView(a: ActiveView, views: readonly View[]): { view: View; conditions: Condition[] } {
  const view = views.find((w) => w.id === a.id) ?? views[0];
  const conditions = a.tweaks.reduce(
    (cs, t) => [...cs.filter((c) => c.facet !== t.facet), ...(t.condition ? [t.condition] : [])],
    view.conditions,
  );
  return { view, conditions };
}

/** Writes the view from the old filter when none is stored, then removes the old filter and snoozed keys. */
export function migrateView(s: {
  load: (k: string) => string | null;
  save: (k: string, v: string) => void;
  forget: (k: string) => void;
}) {
  if (s.load(VIEW_KEY) === null)
    s.save(VIEW_KEY, JSON.stringify(s.load("thread-tree:filter") === "needs" ? { ...ALL, id: "needs" } : ALL));
  s.forget("thread-tree:filter");
  s.forget("thread-tree:snoozed");
}
