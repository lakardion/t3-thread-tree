import { Fragment } from "react";

import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

import { FIND_KEY, SAVE_AS_KEY, SAVE_KEY, SEND_KEY, UNDO_KEY } from "./find.tsx";
import type { KeyPlace } from "./keys.ts";
import { MAC } from "./platform.ts";

/** One key line: the caps, split on spaces, and what they do. */
export type KeyLine = [keys: string, action: string];

const mod = (key: string) => (MAC ? `⌘${key}` : `Ctrl+${key}`);

/** Every key of the app, by place, in the order the list shows them. */
export const KEY_GROUPS: { place: KeyPlace; label: string; keys: KeyLine[] }[] = [
  {
    place: "page",
    label: "Page",
    keys: [
      ["j k", "Move"],
      ["n", "Open next"],
      ["t", "Triage"],
      ["G", "PR graph"],
      ["d", "Looks done"],
      ["v", "Views"],
      ["[ ]", "Previous, next view"],
      ["1–9", "View"],
      ["f", "Filter"],
      ["D", "Display"],
      [SAVE_KEY, "Save view"],
      [SAVE_AS_KEY, "Save as new"],
      [",", "Settings"],
      [FIND_KEY, "Find"],
      [UNDO_KEY, "Undo settle"],
      ["?", "Keys"],
    ],
  },
  {
    place: "row",
    label: "Focused row",
    keys: [
      ["↑ ↓", "Move"],
      ["↵", "Open"],
      ["o", "Details"],
      ["l h", "Open, close details"],
      ["s", "Send"],
      ["e", "Settle, unsettle"],
      ["p", "Pin"],
      ["g", "Group PR graph"],
      ["m", "Row menu"],
    ],
  },
  {
    place: "header",
    label: "Focused header",
    keys: [
      ["↑ ↓", "Move"],
      ["↵ o", "Fold, unfold"],
      ["l h", "Unfold, fold"],
      ["p", "Pin"],
      ["g", "Group PR graph"],
      ["m", "Row menu"],
    ],
  },
  {
    place: "triage",
    label: "Triage",
    keys: [
      ["j →", "Skip"],
      ["e", "Settle"],
      ["z", "Snooze"],
      ["o", "Open in T3"],
      ["r", "Reply"],
      ["1–9", "Pick a chip"],
      ["space", "Show last message"],
      [SEND_KEY, "Send"],
      ["esc t", "Close"],
    ],
  },
  {
    place: "find",
    label: "Find",
    keys: [
      ["↑ ↓", "Move"],
      ["↵", "Open"],
      ["⇧↵", "Show in tree"],
      [mod("↵"), "Open, with Enter set to show in tree"],
      [">", "Start a workflow"],
      ["?", "Keys, with no query"],
      ["esc", "Close"],
    ],
  },
  {
    place: "graph",
    label: "PR graph",
    keys: [
      ["j k ↓ ↑", "Move"],
      ["h l ← →", "Base, child"],
      ["a A", "Next, previous anomaly"],
      ["↵", "Open thread"],
      ["p", "Open PR"],
      ["s", "Scope"],
      ["r", "Refresh"],
      ["esc", "Close"],
    ],
  },
  {
    place: "upNext",
    label: "Up next window",
    keys: [
      ["j k ↓ ↑", "Move"],
      ["↵ space", "Open"],
      ["n", "Open next"],
      ["esc", "Hide"],
    ],
  },
  {
    place: "app",
    label: "Desktop app",
    keys: [
      [MAC ? "⌥⌘U" : "Win+Alt+U", "Show, focus, hide Up next"],
      [mod("W"), "Close window"],
      [mod(","), "Settings"],
    ],
  },
];

/** The Page keys, for the hold legend. */
export const PAGE_KEYS = KEY_GROUPS[0].keys;

const DESKTOP: KeyPlace[] = ["upNext", "app"];

/** The groups to show, the one of `here` first. The desktop groups show only in the desktop app. */
export const orderedGroups = (here: KeyPlace, desktop: boolean) => {
  const shown = KEY_GROUPS.filter((g) => desktop || !DESKTOP.includes(g.place));
  return [...shown.filter((g) => g.place === here), ...shown.filter((g) => g.place !== here)];
};

/** The `?` key list: every key by place, the current place first. Full screen at 720 px and below, as Find is. */
export function KeyListDialog({
  open,
  here,
  onOpenChange,
}: {
  open: boolean;
  here: KeyPlace;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-key-list=""
        className="max-h-[90dvh] gap-3 overflow-y-auto max-narrow:top-0 max-narrow:left-0 max-narrow:h-dvh max-narrow:max-h-none max-narrow:max-w-none! max-narrow:translate-x-0 max-narrow:translate-y-0 max-narrow:rounded-none max-narrow:border-0 sm:max-w-3xl"
      >
        <div className="grid gap-1">
          <DialogTitle>Keys</DialogTitle>
          <DialogDescription>Every key, by place. Where you are comes first.</DialogDescription>
        </div>
        <div className="columns-1 gap-3 space-y-1 sm:columns-2 lg:columns-3">
          {orderedGroups(here, !!window.desktopBridge).map((g) => (
            <section
              key={g.place}
              aria-label={g.label}
              className={cn(
                "break-inside-avoid rounded-md p-2",
                g.place === here && "bg-accent/60 ring-1 ring-ring/30",
              )}
            >
              <h3 className="m-0 mb-1.5 flex items-center gap-2 text-xs font-semibold">
                {g.label}
                {g.place === here && <Badge size="chip">Here</Badge>}
              </h3>
              <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 text-xs">
                {g.keys.map(([keys, action]) => (
                  <Fragment key={keys + action}>
                    <dt className="flex gap-1">
                      {keys.split(" ").map((k) => (
                        <Kbd key={k} size="sm">
                          {k}
                        </Kbd>
                      ))}
                    </dt>
                    <dd className="m-0 text-muted-foreground">{action}</dd>
                  </Fragment>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
