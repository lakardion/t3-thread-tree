/** Fake workflows for the workflow info prototype. Covers: with settings, no settings, no description, a long description, a schedule. */
import type { Field, Setting } from "../shared/workflow-start.ts";

export type ProtoSetting = Setting & { value?: unknown };

export type ProtoWorkflow = {
  name: string;
  /** The top-level workflow file, for the no-description hint. */
  file: string;
  fields: Field[];
  /** T3 trigger kinds. `manual` is a start by hand, `cron` a schedule, `webhook` a call from outside. */
  triggers: { kind: "manual" | "cron" | "webhook"; text: string }[];
  settings: ProtoSetting[];
  /** "What it does" paragraphs, or null when the file has no description. */
  what: string[] | null;
  needs: string[] | null;
};

/** Where a person can start a workflow that reads the field. */
export const FIELD_TEXT: Record<Field, string> = {
  threadId: "a thread",
  pr: "a PR",
  stack: "a PR stack",
  threadIds: "Looks done",
  project: "a project",
  text: "free text",
};

export const PROTO_WORKFLOWS: ProtoWorkflow[] = [
  {
    name: "pr-comments",
    file: "~/.t3/workflows/pr-comments.ts",
    fields: ["pr"],
    triggers: [{ kind: "manual", text: "Start by hand" }],
    settings: [
      { key: "settings/pr-comments/extra-prompt", field: "extra-prompt", type: "string", value: "Run bun run check." },
      { key: "settings/pr-comments/max-comments", field: "max-comments", type: "number" },
    ],
    what: [
      "Checks each open review comment of a PR with a critic agent. Then it fixes the valid ones in a new worktree and asks you before it pushes. It writes reply drafts and posts nothing.",
    ],
    needs: [
      "gh with access to the repo",
      "the t3 CLI at ~/.t3/bin/t3",
      "push access to the PR branch, which is not in a fork",
      "the project is a T3 project of the repo",
    ],
  },
  {
    name: "wrap-up",
    file: "~/.t3/workflows/wrap-up.ts",
    fields: ["threadIds"],
    triggers: [{ kind: "manual", text: "Start by hand" }],
    settings: [],
    what: [
      "Asks you once, then removes the worktree and local branch of each thread whose PR merged, and settles all the threads. A thread with uncommitted changes, an open or closed PR, or new commits keeps its worktree and branch.",
    ],
    needs: ["git and gh", "the t3 CLI at ~/.t3/bin/t3, or at T3_BIN"],
  },
  {
    name: "sentry-hook",
    file: "~/.t3/workflows/sentry-hook.ts",
    fields: ["project"],
    triggers: [{ kind: "webhook", text: "Webhook" }],
    settings: [{ key: "settings/sentry-hook/dry-run", field: "dry-run", type: "boolean", value: true }],
    what: null,
    needs: null,
  },
  {
    name: "morning-catch-up",
    file: "~/.t3/workflows/morning-catch-up.ts",
    fields: [],
    triggers: [{ kind: "cron", text: "Weekdays at 08:30" }],
    settings: [{ key: "settings/morning-catch-up/extra-prompt", field: "extra-prompt", type: "string" }],
    what: [
      "Lists the threads that look done, the threads that wait, and the paused runs. Then it asks you once. Your answer settles or snoozes the threads.",
    ],
    needs: ["the workflow file in a git checkout of the repo", "that checkout is a T3 project"],
  },
  {
    name: "land-stack",
    file: "~/.t3/workflows/land-stack.ts",
    fields: ["stack", "pr"],
    triggers: [{ kind: "manual", text: "Start by hand" }],
    settings: [
      { key: "settings/land-stack/extra-prompt", field: "extra-prompt", type: "string" },
      { key: "settings/land-stack/merge-method", field: "merge-method", type: "string", value: "squash" },
      { key: "settings/land-stack/wait-for-checks", field: "wait-for-checks", type: "boolean" },
      { key: "settings/land-stack/labels", field: "labels", type: "other" },
    ],
    what: [
      "Lands a PR stack from the bottom PR up, one squash merge at a time. An agent fixes each merge conflict. The run asks you only when a PR needs you: a draft, changes requested, failed checks, or a refused merge.",
      "After each merge it rebases the next PR onto the base branch and pushes it. Then it waits for the checks of that PR again. A PR that is already merged is skipped. A PR outside the stack is never touched.",
      "When the last PR merges, the run deletes the local branches of the stack and settles the threads that opened them. If a step fails, the run stops and keeps every branch, so you can continue from the PR that failed.",
    ],
    needs: [
      "gh with access to the repo",
      "the gh stack extension",
      "the project is a local checkout of the repo",
      "a clean working tree in that checkout",
      "merge rights on the base branch",
      "required checks that finish in less than 30 minutes",
    ],
  },
];
