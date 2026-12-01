import type { Group, Status, ThreadNode } from "../shared/tree.ts";
import type { Condition, FacetId } from "../shared/views.ts";
import { stackRuns } from "./format.ts";

/** The Status facet value of a thread status: the key of its status section, with Idle and Snoozed apart. */
const statusKey = (s: Status): string =>
  s === "interrupted" ? "failed" : s === "starting" || s === "blocked" ? "working" : s;

/** The values of one facet of a node. `project` is the top-level group that holds it. */
export function facetValues(t: ThreadNode, facet: FacetId, project?: Group): string[] {
  if (t.run && (facet === "linear" || facet === "thread")) return [facet === "linear" ? "none" : "no"];
  const each = (value: (p: ThreadNode["prs"][number]) => string) => (t.prs.length > 0 ? t.prs.map(value) : ["none"]);
  switch (facet) {
    case "status":
      return [statusKey(t.status)];
    case "stack":
      return [t.stack ? "pr" : (t.branch?.kind ?? "none")];
    case "bottom":
      return [t.stack?.pos === 1 || t.branch?.pos === 1 ? "yes" : "no"];
    case "pr":
      return each((p) => (p.draft && p.state === "open" ? "draft" : p.state));
    case "checks":
      return each((p) => p.checks ?? "none");
    case "review":
      return each((p) => p.review ?? "none");
    case "conflicts":
      return [t.prs.some((p) => p.conflicting) ? "conflicting" : "clean"];
    case "label": {
      /** Lower case, so that a condition value is the key of a Watched label section. */
      const names = new Set(t.prs.flatMap((p) => p.labels.map((l) => l.name.toLowerCase())));
      return names.size > 0 ? [...names] : ["none"];
    }
    case "t3":
      /** "none" only fills a call with no project, which no group facet makes. */
      return [t.t3Project?.id ?? project?.id ?? "none"];
    case "linear":
      return [t.linear?.project?.id ?? "none"];
    case "key":
      return [t.key ?? "none"];
    case "thread":
      return [t.review ? "yes" : "no"];
  }
}

/** "is" passes when a value is in the condition, "is not" when none is. */
export const passes = (c: Condition, values: string[]): boolean =>
  values.some((v) => c.values.includes(v)) === (c.op === "is");

/** Whether a node passes every condition. Settled threads, held rows, Lineage headers and Map headers never match. */
export const matches = (t: ThreadNode, conditions: Condition[], project: Group): boolean =>
  !t.settled && !t.held && !t.map?.header && conditions.every((c) => passes(c, facetValues(t, c.facet, project)));

const subtree = (t: ThreadNode): ThreadNode[] => [t, ...t.children.flatMap(subtree)];
export const nodesOf = (b: Group): ThreadNode[] => [...b.groups.flatMap(nodesOf), ...b.threads.flatMap(subtree)];

/**
 * The unit match. `matched` holds the id of every matching node. `projects` keeps each block that holds a matched
 * node whole, as the same objects, and drops the groups left with no block. A block is a stack run or a top-level node.
 */
export function matchView(projects: Group[], conditions: Condition[]): { projects: Group[]; matched: Set<string> } {
  const matched = new Set<string>();
  for (const p of projects) for (const t of nodesOf(p)) if (matches(t, conditions, p)) matched.add(t.id);
  const holds = (t: ThreadNode) => subtree(t).some((x) => matched.has(x.id));
  const keep = (b: Group): Group[] => {
    const groups = stackRuns(b.groups).flatMap((run) =>
      run[0].stack ? (run.some((g) => nodesOf(g).some((t) => matched.has(t.id))) ? run : []) : run.flatMap(keep),
    );
    const threads = b.threads.filter(holds);
    return groups.length > 0 || threads.length > 0 ? [{ ...b, groups, threads }] : [];
  };
  return { projects: projects.flatMap(keep), matched };
}
