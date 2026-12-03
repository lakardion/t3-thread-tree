/**
 * PROTOTYPE, throwaway. Stub review threads per demo PR number, shaped like T3's `PullRequestReviewThread`
 * reduced to what a row can use. Raw data holds bot and resolved threads; `openComments` drops both.
 */

export type Author = { login: string; name: string | null; isBot?: boolean };

/** One unresolved, non-bot review thread: its first comment, plus how many replies follow. */
export type OpenComment = {
  id: string;
  author: Author;
  body: string;
  /** Null for a comment on the PR as a whole. */
  path: string | null;
  line: number | null;
  createdAt: string;
  url: string;
  replies: number;
  isOutdated: boolean;
};

type RawThread = OpenComment & { isResolved: boolean };

const now = Date.now();
const ago = (min: number) => new Date(now - min * 60_000).toISOString();
const gh = (n: number) => `https://github.com/acme/storefront/pull/${n}`;

const ANA: Author = { login: "ana-lopez", name: "Ana López" };
const BEN: Author = { login: "bkramer", name: "Ben Kramer" };
const CHLOE: Author = { login: "chloe-w", name: "Chloé Weber" };
const DEV: Author = { login: "devraj", name: null };
const BOT: Author = { login: "coderabbitai", name: "CodeRabbit", isBot: true };
const DEPS: Author = { login: "dependabot", name: null, isBot: true };

let seq = 0;
function c(n: number, author: Author, body: string, over: Partial<RawThread> = {}): RawThread {
  seq += 1;
  return {
    id: `c${seq}`,
    author,
    body,
    path: "src/checkout/saved-cards.tsx",
    line: 40 + seq,
    createdAt: ago(seq * 23),
    url: `${gh(n)}#discussion_r${1000 + seq}`,
    replies: 0,
    isOutdated: false,
    isResolved: false,
    ...over,
  };
}

const many = (n: number, count: number) =>
  Array.from({ length: count }, (_, i) =>
    c(n, [ANA, BEN, CHLOE, DEV][i % 4], `Nit ${i + 1}: rename this to match the wallet naming.`, {
      path: `src/wallet/pass-${i % 3}.ts`,
      replies: i % 3,
    }),
  );

/** Raw threads per PR number. Cases: none, bot-only, resolved-only, one, three, twelve, one outdated, PR-level. */
const RAW: Record<number, RawThread[]> = {
  2101: [c(2101, BOT, "Consider memoizing this selector."), c(2101, DEPS, "Bump stripe-js to 4.2.0")],
  2102: [c(2102, ANA, "Looks good, one nit on the spacing.", { isResolved: true })],
  2104: [c(2104, BEN, "Draft: should Apple Pay hide when the merchant id is missing?", { path: null, line: null })],
  2107: [
    c(2107, CHLOE, "This drops the 3DS challenge when the card is saved. Blocking.", { replies: 2 }),
    c(2107, CHLOE, "Missing test for the expired-card path.", { path: "test/saved-cards.test.ts" }),
    c(2107, DEV, "Why a second fetch here? The card list is already in the store.", { isOutdated: true }),
    c(2107, BOT, "Potential null dereference on `card.brand`."),
    c(2107, ANA, "Typo in the label.", { isResolved: true }),
  ],
  2120: [c(2120, BEN, "Can we split the migration from the UI change?", { path: null, line: null, replies: 1 })],
  2088: [c(2088, ANA, "The retry loop never backs off."), c(2088, BOT, "Complexity is high in this function.")],
  3001: many(3001, 12),
  3004: [c(3004, DEV, "Please add the Linear key to the title.", { path: null, line: null })],
  4210: [c(4210, CHLOE, "Nice. One question on the cache key.", { replies: 4 })],
  2130: [c(2130, BOT, "Summary of changes …")],
};

/** Open, non-bot review threads of a PR, newest first. */
export function openComments(n: number): OpenComment[] {
  return (RAW[n] ?? [])
    .filter((t) => !t.isResolved && !t.author.isBot)
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Counts across every stub PR, for the switcher readout. */
export function stubCounts(): { open: number; bot: number; resolved: number } {
  const all = Object.values(RAW).flat();
  return {
    open: all.filter((t) => !t.isResolved && !t.author.isBot).length,
    bot: all.filter((t) => t.author.isBot).length,
    resolved: all.filter((t) => t.isResolved && !t.author.isBot).length,
  };
}
