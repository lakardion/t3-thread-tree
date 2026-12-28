/** The placement rules in default chain order. `on`: the default switch. `hint`: the one-line text for Settings. */
export const RULES = [
  {
    id: "lineage",
    label: "Lineage group",
    hint: "Launched threads and threads of the same T3 group go under the first thread.",
    on: true,
  },
  { id: "review", label: "Reviews", hint: "Review threads go in one Reviews group.", on: true },
  { id: "stack", label: "PR stack", hint: "Threads with stacked PRs go in their stack.", on: true },
] as const;
export type RuleId = (typeof RULES)[number]["id"];
