/** PROTOTYPE, throwaway. Renders the current variant's row hint. */
import { useSyncExternalStore } from "react";

import type { PrNode, ThreadNode } from "../../shared/tree.ts";
import { type OpenComment, openComments } from "./data.ts";
import { getVariant, subscribe } from "./variants.ts";

export function ProtoComments({ t }: { t: ThreadNode }) {
  const { Row } = useSyncExternalStore(subscribe, getVariant);
  const comments = new Map<number, OpenComment[]>();
  for (const p of t.prs) {
    const open = p.state === "open" ? openComments(p.n) : [];
    if (open.length) comments.set(p.n, open);
  }
  return <Row t={t} comments={comments} />;
}

/** Renders the current variant's mark on one PR chip, if it has one. */
export function ProtoChipPip({ p }: { p: PrNode }) {
  const { Chip } = useSyncExternalStore(subscribe, getVariant);
  const open = Chip && p.state === "open" ? openComments(p.n) : [];
  return Chip && open.length ? <Chip n={p.n} comments={open} /> : null;
}
