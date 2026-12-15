/**
 * Prototype variant registry and the current-variant store, seeded from `?variant=`.
 * A prototype branch imports each model's `variants` array from `./<model>.tsx` and spreads it into `ALL`.
 */
import type { ReactNode } from "react";

import { variants as claude } from "./claude.tsx";

/** `P` defaults to `never`, so a variant with any props fits in `ALL`. */
export type Variant<P = never> = {
  key: string;
  name: string;
  /** The model that wrote the variant, e.g. "Claude Opus". Empty for the baseline. */
  model: string;
  /** One line: the idea of this variant. */
  idea: string;
  Component: (props: P) => ReactNode;
};

const CURRENT: Variant = { key: "current", name: "Today", model: "", idea: "The app as it is.", Component: () => null };

export const ALL: Variant[] = [CURRENT, ...(claude as Variant[])];

const param = new URLSearchParams(location.search).get("variant");
/** The switcher shows only when the page loaded with `?variant=`. */
export const enabled = param !== null;
let current = ALL.find((v) => v.key === param) ?? CURRENT;
const listeners = new Set<() => void>();

export const getVariant = () => current;
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export function setVariant(key: string) {
  current = ALL.find((v) => v.key === key) ?? CURRENT;
  const url = new URL(location.href);
  url.searchParams.set("variant", current.key);
  history.replaceState(history.state, "", url);
  for (const fn of listeners) fn();
}
