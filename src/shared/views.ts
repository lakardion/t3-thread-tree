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

export const ConditionSchema = v.object({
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

type FacetValue = { key: string; label: string };

/** The label of each facet and, when its values are fixed, the values in order, most urgent first. */
export const FACETS: Record<FacetId, { label: string; values?: readonly FacetValue[] }> = {
  status: {
    label: "Status",
    values: [
      { key: "needs-input", label: "Needs input" },
      { key: "plan-ready", label: "Plan ready" },
      { key: "your-turn", label: "Your turn" },
      { key: "failed", label: "Failed" },
      { key: "working", label: "Working" },
      { key: "idle", label: "Idle" },
      { key: "snoozed", label: "Snoozed" },
      { key: "done", label: "Done" },
    ],
  },
  stack: {
    label: "Stack",
    values: [
      { key: "pr", label: "PR stack" },
      { key: "virtual", label: "Virtual stack" },
      { key: "joined", label: "Joined stack" },
      { key: "none", label: "None" },
    ],
  },
  bottom: {
    label: "Bottom of stack",
    values: [
      { key: "yes", label: "Yes" },
      { key: "no", label: "No" },
    ],
  },
  pr: {
    label: "PR state",
    values: [
      { key: "draft", label: "Draft" },
      { key: "open", label: "Open" },
      { key: "merged", label: "Merged" },
      { key: "closed", label: "Closed" },
      { key: "none", label: "No PR" },
    ],
  },
  checks: {
    label: "Checks",
    values: [
      { key: "failing", label: "Failing" },
      { key: "pending", label: "Pending" },
      { key: "passing", label: "Passing" },
      { key: "none", label: "None" },
    ],
  },
  review: {
    label: "Review",
    values: [
      { key: "changes-requested", label: "Changes requested" },
      { key: "review-required", label: "Review required" },
      { key: "approved", label: "Approved" },
      { key: "none", label: "None" },
    ],
  },
  conflicts: {
    label: "Conflicts",
    values: [
      { key: "conflicting", label: "Conflicting" },
      { key: "clean", label: "Clean" },
    ],
  },
  t3: { label: "T3 project" },
  linear: { label: "Linear project" },
  key: { label: "Issue key" },
  thread: {
    label: "Review thread",
    values: [
      { key: "yes", label: "Yes" },
      { key: "no", label: "No" },
    ],
  },
  label: { label: "Watched label" },
};

/** The facets that Group by offers besides None, T3 project and Linear project, in menu order. */
export const GROUP_FACETS = [
  "status",
  "stack",
  "pr",
  "checks",
  "review",
  "conflicts",
  "thread",
  "label",
] as const satisfies readonly FacetId[];
export type GroupFacet = (typeof GROUP_FACETS)[number];

export type View = SavedView;

/** The built-in views, always first. */
export const BUILT_IN_VIEWS: readonly View[] = [
  { id: "all", name: "All", conditions: [{ facet: "status", op: "isNot", values: ["snoozed"] }] },
  {
    id: "needs",
    name: "Needs you",
    conditions: [{ facet: "status", op: "is", values: ["needs-input", "plan-ready", "your-turn"] }],
  },
];
