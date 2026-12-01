import { arrayMove } from "@dnd-kit/helpers";

import type { Rule } from "./prefs.ts";

const OFF = {
  lineage: "Launched threads no longer group under the thread that started them.",
  review: "Review threads go to their stack, or stay loose.",
  stack: "Stacked threads no longer group by stack.",
} as const;

/** One line for each difference from the default placement; empty means the default. */
export const ruleChanges = (rules: Rule[]): string[] => {
  const at = (id: Rule["id"]) => rules.findIndex((r) => r.id === id);
  const on = (id: Rule["id"]) => rules[at(id)].on;
  const out: string[] = [];
  if (on("review") && on("stack") && at("review") > at("stack"))
    out.push("A review thread in a PR stack shows in its stack, not in Reviews.");
  for (const id of ["lineage", "review", "stack"] as const) if (!on(id)) out.push(OFF[id]);
  return out;
};

/** Moves a rule from position `from` to `to` (0 to 1) among the rules after the first; `lineage` stays first. */
export const moveRule = (rules: Rule[], from: number, to: number): Rule[] => [
  rules[0],
  ...arrayMove(rules.slice(1), from, to),
];
