/** Serves the page with made-up threads, run through the real tree rules. No T3 needed. */
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import index from "../src/page/index.html";
import upNext from "../src/page/up-next.html";
import { buildLinearTree, buildTree, defaultRules, parseRules, prNode } from "../src/server/build-tree.ts";
import { cliPath } from "../src/server/cli.ts";
import { findRoutes } from "../src/server/find.ts";
import { lastMessageRoutes } from "../src/server/last-message.ts";
import { projectIcons } from "../src/server/project-icons.ts";
import { runItems } from "../src/server/runs.ts";
import { type CliRun, projectChoices, sendService } from "../src/server/send.ts";
import { settleRoutes } from "../src/server/settle.ts";
import { settledProjection, settledRevision, settledRoutes, settledSignature } from "../src/server/settled.ts";
import type { Pr, Project, RunsSnapshot, Thread } from "../src/server/t3.ts";
import { viewsRoutes } from "../src/server/views.ts";
import { launchList, scanAbout, scanFields, scanSettings, settingType } from "../src/server/workflow-start.ts";
import { workflowRoutes } from "../src/server/workflows.ts";
import type { LocalConfig, LocalState, ModelPick } from "../src/shared/model.ts";
import { parseScope, type GroupGraphPart, type PrGraphData } from "../src/shared/pr-graph-data.ts";
import { prId } from "../src/shared/pr-graph.ts";
import type { RuleId } from "../src/shared/rules.ts";
import { type CatchUp, parseLabels, type LinearIssue, type OpenComments } from "../src/shared/tree.ts";
import type { InstallState } from "../src/shared/workflows-install.ts";
import { decodeStress, decodeThreads, stressConfig, stressData, stressStep } from "./stress.ts";

const now = Date.now();
const ago = (min: number) => new Date(now - min * 60_000).toISOString();
const later = (h: number) => new Date(now + h * 3_600_000).toISOString();
const gh = (n: number) => `https://github.com/acme/storefront/pull/${n}`;

let seq = 0;
function t(title: string, over: Partial<Thread> = {}): Thread {
  seq += 1;
  return {
    id: `demo-${seq}`,
    projectId: "storefront",
    title,
    status: "completed",
    parentThreadId: null,
    sideChat: false,
    groupId: null,
    pending: null,
    guestMessages: null,
    activityRunStatus: null,
    blockedOnThreadWait: false,
    waitsOnBackground: false,
    hasPlan: false,
    interactionMode: null,
    latestRunCompletedAt: null,
    lastVisitedAt: null,
    activityRunStartedAt: null,
    latestRunStartedAt: null,
    settledAt: null,
    snoozedUntil: null,
    updatedAt: ago(seq * 7),
    gone: false,
    prs: [],
    lastError: null,
    lastErrorClass: null,
    lastErrorCode: null,
    limitResetAt: null,
    autoResume: false,
    stopRequested: false,
    model: null,
    branch: null,
    worktreePath: null,
    forkedFromThreadId: null,
    delegatedFromTitle: null,
    linkLabel: null,
    createdBy: null,
    creationSource: null,
    createdAt: ago(seq * 7 + 120),
    goal: null,
    tags: [],
    pinned: false,
    workflowRun: null,
    ...over,
  };
}

/** GitHub labels per PR. One very light and one very dark color, plus a label nobody watches. */
const RFR = { name: "ready-for-review", color: "0e8a16" };
const QA = { name: "needs-qa-on-staging-before-merge", color: "fef2c0" };
const DNM = { name: "do-not-merge", color: "1d1d1f" };
const SIZE = { name: "size:L", color: "ededed" };
const LABELS: Record<number, { name: string; color: string }[]> = {
  2102: [RFR, SIZE],
  2107: [RFR, QA],
  2104: [DNM],
  2088: [RFR],
  2095: [RFR],
  3002: [RFR],
  3003: [QA],
  3004: [RFR],
  3010: [RFR],
  4202: [RFR],
};

/** PRs with auto-merge on: 3020 is a lone row PR, 5101 and 5102 sit in a stack rail. */
const AUTO_MERGE = new Set([3020, 5101, 5102]);

/** Unanswered review comments per PR: several reviewers on 2088 and 5110, a single comment on 3001. */
const COMMENTS: Record<number, OpenComments> = {
  2088: {
    count: 5,
    by: [
      { name: "Ana Ruiz", count: 3 },
      { name: "Sam Okafor", count: 1 },
      { name: "lee-w", count: 1 },
    ],
  },
  3001: { count: 1, by: [{ name: "Sam Okafor", count: 1 }] },
  5110: {
    count: 3,
    by: [
      { name: "Ana Ruiz", count: 2 },
      { name: "Priya Nair", count: 1 },
    ],
  },
};

/** A four-PR stack spread over four issue keys. */
const STACK = [2101, 2102, 2104, 2107];
const pr = (n: number, source: string, state = "open", over: Partial<Pr> = {}): Pr => ({
  n,
  url: gh(n),
  host: "github.com",
  repository: "",
  updatedAt: "",
  syncedAt: "",
  source,
  state,
  draft: null,
  checks: null,
  review: null,
  mergeability: null,
  head: null,
  base: null,
  stackBase: null,
  stackNumber: null,
  stackLayers: null,
  stackSlots: null,
  stackHeads: null,
  title: null,
  additions: null,
  deletions: null,
  changedFiles: null,
  ...over,
});
const stacked = (own: number, over: Partial<Pr> = {}) => [
  pr(own, "created", "open", { stackBase: "main", stackNumber: 87, ...over }),
  ...STACK.filter((n) => n !== own).map((n) => pr(n, "stack")),
];
/** A 30-PR stack, number 95: 3 merged, one draft, one with failing checks. Its header shows capped stops and a `+M` pill. */
const LONG = Array.from({ length: 30 }, (_, i) => i);
const longPr = (i: number, source: string) =>
  pr(9501 + i, source, i < 3 ? "merged" : "open", {
    draft: i === 3 || null,
    checks: i === 4 ? "failing" : null,
    ...(source === "created" && { stackBase: "main", stackNumber: 95 }),
  });
/** A gh stack of two PRs, number 88, based on the head of PR 2104: a joined stack. */
const WALLET = [2130, 2131];
const walletStack = (own: number) => [
  pr(own, "created", "open", {
    head: `shop-wallet-${own}`,
    base: own === 2130 ? "shop-apple-pay" : "shop-wallet-2130",
    stackBase: "shop-apple-pay",
    stackNumber: 88,
    stackLayers: WALLET,
    stackSlots: WALLET,
  }),
  ...WALLET.filter((n) => n !== own).map((n) => pr(n, "stack")),
];
/** The gh stack at the root of the deep rail, number 96. Its first PR is merged. */
const TRUNK = [9602, 9603];
const trunkPr = (n: number, over: Partial<Pr> = {}) => [
  pr(n, "created", "open", { head: `gift-${n}`, stackBase: "main", stackNumber: 96, ...over }),
  ...TRUNK.filter((x) => x !== n).map((x) => pr(x, "stack")),
];
/** One PR of a gh stack that joins the deep rail on the branch of PR `on`. */
const giftStack = (stackNumber: number, slots: number[], on: number, n: number, over: Partial<Pr> = {}) => {
  const i = slots.indexOf(n);
  return [
    pr(n, "created", "open", {
      head: `gift-${n}`,
      base: `gift-${i ? slots[i - 1] : on}`,
      stackBase: `gift-${on}`,
      stackNumber,
      stackLayers: slots,
      stackSlots: slots,
      ...over,
    }),
    ...slots.filter((x) => x !== n).map((x) => pr(x, "stack")),
  ];
};
/** One PR of a virtual stack on the deep rail, based on the branch of PR `on`. */
const giftPr = (n: number, on: number, over: Partial<Pr> = {}) => [
  pr(n, "created", "open", { head: `gift-${n}`, base: `gift-${on}`, ...over }),
];
const GIFT_API = [9611, 9612, 9613, 9614];
const GIFT_MAIL = [9631, 9632, 9633];
/** A gh stack of three member PRs. Its fourth slot (5104) has no member, and its fifth (5105) is in no row. */
const DS_STACK = [5101, 5102, 5103, 5104, 5105];
const dsPr = (n: number, head: string, base: string, over: Partial<Pr> = {}) =>
  pr(n, "created", "open", {
    head,
    base,
    stackBase: "main",
    stackNumber: 91,
    stackLayers: DS_STACK,
    stackSlots: DS_STACK,
    stackHeads: null,
    ...over,
  });
const request = (kind: string, blocking: boolean | null = null) => ({ kind, createdAt: ago(12), blocking });
const completed = { latestRunCompletedAt: ago(30) };

const threads: Thread[] = [
  t("SHOP-412 · Checkout: split the payment step into its own route", {
    status: "running",
    activityRunStartedAt: ago(9),
    model: "claude-opus-4-7",
    branch: "shop-412-payment-route",
    worktreePath: "~/.t3/worktrees/storefront/shop-412",
    createdBy: "agent",
    creationSource: "mcp",
    prs: stacked(2101, {
      checks: "pending",
      title: "Split the payment step",
      additions: 212,
      deletions: 40,
      changedFiles: 9,
    }),
  }),
  t("SHOP-413 · Saved cards list with default selection", {
    pending: request("user_input"),
    status: "running",
    stopRequested: true,
    model: "claude-sonnet-5-5",
    prs: stacked(2102, { head: "shop-saved-cards", checks: "passing", review: "approved" }),
  }),
  t("SHOP-415 · Apple Pay button behind a feature flag", {
    ...completed,
    lastVisitedAt: ago(5),
    prs: stacked(2104, { head: "shop-apple-pay", draft: true }),
  }),
  t("SHOP-418 · Order summary sidebar in the new design", {
    status: "interrupted",
    forkedFromThreadId: "demo-1",
    prs: stacked(2107, { checks: "failing", review: "changes-requested", mergeability: "conflicting" }),
  }),
  t("SHOP-410 · Move the cart totals into one helper", {
    prs: [pr(2099, "created", "merged", { stackBase: "main", stackNumber: 87 }), ...STACK.map((n) => pr(n, "stack"))],
  }),
  t("Fix the card icons on saved cards", {
    createdAt: ago(300),
    prs: [pr(2120, "created", "open", { head: "shop-card-icons", base: "shop-saved-cards" })],
  }),
  t("Card icon dark-mode colors", {
    createdAt: ago(290),
    prs: [pr(2121, "created", "open", { head: "shop-card-icons-dark", base: "shop-card-icons" })],
  }),
  t("Card icon sizes", {
    createdAt: ago(285),
    prs: [pr(2122, "created", "open", { head: "shop-card-icons-sizes", base: "shop-card-icons" })],
  }),
  t("SHOP-420 · Wallet pass export", { createdAt: ago(280), prs: walletStack(2130) }),
  t("SHOP-420 · Wallet pass layout", { createdAt: ago(270), prs: walletStack(2131) }),
  t("Review #2088 SHOP-398", { prs: [pr(2088, "agent")] }),
  t("Review #2093 SHOP-401", { status: "running", prs: [pr(2093, "agent")] }),
  t("Review #2095 SHOP-401", { latestRunCompletedAt: ago(120), prs: [pr(2095, "agent", "merged")] }),
  t("Design-system migration map", { id: "map", status: "idle" }),
  t("Migrate Button to the new tokens", {
    id: "m1",
    status: "running",
    prs: [dsPr(5101, "ds-101-button-tokens", "main")],
  }),
  t("Migrate Dialog to the new tokens", {
    id: "m2",
    ...completed,
    prs: [dsPr(5102, "ds-102-dialog-tokens", "ds-101-button-tokens")],
  }),
  t("Migrate Tooltip to the new tokens", {
    id: "m3",
    snoozedUntil: later(20),
    prs: [dsPr(5103, "ds-103-tooltip-tokens", "ds-102-dialog-tokens")],
  }),
  t("Migrate Popover to the new tokens", {
    id: "m4",
    status: "idle",
    prs: [pr(5110, "created", "open", { head: "ds-201-popover-tokens", base: "release/2.x" })],
  }),
  t("Flaky e2e: cart badge count", {
    status: "failed",
    lastErrorClass: "provider",
    lastErrorCode: "rate_limited",
    lastError: "The provider closed the stream before the run finished.",
    limitResetAt: later(2),
    autoResume: true,
    tags: ["flaky", "e2e"],
    pinned: true,
  }),
  t("API-77 · Rate-limit the search endpoint per API key", { projectId: "api", status: "running" }),
  t("API-77 · Document the rate-limit headers", { projectId: "api" }),
  t("API-81 · Move webhook retries to a durable queue", { projectId: "api", pending: request("command") }),
  t("Investigate slow cold starts", {
    projectId: "api",
    goal: { objective: "Cut cold start below 400 ms", status: "active" },
    linkLabel: "Linear",
    snoozedUntil: later(14),
    status: "idle",
  }),
  t("DOC-12 · Getting-started guide for the CLI", { projectId: "docs", ...completed, latestRunCompletedAt: ago(90) }),
  t("API-90 · Queue the nightly export job", { projectId: "api", status: "queued" }),
  t("API-91 · Fan out the reindex across shards", { projectId: "api", status: "running", blockedOnThreadWait: true }),
  t("API-92 · Draft the pagination plan", {
    projectId: "api",
    ...completed,
    interactionMode: "plan",
    hasPlan: true,
    model: "claude-opus-4-7",
    delegatedFromTitle: "API-77 · Rate-limit the search endpoint per API key",
  }),
  t("API-93 · Confirm the retry policy", { projectId: "api", status: "running", pending: request("command", false) }),
  t("DOC-14 · Review the changelog wording", { projectId: "docs", guestMessages: 1 }),
  t("Fix broken anchors after the sidebar change", { projectId: "docs", status: "cancelled" }),
  t("DOC-15 · Link the four release PRs", {
    projectId: "docs",
    ...completed,
    prs: [
      pr(3001, "linked", "open", {
        checks: "passing",
        review: "approved",
        title: "Bump to 4.2",
        additions: 12,
        deletions: 3,
        changedFiles: 2,
      }),
      pr(3002, "linked", "merged", { title: "Changelog entry", additions: 40, deletions: 0, changedFiles: 1 }),
      pr(3003, "linked", "closed", { title: "Try the old layout", additions: 5, deletions: 90, changedFiles: 6 }),
      pr(3004, "linked", "open", {
        draft: true,
        title: "Docs for 4.2",
        additions: 300,
        deletions: 12,
        changedFiles: 14,
      }),
    ],
  }),
  t("API-94 · Approve the schema change, then sleep", {
    projectId: "api",
    status: "running",
    pending: request("command"),
    snoozedUntil: later(30),
  }),
  t("Rewrite the install page", { id: "launched", projectId: "docs" }),
  t("Docs sweep map", { id: "sweep", projectId: "docs", settledAt: ago(300), ...completed }),
  t("Sweep: fix the install page links", { id: "sweep-1", projectId: "docs", status: "running" }),
  t("Sweep: rename the guides folder", { id: "sweep-2", projectId: "docs", ...completed }),
  t("Compare two date libraries", { projectId: "scratch", status: "idle" }),
  t("DOC-16 · Archive the old tutorial", { projectId: "docs", settledAt: ago(60), prs: [pr(3010, "linked")] }),
  t("Cache rollout dispatch", { id: "dispatch", projectId: "api", settledAt: ago(300), ...completed }),
  t("Platform program", { id: "program", projectId: "api", status: "idle" }),
  t("Auth: move sessions to tokens", { id: "prog-auth", projectId: "api", status: "running" }),
  t("Billing: add the invoice export", { id: "prog-bill", projectId: "api", ...completed }),
  t("Check the staging quota", { id: "prog-help", projectId: "api", status: "idle" }),
  t("Search revamp map", { id: "search", projectId: "api", status: "idle" }),
  t("SHOP-440 · Search: plan the new index", { id: "search-plan", projectId: "api", ...completed }),
  t("SHOP-441 · Search: build the index writer", { id: "search-w", projectId: "api", status: "running" }),
  t("Search: backfill old documents", { id: "search-b", projectId: "api", pending: request("user_input") }),
  t("Search: rank by freshness", { id: "search-r", projectId: "api", snoozedUntil: later(45) }),
  /** Six PRs, the first merged, so the stack PR chain shortens in a narrow window. A closed rail keeps #4202 and #4203 and piles the rest: #4204 works and #4206 asks, so the pile shows both marks. */
  ...[4201, 4202, 4203, 4204, 4205, 4206].map((own, i) =>
    t(
      `cache-0${i + 1} · ${["Add the cache client", "Cache the search results", "Purge on write", "Warm on boot", "Shard the keys", "Expose cache stats"][i]}`,
      {
        id: `cache-${i + 1}`,
        projectId: "api",
        status: i === 2 || i === 3 || i === 5 ? "running" : "idle",
        ...(i === 5 && { pending: request("user_input") }),
        prs: [4201, 4202, 4203, 4204, 4205, 4206].map((n) =>
          n === own
            ? pr(n, "created", i === 0 ? "merged" : "open", { stackBase: "main", checks: "passing" })
            : pr(n, "stack", n === 4201 ? "merged" : "open"),
        ),
      },
    ),
  ),
  t("cache-04 · Document the cache", {
    id: "cache-docs",
    projectId: "docs",
    status: "idle",
    prs: [pr(4210, "created", "open", { stackBase: "main", checks: "passing" })],
  }),
  /** The latest run is a queued follow-up with no start or end; an older run still works. */
  t("Move the project docs to the wiki", {
    projectId: "docs",
    status: "queued",
    activityRunStatus: "running",
    activityRunStartedAt: ago(2),
    updatedAt: ago(0),
    prs: [pr(3020, "created")],
  }),
  /** Settled threads of the stack unit under #2102: a held row on the main rail and one on a branch rail. */
  t("Saved cards: spacing pass", { settledAt: ago(60), prs: stacked(2102, { head: "shop-saved-cards-spacing" }) }),
  t("Card icon spacing", {
    createdAt: ago(280),
    settledAt: ago(60),
    prs: [pr(2123, "created", "open", { head: "shop-card-icons-spacing", base: "shop-card-icons-dark" })],
  }),
  ...LONG.map((i) =>
    t(`LONG-${i + 1} · Long stack part ${i + 1}`, {
      createdAt: ago(1),
      prs: LONG.map((j) => longPr(j, j === i ? "created" : "stack")),
    }),
  ),
];
/** The thread that the push steps add to API-77 and remove again. */
const extra = t("API-77 · Add a per-key quota dashboard", { projectId: "api" });
/**
 * The deep rail: branch rails nested four levels, joined and virtual, with one to four rows each.
 * SHOP-504, SHOP-505 and SHOP-506 have one row, so they do not fold.
 */
threads.push(
  t("SHOP-500 · Gift cards: data model", {
    prs: [pr(9601, "created", "merged", { stackBase: "main", stackNumber: 96 }), ...TRUNK.map((n) => pr(n, "stack"))],
  }),
  t("SHOP-500 · Gift cards: balance service", { prs: trunkPr(9602, { checks: "passing", review: "approved" }) }),
  t("SHOP-500 · Gift cards: feature flag", { prs: trunkPr(9603) }),
  t("SHOP-501 · Gift card API: schema", { prs: giftStack(97, GIFT_API, 9603, 9611, { review: "approved" }) }),
  t("SHOP-501 · Gift card API: create and redeem", { status: "running", prs: giftStack(97, GIFT_API, 9603, 9612) }),
  t("SHOP-501 · Gift card API: refunds", { prs: giftStack(97, GIFT_API, 9603, 9613, { checks: "failing" }) }),
  t("SHOP-501 · Gift card API: rate limits", { prs: giftStack(97, GIFT_API, 9603, 9614, { draft: true }) }),
  t("SHOP-502 · Checkout: gift card field", { prs: giftPr(9621, 9614) }),
  t("SHOP-502 · Checkout: split payment", { pending: request("user_input"), prs: giftPr(9622, 9621) }),
  t("SHOP-502 · Checkout: error states", { prs: giftPr(9623, 9622, { draft: true }) }),
  t("SHOP-503 · Gift card email: template", { prs: giftStack(98, GIFT_MAIL, 9623, 9631) }),
  t("SHOP-503 · Gift card email: schedule", { prs: giftStack(98, GIFT_MAIL, 9623, 9632) }),
  t("SHOP-503 · Gift card email: resend", { prs: giftStack(98, GIFT_MAIL, 9623, 9633) }),
  t("SHOP-504 · Gift card email: dark mode", { prs: giftPr(9641, 9633) }),
  t("SHOP-505 · Balance audit log", { prs: giftPr(9651, 9602) }),
  t("SHOP-506 · Gift card reports: export", { prs: giftStack(99, [9661, 9662], 9612, 9661) }),
);
/**
 * A unit whose parent gh stack (number 101) is merged, with joined stacks 102 and 103 in a chain.
 * The header shows 102, the lowest joined stack with an open PR.
 */
const vaultStack = (
  number: number,
  slots: number[],
  on: number | null,
  n: number,
  state: string,
  over: Partial<Pr> = {},
) => {
  const i = slots.indexOf(n);
  return [
    pr(n, "created", state, {
      head: `vault-${n}`,
      base: i ? `vault-${slots[i - 1]}` : on === null ? "main" : `vault-${on}`,
      stackBase: on === null ? "main" : `vault-${on}`,
      stackNumber: number,
      stackLayers: state === "merged" ? [] : slots,
      stackSlots: slots,
      ...over,
    }),
    ...slots.filter((x) => x !== n).map((x) => pr(x, "stack", state)),
  ];
};
threads.push(
  t("SHOP-521 · Vault: key rotation", { prs: vaultStack(101, [9701, 9702], null, 9701, "merged") }),
  t("SHOP-521 · Vault: audit trail", { prs: vaultStack(101, [9701, 9702], null, 9702, "merged") }),
  t("SHOP-522 · Vault: access rules", {
    prs: vaultStack(102, [9703, 9704], 9702, 9703, "open", { checks: "passing" }),
  }),
  t("SHOP-522 · Vault: admin screen", { prs: vaultStack(102, [9703, 9704], 9702, 9704, "open") }),
  t("SHOP-523 · Vault: exports", { prs: vaultStack(103, [9705, 9706], 9704, 9705, "open") }),
  t("SHOP-523 · Vault: schedules", { prs: vaultStack(103, [9705, 9706], 9704, 9706, "open", { draft: true }) }),
);
/** Step threads of the fake runs. They show only under their run. */
const stepThread = (id: string, runId: string, name: string, title: string, over: Partial<Thread> = {}) =>
  t(title, { id, workflowRun: { runId, workflow: "ship-issue", step: name }, ...over });
threads.push(
  stepThread("wf-plan", "run-8", "plan", "Plan SHOP-430 Gift cards", {
    createdAt: ago(100),
    latestRunCompletedAt: ago(80),
    lastVisitedAt: ago(70),
  }),
  stepThread("wf-impl", "run-8", "implement", "Implement SHOP-430 Gift cards", {
    status: "running",
    createdAt: ago(75),
    activityRunStartedAt: ago(12),
  }),
  stepThread("wf-docs", "run-8", "docs", "Update the docs for SHOP-430", {
    projectId: "docs",
    status: "running",
    createdAt: ago(60),
    activityRunStartedAt: ago(5),
  }),
  stepThread("wf-review", "run-9", "review", "Review #2110 Gift cards", {
    status: "running",
    createdAt: ago(20),
    activityRunStartedAt: ago(4),
  }),
  stepThread("wf-fail", "run-10", "implement", "Implement SHOP-431 Wallet export", {
    status: "failed",
    createdAt: ago(50),
  }),
  stepThread("wf-old", "run-11", "implement", "Implement SHOP-399 Old report", {
    createdAt: ago(600),
    lastVisitedAt: ago(30),
  }),
);
threads.push(
  t("API-95 · Run the load test in the background", {
    projectId: "api",
    ...completed,
    createdAt: ago(1),
    waitsOnBackground: true,
  }),
  t("PR 4207 babysitting", { id: "cache-sit", projectId: "api", status: "running" }),
);
const spawners: Record<string, string> = {
  m1: "map",
  m2: "map",
  m3: "map",
  launched: "map",
  "sweep-1": "sweep",
  "sweep-2": "sweep",
  "prog-auth": "program",
  "prog-bill": "program",
  "prog-help": "program",
  "cache-1": "dispatch",
  "cache-2": "cache-1",
  "cache-3": "cache-2",
  "cache-4": "cache-3",
  "cache-5": "cache-4",
  "cache-6": "cache-5",
  "cache-docs": "dispatch",
  "search-plan": "search",
  "search-r": "search",
  "search-w": "search-plan",
  "search-b": "search-plan",
};
/** The map key that the first message of a thread names; m4 and the sweep threads start with `/wayfinder`. */
const MAP_KEYS: Record<string, string> = {
  m1: "/wiki/design-system",
  m2: "/wiki/design-system",
  m3: "/wiki/design-system",
  m4: "/wiki/design-system",
  "search-plan": "/wiki/search-revamp",
  "search-r": "/wiki/search-revamp",
  "sweep-1": "/wiki/docs-sweep",
  "sweep-2": "/wiki/docs-sweep",
  "prog-auth": "/wiki/auth-rewrite",
  "prog-bill": "/wiki/billing-v2",
};
const projects = new Map<string, Project>([
  [
    "storefront",
    { title: "storefront", repo: "acme/storefront", icon: { kind: "lucide", name: "shopping-bag", color: "emerald" } },
  ],
  ["api", { title: "api-gateway", repo: "acme/api-gateway", path: "/acme/api-gateway" }],
  ["docs", { title: "docs-site", repo: null }],
  ["scratch", { title: "No project", repo: null }],
  /** No thread uses it. The crash screen offers a thread in it. */
  ["thread-tree", { title: "t3-thread-tree", repo: "lakardion/t3-thread-tree" }],
]);

const CHECKOUT = {
  id: "demo-checkout",
  name: "Checkout redesign",
  url: "https://linear.app/acme/project/checkout-redesign",
};
const PAYMENTS = { id: "demo-payments", name: "Payments", url: "https://linear.app/acme/project/payments" };
const SEARCH = { id: "demo-search", name: "Search revamp", url: "https://linear.app/acme/project/search-revamp" };
const BETA = { id: "demo-beta", name: "Beta", targetDate: "2026-12-01" };
/** Linear data by issue key. Beta holds two issues. Threads with no key stay without Linear data. */
const LINEAR: Record<string, LinearIssue> = {
  "SHOP-412": { project: CHECKOUT, milestone: BETA },
  "SHOP-401": { project: CHECKOUT, milestone: BETA },
  "SHOP-413": { project: CHECKOUT, milestone: { id: "demo-polish", name: "Polish", targetDate: null } },
  "SHOP-415": { project: PAYMENTS, milestone: null },
  "SHOP-418": { project: null, milestone: null },
  "SHOP-440": { project: SEARCH, milestone: null },
  "SHOP-441": { project: SEARCH, milestone: null },
  "SHOP-398": { project: PAYMENTS, milestone: { id: "demo-launch", name: "Launch", targetDate: "2026-12-15" } },
};

/** A fixed Catch-up for some waiting threads, one per state, so the surfaces show every look. */
const CATCH_UP: Record<string, CatchUp> = {
  "demo-2": {
    state: "done",
    pick: "claude",
    did: "Saved cards list works.",
    ask: "Make a new card the default?",
    options: ["At once", "Only when picked"],
    question: "Should a new card become the default at once, or only when picked?",
  },
  "demo-15": {
    state: "done",
    pick: "claude",
    did: "Retry queue needs a new table.",
    ask: "Approve db:migrate retry_queue?",
    options: [],
    question: "Approve db:migrate retry_queue?",
  },
  "demo-17": {
    state: "done",
    pick: process.env.APPLE === "ok" ? "apple" : "claude",
    did: "Looked at the cache layer.",
    ask: null,
    options: [],
    doneLike: true,
    question: "I looked at the cache layer and the notes are in the thread.",
  },
  m2: { state: "failed", pick: "claude", question: "Dialog is migrated. Merge it now?" },
  "search-b": { state: "running", pick: "claude" },
};

const projectsFor = (
  settled: boolean,
  rules = defaultRules(),
  labels: string[] = [],
  wantsLinear = false,
  linearTree = false,
) =>
  (linearTree ? buildLinearTree : buildTree)(
    {
      threads,
      projects,
      spawnerOf: (id) => spawners[id],
      joinOf: (id) => (id === "cache-sit" ? "dispatch" : undefined),
      mapKeyOf: (id) => MAP_KEYS[id] ?? null,
      rowOf: () => null,
      environmentId: "demo",
      settled,
      now,
      labels,
      labelsOf: (p) => LABELS[p.n],
      commentsOf: (p) => COMMENTS[p.n],
      autoMergeOf: (p) => AUTO_MERGE.has(p.n),
      catchUpOf: (id) => CATCH_UP[id],
      lastMessagesOf: (ids) => new Map(ids.map((id) => [id, lastMessage(id)])),
      linearOf: wantsLinear ? (key) => LINEAR[key] : undefined,
      runs: workflows,
      stepsOf: (runId) => RUN_STEPS[runId],
      origin: "http://127.0.0.1:3773",
    },
    rules,
  );
/** The settled rows for `/settled` and `/find`, rebuilt only when a settled row can change. */
const settledRows = settledProjection({
  revision: () => settledRevision(threads, projects),
  build: () => projectsFor(true),
  threads: () => new Map(threads.map((th) => [th.id, th])),
});
/** The fake `workflows.get` steps of the runs that have step threads. */
const RUN_STEPS: Record<string, { name: string; status: string; threadId: string | null }[]> = {
  "run-8": [
    { name: "plan", status: "completed", threadId: "wf-plan" },
    { name: "implement", status: "running", threadId: "wf-impl" },
    { name: "docs", status: "running", threadId: "wf-docs" },
    { name: "review", status: "running", threadId: null },
  ],
  "run-9": [{ name: "review", status: "running", threadId: "wf-review" }],
  "run-10": [{ name: "implement", status: "failed", threadId: "wf-fail" }],
};
/** A fake `workflows.subscribe` snapshot: questions with and without choices, and paused runs that wait, that resume alone and that are retired. */
const LONG_FAIL =
  "Step `open-pr` failed after 3 attempts: gh: GraphQL: Resource not accessible by integration (createPullRequest).\nThe token in GH_TOKEN lacks the `pull_requests: write` permission for acme/storefront. Retry with a token that has that scope, or open the PR by hand and resume the run so it picks up the existing PR from the branch shop-412-payment-route.";
const wfRun = (
  runId: string,
  title: string,
  over: Partial<RunsSnapshot["runs"][number]> = {},
): RunsSnapshot["runs"][number] => ({
  runId,
  workflow: "ship-issue",
  title,
  status: "waiting",
  detail: null,
  retired: false,
  resumesAt: null,
  updatedAt: ago(30),
  parentRunId: null,
  parentStep: null,
  startedAt: ago(90),
  ...over,
});
const wfAsk = (runId: string, over: Partial<RunsSnapshot["questions"][number]>): RunsSnapshot["questions"][number] => ({
  runId,
  name: "approve",
  title: "Approve?",
  choices: [],
  askedAt: ago(20),
  thread: null,
  ...over,
});
const workflows: RunsSnapshot = {
  workflows: [
    { name: "review-pr", version: 3, triggers: [] },
    { name: "land-stack", version: 1, triggers: [] },
    { name: "digest", version: 2, triggers: ["daily at 08:30 on Mon, Tue, Wed, Thu, Fri"] },
    { name: "sentry-hook", version: 1, triggers: ["webhook sentry"] },
  ],
  runs: [
    wfRun("run-1", "Ship SHOP-412 Split the payment step"),
    wfRun("run-2", "Review PR #2107 Saved cards list", { workflow: "review-pr" }),
    wfRun("run-3", "Nightly deps bump", { workflow: "nightly-deps" }),
    wfRun("run-4", "Ship SHOP-420 Apple Pay button", { status: "paused", detail: LONG_FAIL, updatedAt: ago(45) }),
    wfRun("run-5", "Review PR #2088 Coupon field", {
      workflow: "review-pr",
      status: "paused",
      detail: "Step `review` failed: the agent hit its usage limit.",
      resumesAt: later(1),
    }),
    wfRun("run-6", "Triage bugs from Sentry", {
      workflow: "triage-bugs",
      status: "paused",
      detail: "Step `label` failed: unknown label `p2`.",
      retired: true,
      updatedAt: ago(75),
    }),
    wfRun("run-7", "Release 4.2", { workflow: "release", status: "completed" }),
    wfRun("run-8", "Ship SHOP-430 Gift cards", { status: "running", startedAt: ago(100), updatedAt: ago(2) }),
    wfRun("run-9", "Review #2110 Gift cards", {
      workflow: "review-pr",
      status: "running",
      parentRunId: "run-8",
      parentStep: "review",
      startedAt: ago(20),
      updatedAt: ago(3),
    }),
    wfRun("run-10", "Ship SHOP-431 Wallet export", {
      status: "paused",
      detail: "Step `implement` failed: the agent hit its usage limit.",
      startedAt: ago(50),
      updatedAt: ago(15),
    }),
    wfRun("run-11", "Ship SHOP-399 Old report", { status: "completed", startedAt: ago(600), updatedAt: ago(500) }),
  ],
  questions: [
    wfAsk("run-1", {
      title: "Approve the plan for SHOP-412?",
      choices: ["Approve", "Revise", "Stop"],
      askedAt: ago(14),
      thread: { threadId: "demo-1", environmentId: null },
    }),
    wfAsk("run-2", {
      name: "pick-fixes",
      title:
        "The review found 4 problems in PR #2107. Two are in code that the PR did not touch. Which fixes do you want the agent to make before it asks for a re-review?",
      choices: [
        "Fix all 4",
        "Fix only the 2 in this PR",
        "Fix the null check in SavedCards and skip the rest",
        "None, request re-review now",
        "Close the PR",
      ],
      askedAt: ago(52),
    }),
    wfAsk("run-3", { name: "confirm", title: "Bump react to 19.3?", askedAt: ago(3) }),
  ],
};
/**
 * The fake workflow files: with and without a description, with and without settings. `WF_SCAN=off` makes the read
 * fail, as a token without the read scope does.
 */
const DEFINITION = [
  {
    name: "t3-thread-tree/review-pr.ts",
    source: `const payload = { pr: PR, text: Text }
const shape = store.entry("settings/review-pr/rules", Schema.Struct({ strict: Schema.Boolean }))
/**
 * Reviews a PR in a worktree, against the docs of the repo and the issues
 * of the PR. Then it asks you once. If you choose Post, it posts one review
 * with inline comments. It never approves and never requests changes.
 *
 * Needs:
 * - gh with access to the repo
 * - the project is a T3 project of the repo
 * - write access to the repo, only to post
 */
export default workflow("review-pr", { payload }, body)`,
    workflows: ["review-pr@3"],
  },
  {
    name: "t3-thread-tree/land-stack.ts",
    source: `const payload = { stack: Stack }
/**
 * Lands a PR stack from the bottom PR up, one squash merge at a time.
 * An agent fixes each merge conflict.
 *
 * Needs:
 * - gh with access to the repo
 * - the gh stack extension
 */
export default workflow("land-stack", { payload }, body)`,
    workflows: ["land-stack@1"],
  },
  {
    name: "digest.ts",
    source: `const payload = { threadIds: Ids, text: Text }
const time = store.entry("settings/digest/time", Schema.String)
const limit = store.entry("settings/digest/limit", Schema.Number)
const weekends = store.entry("settings/digest/weekends", Schema.Boolean)
const extra = store.entry("settings/digest/extra-prompt", Schema.String)
/** Posts a digest of the threads that changed since the last run. */
export default workflow("digest", { payload }, body)`,
    workflows: ["digest@2"],
  },
  { name: "sentry-hook.ts", source: "const payload = { project: Path }", workflows: ["sentry-hook@1"] },
];
const settingScan = scanSettings(DEFINITION);
const aboutScan = scanAbout(DEFINITION, "~/.t3/workflows");
const SCAN_ERROR = "The authenticated token is missing required scope: filesystem:read";
/**
 * The install of the repo workflows. `WF_INSTALL=none|bundle|checkout|unavailable|updated` sets it; `updated` also
 * shows the restart toast. `WF_LABS=off` turns Workflows off in T3 Labs. `WF_INSTALL_FAIL=1` makes an install fail.
 */
const INSTALLS: Record<string, InstallState> = {
  none: { kind: "none" },
  bundle: { kind: "bundle", count: 5, kept: [], updated: null },
  checkout: { kind: "checkout", path: "~/repos/t3-thread-tree/workflows" },
  unavailable: { kind: "unavailable", reason: "not-packaged" },
  updated: { kind: "bundle", count: 5, kept: ["kept your file: review-pr.ts"], updated: "0.17.0" },
};
let workflowsInstall = INSTALLS[process.env.WF_INSTALL ?? ""] ?? INSTALLS.bundle;
/** The `api` project has a favicon file; the others have none. */
const icons = projectIcons({
  fetch: async (cwd) =>
    cwd === "/acme/api-gateway"
      ? {
          bytes: new Uint8Array(await Bun.file(join(dirname(import.meta.dir), "assets", "icon.svg")).arrayBuffer()),
          type: "image/svg+xml",
        }
      : null,
  onChange: () => pushes.forEach((push) => push()),
});
const treeFor = (rules: RuleId[], labels: string[], wantsLinear: boolean, linearTree: boolean) => {
  icons.sync(projects);
  return JSON.stringify({
    conn: process.env.CONN ?? "up",
    lastUpdate: new Date(now).toISOString(),
    linear: { workspace: "acme", teams: ["SHOP"] },
    linearKey: process.env.LINEAR_KEY ?? "ok",
    settled: settledSignature(threads),
    projects: projectsFor(false, rules, labels, wantsLinear, linearTree),
    runs: runItems(workflows, "http://127.0.0.1:3773", "demo-env"),
    workflows:
      process.env.WF_LIST === "none"
        ? []
        : launchList(
            workflows.workflows ?? [],
            process.env.WF_SCAN === "off" ? null : scanFields(DEFINITION),
            process.env.WF_SCAN === "off" ? null : settingScan,
            process.env.WF_SCAN === "off" ? null : aboutScan,
          ),
    workflowScan: process.env.WF_SCAN === "off" ? SCAN_ERROR : null,
    workflowsEnabled: process.env.WF_LABS !== "off",
    workflowsInstall,
    t3Origin: "http://127.0.0.1:3773",
    projectIcons: icons.urls(),
  });
};

/** In-memory Local model config. `LOCAL` seeds it with that state; unset starts empty. */
const LOCAL_STATES: readonly LocalState[] = ["ok", "down", "missing"];
const localEnv = LOCAL_STATES.find((s) => s === process.env.LOCAL);
let localConfig: LocalConfig | null = localEnv
  ? { baseUrl: "http://localhost:11434/v1", model: "qwen3.5:4b-nvfp4" }
  : null;
const localAnswer = () => Response.json({ config: localConfig, state: localConfig ? (localEnv ?? "ok") : "unset" });

/** In-memory pick file, so the demo pick saves. */
let savedPick: { pick?: ModelPick | null; catchUp?: boolean } = {};
const pickAnswer = () => {
  const { pick = null, catchUp } = savedPick;
  return Response.json({ pick, catchUp: pick !== null && (catchUp ?? (pick !== "local" && pick !== "apple")) });
};

const listeners = new Set<(event: string, data: string) => void>();
const offered = () =>
  Promise.resolve([
    ...(process.env.CLIS === "0"
      ? []
      : [
          { id: "claude" as const, label: "Claude Haiku" },
          { id: "codex" as const, label: "Codex Luna" },
        ]),
    ...(process.env.APPLE === "ok" ? [{ id: "apple" as const, label: "Apple model" }] : []),
    ...(localConfig ? [{ id: "local" as const, label: `Local · ${localConfig.model}` }] : []),
  ]);

const ok = (stdout: string) => ({ code: 0, stdout, stderr: "", timedOut: false });
/** The T3 store of the stub CLI, in memory. */
const store = new Map<string, unknown>([["settings/digest/time", "08:00"]]);

/**
 * Waits 1 s, then answers like the CLI. `SEND=failed` fails with the wrapper text. `SEND=answered` makes a send
 * answer a question. A workflow start fails when its input holds "fail", and `WF_OLD=1` makes it fail like a CLI
 * without the command. `workflow store` keeps values in `store`.
 */
const stubCli: CliRun = async (argv) => {
  await Bun.sleep(1000);
  if (argv[2] === "store") {
    const [, , , op, key = ""] = argv;
    if (op === "set") store.set(key, JSON.parse(argv[5]));
    if (op === "delete") store.delete(key);
    return ok(
      op === "list"
        ? JSON.stringify(
            [...store].map(([k, value]) => ({ key: k, value })).filter((e) => e.key.startsWith(argv.at(-1)!)),
          )
        : `${op === "set" ? "Set" : "Deleted"} ${key}.\n`,
    );
  }
  if (argv[1] === "workflow") {
    const input = argv.find((a) => a.startsWith("--input="))!;
    if (process.env.WF_OLD === "1")
      return { code: 1, stdout: "", stderr: 'Unknown command "workflow"\n', timedOut: false };
    if (input.includes("fail"))
      return {
        code: 1,
        stdout: "",
        stderr: `The payload does not fit workflow ${argv.at(-1)}: Expected a number, got "fail"\n`,
        timedOut: false,
      };
    return { code: 0, stdout: JSON.stringify({ run: { runId: `wr_${Date.now()}` } }), stderr: "", timedOut: false };
  }
  if (process.env.SEND === "failed")
    return { code: 1, stdout: "", stderr: "Sending the message.\nThread demo-1 is not reachable.\n", timedOut: false };
  const delivery = process.env.SEND === "answered" ? "answered" : "queued";
  const stdout = argv[2] === "send" ? `{"delivery":"${delivery}"}` : '{"threadId":"demo-started"}';
  return { code: 0, stdout, stderr: "", timedOut: false };
};
const sender = sendService({
  cli: async () => ({ path: cliPath(), command: process.env.T3CLI === "0" ? null : { argv: [cliPath()] } }),
  hasThread: (id) => threads.some((th) => th.id === id && !th.gone),
  hasProject: (id) => projects.has(id),
  projectList: () => projectChoices(projects, dirname(import.meta.dir)),
  hrefOf: (id) => `t3code://threads/demo/${id}`,
  settingType: (key) => settingType(process.env.WF_SCAN === "off" ? null : settingScan, key),
  run: stubCli,
});

/** Stub last messages by thread id. Other threads get one line from their title. The ids in `NO_MESSAGE` have none. */
const MESSAGES: Record<string, string> = {
  "demo-2":
    "The saved cards list works. One open point: should a new card become the default at once, or only when the user picks it?",
  "demo-15":
    "The retry queue needs a new table. I will run the migration next:\n\nbun run db:migrate --name retry_queue\n\nApprove the command to continue.",
  m2: "Dialog now uses the new tokens in `dialog.tsx`. Typecheck passes. I did not commit it yet.",
  "demo-7": [
    "PR #2095 is merged, and the review for **SHOP-401** is done.",
    "",
    "## What changed",
    "",
    "- `CheckoutSummary` now shows the tax line before the shipping line.",
    "- The coupon field trims spaces, so `SAVE10 ` and `SAVE10` give the same discount.",
    "- I added two tests in `checkout-summary.test.tsx`.",
    "",
    "## Checks",
    "",
    "| Check | Result |",
    "| --- | --- |",
    "| Typecheck | pass |",
    "| Unit tests | 214 pass |",
    "| E2E checkout | pass |",
    "",
    "One note: the old `formatTax` helper has no callers now. I left it in place:",
    "",
    "```ts",
    "export const formatTax = (n: number) => n.toFixed(2);",
    "```",
    "",
    "Nothing else is open. You can settle this thread.",
  ].join("\n"),
  "demo-21": "The retry policy change is ready. I need to run the load test script before I confirm the numbers.",
};
const NO_MESSAGE = new Set(["demo-5", "map", "demo-16", "launched"]);
const lastMessage = (id: string) =>
  NO_MESSAGE.has(id) ? null : (MESSAGES[id] ?? `I finished the work on "${byId(id).title}".`);

const byId = (id: string) => threads.find((th) => th.id === id)!;
const setPr = (id: string, n: number, over: Partial<Pr>) => {
  const th = byId(id);
  th.prs = th.prs.map((p) => (p.n === n ? { ...p, ...over } : p));
};
const touch = (id: string, over: Partial<Thread>) => Object.assign(byId(id), { updatedAt: ago(0) }, over);
const completedNow = () => ({ status: "completed", activityRunStatus: null, latestRunCompletedAt: ago(0) });
const runningNow = () => ({ status: "running", latestRunStartedAt: ago(0), activityRunStartedAt: ago(0) });

/** Each step changes threads the way a live push would. The last step undoes the others, so the loop repeats. */
const STEPS: (() => void)[] = [
  () => touch("m1", completedNow()),
  () => setPr("demo-1", 2101, { checks: "passing" }),
  () => touch("demo-18", runningNow()),
  () => (setPr("demo-1", 2101, { review: "approved" }), setPr("demo-4", 2107, { mergeability: null })),
  () => setPr("demo-24", 3004, { draft: null }),
  () => (setPr("demo-24", 3004, { state: "merged" }), setPr("demo-24", 3001, { state: "closed" })),
  () => (touch("demo-12", runningNow()), touch("m1", runningNow())),
  () => ((extra.createdAt = extra.updatedAt = ago(0)), threads.push(extra)),
  () => touch("demo-14", { settledAt: ago(0) }),
  () => touch("demo-14", { settledAt: null }),
  () => threads.splice(threads.indexOf(extra), 1),
  () => {
    setPr("demo-1", 2101, { checks: "pending", review: null });
    setPr("demo-4", 2107, { mergeability: "conflicting" });
    setPr("demo-24", 3004, { draft: true, state: "open" });
    setPr("demo-24", 3001, { state: "open" });
    touch("demo-18", { status: "queued", activityRunStatus: null });
    touch("demo-12", { status: "failed", activityRunStatus: null });
  },
];

/** A gh stack whose first four PRs merged, so GitHub moved the base of each one to main. */
const FORMS = [
  [5301, "ds-301-input-tokens"],
  [5302, "ds-302-select-tokens"],
  [5303, "ds-303-checkbox-tokens"],
  [5304, "ds-304-radio-tokens"],
  [5305, "ds-305-switch-tokens"],
  [5306, "ds-306-slider-tokens"],
] as const;

/** The group part of the `/pr-graph` fixture of the demo map. */
const MAP_GRAPH: GroupGraphPart = {
  lanes: [
    {
      n: 1,
      label: "Tokens",
      explicit: true,
      keys: [
        { key: "DS-101", base: "main" },
        { key: "DS-102", base: "DS-101" },
        { key: "DS-103", base: "DS-102" },
      ],
    },
    { n: 2, label: "Overlays", explicit: true, keys: [{ key: "DS-201", base: "main" }] },
    {
      n: 3,
      label: "Forms",
      explicit: true,
      keys: FORMS.map(([n, head], i) => ({ key: head.slice(0, 6).toUpperCase(), base: i ? `DS-${n - 5001}` : "main" })),
    },
  ],
  stacks: [{ prs: DS_STACK }, { prs: FORMS.map(([n]) => n) }],
  settled: [],
  rows: [
    ...FORMS.map(([n, head], i) => ({
      ...prNode(pr(n, "linked", i < 4 ? "merged" : "open", { head, base: i === 5 ? FORMS[4][1] : "main" }), []),
      stack: { number: 93, pos: i + 1, total: FORMS.length },
      threadId: `forms-${n}`,
      threadHref: "#",
      projectId: "storefront",
    })),
    {
      ...prNode(
        pr(5104, "linked", "open", {
          head: "ds-104-menu-tokens",
          base: "ds-103-tooltip-tokens",
          title: "DS-104 Menu tokens",
        }),
        [],
      ),
      stack: { number: 91, pos: 4, total: 5 },
      threadId: null,
      threadHref: null,
      projectId: "storefront",
    },
    {
      ...prNode(
        pr(5120, "linked", "merged", { head: "ds-102-legacy-button", base: "main", title: "DS-102 Legacy button" }),
        [],
      ),
      threadId: null,
      threadHref: null,
      projectId: "storefront",
    },
  ],
  errors: [],
};

/** The `/pr-graph` fixture of the demo map scope. */
const GRAPH: PrGraphData = {
  at: new Date(now).toISOString(),
  roots: { storefront: "main" },
  mates: [
    {
      ...prNode(
        pr(5105, "stack", "open", {
          head: "ds-105-popover-tokens",
          base: "ds-104-menu-tokens",
          title: "DS-105 Popover tokens",
        }),
        [],
      ),
      stack: { number: 91, pos: 5, total: 5 },
      threadId: null,
      threadHref: null,
    },
  ],
  behind: { [prId({ repository: "", n: 5102 })]: 3 },
  group: MAP_GRAPH,
};

/** The `/pr-graph` fixture of the `dispatch` Lineage group: two projects, a key row with no thread, a settled member. */
const LINEAGE_GRAPH: PrGraphData = {
  at: GRAPH.at,
  roots: { api: "master", docs: "main" },
  mates: [],
  behind: {},
  group: {
    lanes: null,
    stacks: null,
    settled: [
      {
        id: "dispatch",
        title: "Cache rollout dispatch",
        status: "idle",
        createdAt: ago(400),
        href: "#",
        prs: [prNode(pr(4200, "created", "merged", { head: "cache-00-dispatch", base: "main" }), [])],
        projectId: "api",
      },
    ],
    rows: [
      {
        ...prNode(pr(4290, "linked", "open", { head: "cache-05-warm-up", base: "main", title: "Warm the cache" }), []),
        threadId: null,
        threadHref: null,
        projectId: "api",
      },
    ],
    errors: [],
  },
};

/** The `/pr-graph` fixture of the All scope. No entry in `roots` for `docs`. */
const ALL_GRAPH: PrGraphData = {
  at: GRAPH.at,
  roots: { storefront: "main", api: "master" },
  mates: [
    {
      ...prNode(
        pr(2109, "stack", "open", { head: "shop-420-gift-cards", base: "main", title: "SHOP-420 Gift cards" }),
        [],
      ),
      stack: { number: 87, pos: 5, total: 5 },
      threadId: null,
      threadHref: null,
    },
  ],
  behind: { [prId({ repository: "", n: 2102 })]: 2 },
  group: null,
};

/** The fixture of a project scope: the All answer cut to one project. The mate and the PR behind are in `storefront`. */
const projectGraph = (id: string): PrGraphData | null => {
  if (id !== "none" && !projects.has(id)) return null;
  const own = id === "storefront";
  return {
    ...ALL_GRAPH,
    roots: id in ALL_GRAPH.roots ? { [id]: ALL_GRAPH.roots[id] } : {},
    mates: own ? ALL_GRAPH.mates : [],
    behind: own ? ALL_GRAPH.behind : {},
  };
};

const pushes = new Set<() => void>();
const stress = stressConfig(process.env);
/** `STRESS_LIVE` swaps the demo threads and projects for seeded synthetic ones, and pushes one change every `STRESS_PUSH_MS`. */
if (stress) {
  const state = stressData(stress, now);
  const seeded = decodeStress(state);
  threads.splice(0, threads.length, ...seeded.threads);
  projects.clear();
  for (const [id, project] of seeded.projects) projects.set(id, project);
  let step = 0;
  setInterval(() => {
    for (const next of decodeThreads(stressStep(state, ++step))) {
      const at = threads.findIndex((x) => x.id === next.id);
      if (at < 0) threads.push(next);
      else threads[at] = next;
    }
    pushes.forEach((push) => push());
  }, stress.pushMs);
}
/** `PUSH=1` applies one fake live change every 3 s, in a loop, and pushes the new tree to each open stream. */
if (process.env.PUSH === "1" && !stress) {
  let step = 0;
  setInterval(() => {
    STEPS[step++ % STEPS.length]();
    pushes.forEach((push) => push());
  }, 3000);
}

const server = Bun.serve({
  /** Above the 30 s CLI timeout, so a slow send still gets its 502 body. */
  idleTimeout: 40,
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? 4774),
  routes: {
    "/": index,
    "/up-next": upNext,
    ...icons.routes,
    "/models": { GET: async () => Response.json(await offered()) },
    "/local-model": async (req) => {
      if (req.method === "PUT") {
        const b = (await req.json().catch(() => null)) as Partial<LocalConfig> | null;
        if (!b?.baseUrl || !b.model) return new Response("Not a valid config", { status: 400 });
        localConfig = { baseUrl: b.baseUrl, model: b.model };
      }
      return localAnswer();
    },
    "/model-pick": async (req) => {
      if (req.method === "PUT") {
        const b = (await req.json().catch(() => null)) as typeof savedPick | null;
        if (!b) return new Response("Not valid settings", { status: 400 });
        savedPick = { ...savedPick, ...b };
      }
      return pickAnswer();
    },
    ...sender.routes,
    ...viewsRoutes(join(tmpdir(), "thread-tree-demo-views")),
    ...lastMessageRoutes({ read: lastMessage, has: (id) => threads.some((th) => th.id === id) }),
    ...findRoutes((q) => settledRows.find(q)),
    ...settleRoutes({
      hasThread: (id) => threads.some((th) => th.id === id && !th.gone),
      dispatch: async (c) => {
        const id = c.threadId as string;
        if (process.env.SETTLE === "failed" && c.type !== "thread.snooze") throw new Error("Thread is not reachable.");
        if (c.type === "thread.settle") touch(id, { settledAt: ago(0) });
        else if (c.type === "thread.unsettle") touch(id, { settledAt: null });
        else touch(id, { snoozedUntil: c.snoozedUntil as string });
        pushes.forEach((push) => push());
      },
    }),
    ...workflowRoutes({
      call: async (tag, payload) => {
        const { runId, name } = payload as { runId: string; name?: string };
        if (tag === "workflows.cancel" && process.env.CANCEL_SLOW === "1") await Bun.sleep(31_000);
        const run = workflows.runs.find((r) => r.runId === runId);
        if (tag === "workflows.answer")
          workflows.questions = workflows.questions.filter((q) => q.runId !== runId || q.name !== name);
        else if (run) run.status = tag === "workflows.resume" ? "running" : "cancelled";
        pushes.forEach((push) => push());
        if (tag === "workflows.cancel" && process.env.CANCEL_SLOW === "1") throw new Error("timed out");
      },
    }),
    "/workflows/install": {
      POST: async () => {
        await Bun.sleep(900);
        if (process.env.WF_INSTALL_FAIL === "1")
          return Response.json(
            { error: "~/.t3/workflows/t3-thread-tree is not a symlink. Move it, then run again." },
            { status: 409 },
          );
        workflowsInstall = INSTALLS.bundle;
        pushes.forEach((push) => push());
        return Response.json({ written: ["land-stack.ts", "review-pr.ts", "wrap-up.ts"], kept: [] });
      },
    },
    ...settledRoutes({ page: (after, limit) => settledRows.page(after, limit) }),
    "/pr-graph": async (req) => {
      await Bun.sleep(1000);
      const scope = parseScope(new URL(req.url).searchParams.get("scope"));
      if (!scope) return new Response(null, { status: 404 });
      if (process.env.GRAPH === "down") return new Response(null, { status: 503 });
      if (scope.kind === "all") return Response.json(ALL_GRAPH);
      if (scope.kind === "project") {
        const data = projectGraph(scope.id);
        return data ? Response.json(data) : new Response(null, { status: 404 });
      }
      if (scope.kind === "lineage") {
        if (scope.id !== "dispatch") return new Response(null, { status: 404 });
        return Response.json(LINEAGE_GRAPH);
      }
      if (scope.key !== "/wiki/design-system") return new Response(null, { status: 404 });
      const errors = process.env.GRAPH === "fail" ? [{ key: "DS-201", text: "GitHub rate limit exceeded" }] : [];
      return Response.json({ ...GRAPH, group: { ...MAP_GRAPH, errors } });
    },
    "/events": async (req) => {
      server.timeout(req, 0);
      await Bun.sleep(Number(process.env.DELAY ?? 0));
      const params = new URL(req.url).searchParams;
      const rules = parseRules(params.get("rules"));
      const labels = parseLabels(params.get("labels") ?? "");
      const wantsLinear = params.get("linear") === "1";
      const linearTree = params.get("tree") === "linear";
      const enc = new TextEncoder();
      let send: (event: string, data: string) => void;
      const push = () => send("", treeFor(rules, labels, wantsLinear, linearTree));
      return new Response(
        new ReadableStream({
          start(ctrl) {
            send = (event, data) => ctrl.enqueue(enc.encode(`${event ? `event: ${event}\n` : ""}data: ${data}\n\n`));
            listeners.add(send);
            pushes.add(push);
            push();
          },
          cancel() {
            listeners.delete(send);
            pushes.delete(push);
          },
        }),
        { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" } },
      );
    },
  },
});
console.log(`demo tree on ${server.url}`);
