/**
 * Throwaway prototype file: auto-merge lightning mark variants. Delete it, with its `variants.ts` entry and the
 * `<PrototypeSlot>` calls, once a variant is picked.
 */
import { Zap } from "lucide-react";

import type { PrNode } from "../../shared/tree.ts";
import type { Variant } from "./variants.ts";

type Props = { p?: PrNode; stack?: boolean };

/** A prototype shows on every open PR and every stack chip, whatever the data says. */
const shown = ({ p, stack }: Props) => stack === true || p?.state === "open";

const disk = "grid size-3.5 place-items-center rounded-full bg-background ring-1 ring-border";
const bolt = "size-2.5 text-status-done fill-current";

const mark = (className: string, icon: string = bolt) =>
  function Mark(props: Props) {
    return shown(props) ? (
      <span className={`pointer-events-none absolute ${className}`} title="Auto-merge on" aria-hidden>
        <Zap className={icon} />
      </span>
    ) : null;
  };

const halo = "[filter:drop-shadow(0_0_1px_var(--background))_drop-shadow(0_0_1px_var(--background))]";

const model = "Claude Opus";

export const variants: Variant<Props>[] = [
  {
    key: "corner-tl",
    name: "Top-left badge",
    model,
    idea: "Green bolt on a round page-colored disk, top-left corner.",
    Component: mark(`-top-1.5 -left-1.5 ${disk}`),
  },
  {
    key: "corner-br",
    name: "Bottom-right badge",
    model,
    idea: "The same disk, bottom-right corner.",
    Component: mark(`-bottom-1.5 -right-1.5 ${disk}`),
  },
  {
    key: "top-notch",
    name: "Notch on top edge",
    model,
    idea: "Bare bolt centered on the top border, cutting it.",
    Component: mark("-top-[7px] left-1/2 -translate-x-1/2 bg-background px-px"),
  },
  {
    key: "left-edge",
    name: "On the left edge",
    model,
    idea: "Bare filled bolt hanging over the left border at mid height.",
    Component: mark("-left-[5px] top-1/2 -translate-y-1/2 bg-background py-px"),
  },
  {
    key: "amber-tl",
    name: "Amber top-left, no disk",
    model,
    idea: "Amber bolt with a page-colored halo, top-left corner.",
    Component: mark(
      "-top-1.5 -left-1.5",
      "size-3 fill-amber-400 text-amber-500 [filter:drop-shadow(0_0_1px_var(--background))_drop-shadow(0_0_1px_var(--background))]",
    ),
  },
  {
    key: "amber-thin",
    name: "Amber, thin stroke",
    model,
    idea: "Amber bolt with a 1px stroke.",
    Component: mark("-top-1.5 -left-1.5", `size-3 fill-amber-400 text-amber-500 [stroke-width:1] ${halo}`),
  },
  {
    key: "amber-small",
    name: "Amber, smaller",
    model,
    idea: "A smaller amber bolt with a thin stroke.",
    Component: mark("-top-1.5 -left-1.5", `size-2.5 fill-amber-400 text-amber-500 [stroke-width:1.5] ${halo}`),
  },
  {
    key: "amber-outline",
    name: "Amber outline only",
    model,
    idea: "Amber outline, no fill.",
    Component: mark("-top-1.5 -left-1.5", `size-3 fill-none text-amber-500 [stroke-width:1.75] ${halo}`),
  },
];
