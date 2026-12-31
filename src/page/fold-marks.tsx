import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { LegendIcon } from "./status-icon.tsx";
import type { Activity } from "./view.ts";

/** The text of the marks of a closed fold, for a screen reader: "1 needs input, 2 working". Empty with none. */
export const marksText = ({ asks, busy }: Pick<Activity, "asks" | "busy">): string =>
  [asks > 0 && `${asks} needs input`, busy > 0 && `${busy} working`].filter(Boolean).join(", ");

/**
 * The marks of a closed fold: threads that need input and threads that work. It renders nothing at 0. The words hide
 * below the `narrow` breakpoint, and the loader turns only with `turns`. The badges are not positioned, so a click on
 * them reaches the overlay of the fold trigger.
 */
export function FoldMarks({ asks, busy, turns }: Activity) {
  if (asks === 0 && busy === 0) return null;
  return (
    <span className="flex flex-none items-center gap-1.5">
      {asks > 0 && (
        <Badge variant="quiet" size="chip" title={`${asks} needs input`} className="flex-none tabular-nums">
          <LegendIcon status="needs-input" phrase="Input" />
          {asks} <span className="max-narrow:sr-only">needs input</span>
        </Badge>
      )}
      {busy > 0 && (
        <Badge
          variant="quiet"
          size="chip"
          title={`${busy} working`}
          className={cn("flex-none tabular-nums", turns && "ongoing")}
        >
          <LegendIcon status="working" phrase="" />
          {busy} <span className="max-narrow:sr-only">working</span>
        </Badge>
      )}
    </span>
  );
}
