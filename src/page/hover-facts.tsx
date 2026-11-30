import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import type { ThreadNode } from "../shared/tree.ts";
import { useNow } from "./clock.ts";
import { agoAt } from "./format.ts";
import { ageTip, closedCounts, type Time } from "./view.ts";

/** The row age. The tooltip text is also its accessible name, so a screen reader gets the full time. `now` replaces the clock. */
export function RowAge({ t, time, now }: { t: ThreadNode; time: Time; now?: number }) {
  const clock = useNow();
  const age = agoAt(time.at, now ?? clock);
  const tip = ageTip(t, time);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={`${age}, ${tip}`}
          className="font-mono text-[11px] text-muted-foreground tabular-nums max-tight:hidden"
        >
          {age}
        </span>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

/** What the summary of a closed branch shows, as text: counts per status section, else the phrase of each thread. */
export function closedText(ts: ThreadNode[]): string {
  const counts = closedCounts(ts);
  return counts.length > 0 ? counts.map((g) => `${g.n} ${g.label}`).join(", ") : ts.map((t) => t.phrase).join(", ");
}

/** Hidden text in a head stop that adds the hover-only facts of the head to its accessible name. */
export function HeadNote({ parts }: { parts: (string | false | undefined)[] }) {
  const text = parts.filter(Boolean).join(", ");
  return text ? <span className="sr-only">, {text}</span> : null;
}
