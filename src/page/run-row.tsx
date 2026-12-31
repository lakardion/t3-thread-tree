import { Check, CirclePause, LoaderCircle, Workflow, type LucideIcon } from "lucide-react";
import { useContext, useState, type ComponentType, type CSSProperties, type ReactNode, type Ref } from "react";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

import { flat, type RunInfo, type RunStep, type ThreadNode } from "../shared/tree.ts";
import { useNow } from "./clock.ts";
import { FoldMarks } from "./fold-marks.tsx";
import { agoAt, phraseWith } from "./format.ts";
import { PinnedMark, Pins } from "./pin-button.tsx";
import { Chevron, END_SLOT, ROW_BUTTON, RowMenu } from "./row-menu.tsx";
import { activity } from "./view.ts";

const LOOK: Record<RunInfo["state"], { icon: LucideIcon; color: string }> = {
  running: { icon: LoaderCircle, color: "text-status-working" },
  asks: { icon: Workflow, color: "text-status-plan" },
  paused: { icon: CirclePause, color: "text-status-failed" },
  done: { icon: Check, color: "text-status-done" },
};
const STEP_DOT: Record<RunStep["state"], string> = {
  done: "bg-status-done",
  now: "bg-status-working",
  failed: "bg-status-failed",
  pending: "bg-muted-foreground/30",
};
const STEP_WORD: Record<RunStep["state"], string> = {
  done: "done",
  now: "running",
  failed: "failed",
  pending: "not started",
};

const Strip = ({ steps }: { steps: RunStep[] }) => (
  <span
    className="flex flex-none items-center gap-0.5"
    title={steps.map((s) => `${s.name}: ${STEP_WORD[s.state]}`).join("\n")}
  >
    {steps.map((s, i) => (
      <span key={`${s.name}:${i}`} className={cn("h-1.5 w-4 rounded-full", STEP_DOT[s.state])} />
    ))}
  </span>
);

/**
 * A run node: a tinted row with the step strip, and a rail with one line per step. `Row` renders a step's thread or
 * child run. `liRef`, `liClass`, `liStyle`, `liVt`, `handle` and `pin` come from the caller, which owns the drag and
 * the row frame.
 */
export function RunRow({
  t,
  at,
  Row,
  liRef,
  liClass,
  liStyle,
  liVt,
  handle,
  pin,
  dim,
}: {
  t: ThreadNode;
  /** The row time: the newest of the run and its step threads. */
  at: number;
  Row: ComponentType<{ t: ThreadNode; inStack?: boolean; nested?: boolean }>;
  liRef: Ref<HTMLLIElement>;
  liClass?: string;
  liStyle?: CSSProperties;
  /** The `view-transition-name` that a transition sets on the row. */
  liVt?: string;
  handle?: ReactNode;
  pin?: { id: string; group?: boolean } | false;
  /** The view does not match the row: it shows muted. */
  dim?: boolean;
}) {
  const now = useNow();
  const [open, setOpen] = useState(true);
  const pinsCtx = useContext(Pins);
  const run = t.run!;
  const { icon: Icon, color } = LOOK[run.state];
  return (
    <Collapsible asChild open={open}>
      <li ref={liRef} className={cn("my-px", liClass)} style={liStyle} data-vt={liVt}>
        <div
          className="thread-row group/row relative flex min-h-9 min-w-0 items-center gap-x-2 rounded-[8px] border border-status-plan/30 bg-status-plan/5 py-1 pr-[7px] pl-2 text-[13px] leading-5"
          data-status={t.status}
          data-thread={t.id}
        >
          {handle}
          <Button
            variant="quiet"
            size="icon"
            className={cn(ROW_BUTTON, "flex-none")}
            aria-label={open ? "Fold run" : "Unfold run"}
            aria-expanded={open}
            data-fold
            data-stop={`fold:${t.id}`}
            onClick={() => setOpen(!open)}
          >
            <Chevron open={open} />
          </Button>
          <Icon className={cn("size-4 flex-none", color, run.state === "running" && "animate-spin")} />
          {pin && <PinnedMark id={pin.id} className={cn(ROW_BUTTON, "flex-none")} />}
          <a
            className={cn("min-w-0 flex-1 truncate font-semibold hover:underline", dim && "text-muted-foreground")}
            href={t.href}
            target="_blank"
            rel="noreferrer"
            data-stop={t.id}
          >
            {t.title}
          </a>
          <Strip steps={run.steps} />
          {!open && <FoldMarks {...activity(t.children.flatMap(flat))} />}
          <span className={cn("flex-none text-xs", color)} title={run.detail ?? undefined}>
            {phraseWith(t, now)}
          </span>
          <span className="flex-none font-mono text-[11px] text-muted-foreground">{run.workflow}</span>
          <span
            className="flex-none font-mono text-[11px] text-muted-foreground tabular-nums"
            title={`Last activity ${new Date(at).toLocaleString()}`}
          >
            {at > -Infinity && agoAt(at, now)}
          </span>
          <span
            aria-hidden
            data-hint="row"
            className="key-hint -top-3 right-8 items-center gap-2 rounded-md border bg-popover px-1.5 py-0.5 text-[11px] text-muted-foreground shadow-sm"
          >
            <span className="flex items-center gap-1">
              <Kbd>o</Kbd> Fold
            </span>
            {pin && pinsCtx && (
              <>
                <span className="flex items-center gap-1">
                  <Kbd>p</Kbd> Pin
                </span>
                <span className="flex items-center gap-1">
                  <Kbd>m</Kbd> Menu
                </span>
              </>
            )}
          </span>
          <span className="flex flex-none items-center gap-1.5">
            <RowMenu stop={t.id} className={cn(ROW_BUTTON, "flex-none")} pin={pin || undefined} />
            <span className={END_SLOT} />
          </span>
        </div>
        <CollapsibleContent asChild>
          <ul className="m-0 ml-3 list-none border-l-2 border-status-plan/30 p-0">
            {run.steps.map((s, i) => {
              const c = t.children.find((x) => x.id === s.child);
              return (
                <li key={`${s.name}:${i}`} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start">
                  <span className="flex h-9 items-center gap-1.5 pl-2 text-[11px] text-muted-foreground">
                    <span
                      className={cn(
                        "-ml-[13px] size-2 flex-none rounded-full ring-2 ring-background",
                        STEP_DOT[s.state],
                      )}
                    />
                    <span className="truncate font-mono">{s.name}</span>
                  </span>
                  {c ? (
                    <ul className={cn("m-0 list-none p-0", c.run && "pt-1")}>
                      <Row t={c} nested />
                    </ul>
                  ) : (
                    <span className="flex h-9 items-center text-xs text-muted-foreground/70">{STEP_WORD[s.state]}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </CollapsibleContent>
      </li>
    </Collapsible>
  );
}
