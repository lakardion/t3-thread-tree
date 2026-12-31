import { ExternalLink, Map as MapIcon, MessageSquare, Network } from "lucide-react";
import { useContext, useState, type ComponentType, type CSSProperties, type ReactNode, type Ref } from "react";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

import { flat, type Group, type ThreadNode } from "../shared/tree.ts";
import { FoldMarks, marksText } from "./fold-marks.tsx";
import { lineageScope } from "./graph-scope.ts";
import { HeadNote } from "./hover-facts.tsx";
import { PinnedMark, Pins } from "./pin-button.tsx";
import { rowPin } from "./row-menu.ts";
import { Chevron, END_SLOT, OPEN_LINK, ROW_BUTTON, RowMenu } from "./row-menu.tsx";
import { activity, folds, type SectionPath } from "./view.ts";

const MAP_TONE = "text-amber-600 dark:text-amber-400";

type RowProps = {
  t: ThreadNode;
  chip?: string;
  block?: ThreadNode;
  nested?: boolean;
  project?: Group;
  corners?: string;
  end?: ReactNode;
  fold?: ReactNode;
  handle?: ReactNode;
  pin?: { id: string; group?: boolean } | false;
  graph?: string | null;
  /** The closed-group summary, shown first in the row end. */
  summary?: ReactNode;
};

/** Consecutive children with one `rail.id` form one run. Any other child is a run of one. */
export function railRuns(children: ThreadNode[]): ThreadNode[][] {
  return children.reduce<ThreadNode[][]>((out, c) => {
    const last = out.at(-1);
    if (c.rail && last?.[0].rail?.id === c.rail.id) last.push(c);
    else out.push([c]);
    return out;
  }, []);
}

/** The stack groups of a run, one per member, for a stack rail under `parentId`. */
export function railGroups(parentId: string, run: ThreadNode[]): Group[] {
  return run.map((c) => ({
    id: `${parentId}:${c.id}`,
    label: c.key ?? c.title,
    kind: "stack",
    stack: c.rail,
    groups: [],
    threads: [c],
  }));
}

const RAIL_TONE = {
  amber: ["bg-amber-500/40", "border-amber-500/40"],
  muted: ["bg-muted-foreground/40", "border-muted-foreground/40"],
} as const;

/** The rail beside one item of a list: a straight line past it, or a rounded elbow into the last item. The parent `li` is `relative`. */
export function RailLine({ last, tone }: { last: boolean; tone: keyof typeof RAIL_TONE }) {
  const [bg, border] = RAIL_TONE[tone];
  return last ? (
    <span
      aria-hidden
      className={cn("absolute top-0 left-0 h-[18px] w-2 rounded-bl-[8px] border-b-2 border-l-2", border)}
    />
  ) : (
    <span aria-hidden className={cn("absolute inset-y-0 left-0 w-0.5", bg)} />
  );
}

const MAP_DOT =
  "absolute top-[18px] left-1 flex size-5 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-card";

/**
 * A Lineage group: the root row, or a Lineage or Map header, then the members. A group with a map key gets the amber
 * look, any other group the neutral look. `Row` renders a member, a sub-map or a thread row; `Rail` renders
 * consecutive members of one PR stack. `liRef`, `liClass`, `liStyle`, `liVt`, `handle` and `pin` come from the caller,
 * which owns the drag and the row frame. In a section, a row folds behind "+N other threads" when it and its
 * subthreads are context rows.
 */
export function MapGroup({
  t,
  chip,
  tip,
  project,
  open,
  toggle,
  section,
  Row,
  Rail,
  liRef,
  liClass,
  liStyle,
  liVt,
  handle,
  pin,
}: {
  t: ThreadNode;
  chip?: string;
  /** The hover of the Map header, which shows no age. */
  tip?: string;
  /** The project column of the map thread row; the caller draws the project border. */
  project?: Group;
  open: boolean;
  toggle: () => void;
  section: SectionPath | null;
  Row: ComponentType<RowProps>;
  Rail: ComponentType<{ run: Group[] }>;
  liRef: Ref<HTMLLIElement>;
  liClass?: string;
  liStyle?: CSSProperties;
  /** The `view-transition-name` that a transition sets on the row. */
  liVt?: string;
  handle?: ReactNode;
  /** The pin of the group. False for none. */
  pin?: { id: string; group?: boolean } | false;
}) {
  const [showOther, setShowOther] = useState(false);
  const pinsCtx = useContext(Pins);
  const info = t.map!;
  const scope = lineageScope(t);
  const isMap = !!info.key;
  const Icon = isMap ? MapIcon : Network;
  const tone = isMap ? MAP_TONE : "text-muted-foreground";
  const iconLabel = isMap ? "Map" : "Lineage group";
  const link = info.root ? "Open root thread in T3" : "Open map thread in T3";
  const members = t.children.flatMap(flat);
  const count = members.length;
  const marks = open ? null : <FoldMarks {...activity(members)} />;
  const entries = railRuns(t.children);
  const folded = section ? entries.filter((e) => e.every((c) => folds(c, section))) : [];
  /** With no counted row to fold, nothing hides: held rows stay shown. */
  const hidden = folded.flat().some((c) => !c.held) ? folded : [];
  const shown = showOther ? entries : entries.filter((e) => !hidden.includes(e));
  /** Held rows count for nothing. */
  const hiddenRows = hidden.flat().filter((c) => !c.held).length;
  const items = [
    ...shown.map((e) =>
      e.length > 1 ? <Rail key={e[0].id} run={railGroups(t.id, e)} /> : <Row key={e[0].id} t={e[0]} nested />,
    ),
    ...(hiddenRows > 0
      ? [
          <li key="other" className="list-none">
            <button
              type="button"
              className="rounded-full border border-dashed px-2 py-px text-[11px] text-muted-foreground hover:text-foreground pointer-coarse:min-h-11"
              aria-expanded={showOther}
              onClick={() => setShowOther(!showOther)}
            >
              {showOther ? "Hide " : "+"}
              {hiddenRows} other {hiddenRows === 1 ? "thread" : "threads"}
            </button>
          </li>,
        ]
      : []),
  ];
  const countLabel = count === 1 ? "1 thread" : `${count} threads`;
  const memberCount = open ? null : (
    <span role="img" aria-label={countLabel} title={countLabel} className="relative flex">
      <MessageSquare className="size-3.5 text-muted-foreground" aria-hidden />
      <span
        aria-hidden
        className="absolute -top-1.5 -right-2 min-w-3.5 rounded-full bg-muted px-0.5 text-center text-[9px] leading-3.5 font-medium text-foreground tabular-nums"
      >
        {count}
      </span>
    </span>
  );

  return (
    <Collapsible asChild open={open}>
      <li ref={liRef} className={cn("relative my-px list-none", liClass)} style={liStyle} data-vt={liVt}>
        <div className="relative pl-7 max-narrow:pl-6">
          <span className={cn(MAP_DOT, "max-narrow:left-0", isMap ? "border-amber-500/60" : "border-border")}>
            <Icon className={cn("size-3", tone)} aria-hidden />
          </span>
          {info.header ? (
            <div
              className="group/row map-head relative flex h-9 min-w-0 items-center gap-2 rounded-[8px] px-2 text-xs hover:bg-accent"
              title={tip}
            >
              {handle}
              <button
                type="button"
                data-stop={t.id}
                aria-expanded={open}
                onClick={toggle}
                className="flex min-w-0 items-center gap-2 text-left select-none after:absolute after:inset-0 pointer-coarse:min-h-11"
              >
                <Chevron open={open} />
                <span className="sr-only">{iconLabel}</span>
                <span className="truncate font-semibold">{info.name}</span>
                <HeadNote parts={[open ? undefined : marksText(activity(members)), tip]} />
              </button>
              {info.href && (
                <a href={info.href} aria-label={link} title={link} className={OPEN_LINK}>
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              )}
              {pin && <PinnedMark id={pin.id} className={ROW_BUTTON} />}
              {marks}
              <span
                aria-hidden
                data-hint="row"
                className="key-hint -top-3 right-8 items-center gap-2 rounded-md border bg-popover px-1.5 py-0.5 text-[11px] text-muted-foreground shadow-sm"
              >
                <span className="flex items-center gap-1">
                  <Kbd>o</Kbd> Fold
                </span>
                {pin && pinsCtx && (
                  <span className="flex items-center gap-1">
                    <Kbd>p</Kbd> Pin
                  </span>
                )}
                {scope && (
                  <span className="flex items-center gap-1">
                    <Kbd>g</Kbd> Graph
                  </span>
                )}
                {((pin && pinsCtx) || scope) && (
                  <span className="flex items-center gap-1">
                    <Kbd>m</Kbd> Menu
                  </span>
                )}
              </span>
              <span className="relative z-10 ml-auto flex flex-none items-center gap-1.5">
                <RowMenu stop={t.id} className={ROW_BUTTON} pin={pin ? { id: pin.id } : undefined} graph={scope} />
                <span className={END_SLOT}>{memberCount}</span>
              </span>
            </div>
          ) : (
            <ul className="m-0 min-w-0 list-none p-0">
              <Row
                t={{ ...t, children: [], map: undefined }}
                block={t}
                chip={chip}
                project={project}
                corners="border-l-0 pl-0"
                nested
                handle={handle}
                pin={rowPin("lineage-root", pin ? pin.id : undefined) ?? false}
                graph={scope}
                summary={marks}
                fold={
                  <Button
                    variant="quiet"
                    size="icon"
                    className={cn(ROW_BUTTON, "flex-none")}
                    aria-label={open ? "Fold group" : "Unfold group"}
                    aria-expanded={open}
                    data-fold
                    data-stop={`fold:${t.id}`}
                    onClick={toggle}
                  >
                    <Chevron open={open} />
                  </Button>
                }
                end={<span className={END_SLOT}>{memberCount}</span>}
              />
            </ul>
          )}
        </div>
        {items.length > 0 && (
          <CollapsibleContent asChild>
            <ul className="m-0 ml-[13px] list-none p-0 max-narrow:ml-[9px]">
              {items.map((el, i) => (
                <li key={el.key} className="relative list-none pl-3 max-narrow:pl-2">
                  <RailLine last={i === items.length - 1} tone={isMap ? "amber" : "muted"} />
                  <ul className="m-0 flex list-none flex-col p-0">{el}</ul>
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        )}
      </li>
    </Collapsible>
  );
}
