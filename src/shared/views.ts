import * as v from "valibot";

/** The facets a view condition can name, in menu order. */
export const FACET_IDS = [
  "status",
  "stack",
  "bottom",
  "pr",
  "checks",
  "review",
  "conflicts",
  "t3",
  "linear",
  "key",
  "thread",
  "label",
] as const;
export type FacetId = (typeof FACET_IDS)[number];

export const BUILT_IN_VIEW_IDS = ["all", "needs"] as const;

const ConditionSchema = v.object({
  facet: v.picklist(FACET_IDS),
  op: v.picklist(["is", "isNot"]),
  values: v.pipe(v.array(v.string()), v.minLength(1)),
});

/** The name must already be trimmed: the page trims it before it saves. */
export const SavedViewSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1), v.notValues(BUILT_IN_VIEW_IDS)),
  name: v.pipe(
    v.string(),
    v.minLength(1),
    v.check((s) => s === s.trim()),
    v.check((s) => Array.from(s).length <= 40),
  ),
  conditions: v.pipe(
    v.array(ConditionSchema),
    v.check((cs) => new Set(cs.map((c) => c.facet)).size === cs.length),
  ),
});

export type Condition = v.InferOutput<typeof ConditionSchema>;
export type SavedView = v.InferOutput<typeof SavedViewSchema>;
