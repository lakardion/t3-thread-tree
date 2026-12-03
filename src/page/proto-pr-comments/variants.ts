/** PROTOTYPE, throwaway. The variant registry and the current-variant store, seeded from `?variant=`. */
import type { ReactNode } from "react";

import type { ThreadNode } from "../../shared/tree.ts";
import type { OpenComment } from "./data.ts";
import { variants as opus } from "./opus.tsx";
import { variants as sol } from "./sol.tsx";

export type RowProps = {
  t: ThreadNode;
  /** PR number → its open, non-bot comments. Only open PRs with at least one such comment. Can be empty. */
  comments: Map<number, OpenComment[]>;
};

export type Variant = {
  key: string;
  name: string;
  /** One line: the idea of this variant. */
  idea: string;
  Row: (props: RowProps) => ReactNode;
  /** Optional mark drawn on one PR chip, for that PR's open comments. The chip wrapper is `relative`. */
  Chip?: (props: { n: number; comments: OpenComment[] }) => ReactNode;
};

export type Entry = Variant & { model: "none" | "opus" | "sol" };

const OFF: Entry = { key: "off", model: "none", name: "Today", idea: "No comment hint.", Row: () => null };

export const ALL: Entry[] = [
  OFF,
  ...opus.map((v) => ({ ...v, model: "opus" as const })),
  ...sol.map((v) => ({ ...v, model: "sol" as const })),
];

const param = new URLSearchParams(location.search).get("variant");
/** The switcher shows only when the page loaded with `?variant=`. */
export const enabled = param !== null;
let current = ALL.find((v) => v.key === param) ?? OFF;
const listeners = new Set<() => void>();

export const getVariant = () => current;
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export function setVariant(key: string) {
  current = ALL.find((v) => v.key === key) ?? OFF;
  const url = new URL(location.href);
  url.searchParams.set("variant", current.key);
  history.replaceState(history.state, "", url);
  for (const fn of listeners) fn();
}
