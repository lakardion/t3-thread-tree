import {
  ArrowRight,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  CircleCheckBig,
  ExternalLink,
  Inbox,
  LoaderCircle,
  MessageSquareText,
  Moon,
  Send,
  X,
} from "lucide-react";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Drawer as DrawerPrimitive } from "vaul";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { catchUpLines } from "../shared/desktop.ts";
import { isRun, type RunItem } from "../shared/runs.ts";
import type { CliStatus, SendError } from "../shared/send.ts";
import type { ThreadNode } from "../shared/tree.ts";
import { AsksLabel, NoAsk } from "./catch-up-line.tsx";
import { ago, stripKey } from "./format.ts";
import { Hint } from "./key-hints.tsx";
import { hasCatchUpLine } from "./needs-you.ts";
import { Reveal } from "./reveal.tsx";
import { RunCard } from "./run-card.tsx";
import { CliGate, LastMessage, SendErrorAlert, useLastMessage } from "./send-dialog.tsx";
import { postSend, postSettle, postSnooze, type Result } from "./send.ts";
import { STATUS, StatusIcon } from "./status-icon.tsx";
import { Cap, useTriageKeys } from "./triage-keys.tsx";
import { Switcher, useNarrow, variant } from "./triage.prototype.tsx";
import {
  cardOf,
  chips,
  finish,
  isApproval,
  newRound,
  pin,
  restart,
  skip,
  snoozeTimes,
  type Outcome,
} from "./triage.ts";
import { SECTIONS } from "./view.ts";

/** The header button: the queue count, the key `t`. It opens even with an empty queue, where the card says so. */
export function TriageButton({ count, open, toggle }: { count: number; open: boolean; toggle: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Toggle
          variant="outline"
          size="sm"
          className={cn("gap-1.5 text-foreground", count === 0 && "text-muted-foreground")}
          aria-label={`Triage, ${count} waiting`}
          aria-keyshortcuts="t"
          pressed={open}
          onPressedChange={toggle}
        >
          <Inbox />
          <span className="max-[720px]:hidden">Triage</span>
          <Hint surface="header" className="-top-2 -right-2">
            t
          </Hint>
          {count > 0 && (
            <span className="rounded-[4px] bg-status-needs-input px-1 text-[11px] text-white tabular-nums">
              {count}
            </span>
          )}
        </Toggle>
      </TooltipTrigger>
      <TooltipContent>{count > 0 ? "Go through what waits, one by one" : "Nothing waits"} · t</TooltipContent>
    </Tooltip>
  );
}

/** The raw last message. It mounts only while shown, so a card fetches nothing on its own. */
function Last({ t }: { t: ThreadNode }) {
  const text = useLastMessage(t.id, t.updatedAt);
  return <LastMessage text={text === undefined ? "Loading…" : (text ?? "No message.")} />;
}

/** The Catch-up of the card. Nothing without one. */
function CatchUpText({ t }: { t: ThreadNode }) {
  if (!hasCatchUpLine(t)) return null;
  const lines = catchUpLines(t.catchUp);
  if (!lines) return <Skeleton className="h-4 w-64 max-w-full motion-reduce:animate-none" />;
  if (lines.ask)
    return (
      <p className="m-0 text-sm leading-relaxed">
        <span className="text-muted-foreground">{lines.did} </span>
        <AsksLabel status={t.status} /> {lines.ask}
      </p>
    );
  return (
    <p className="m-0 flex flex-wrap items-baseline gap-1.5 text-sm text-muted-foreground">
      <NoAsk lines={lines} />
    </p>
  );
}

type CardProps = {
  t: ThreadNode;
  gone: boolean;
  pos: number;
  total: number;
  fresh: number;
  now: number;
  t3cli: CliStatus | null;
  upcoming: string[];
  onSkip: () => void;
  onFinish: (outcome: Outcome) => void;
  close: () => void;
  /** PROTOTYPE: compact controls; strip = folded to one line; next = show the Next line. */
  compact?: boolean;
  strip?: boolean;
  setStrip?: (v: boolean) => void;
  showNext?: boolean;
  onReply?: () => void;
};

/** PROTOTYPE: an icon-only action with its label in a tooltip. */
function IconAct({
  label,
  cap,
  onClick,
  children,
}: {
  label: string;
  cap: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={label} onClick={onClick}>
          {children}
          <Cap>{cap}</Cap>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label} · {cap}
      </TooltipContent>
    </Tooltip>
  );
}

const PEEK = "176px";
const FULL = 0.85;

/** One card. Keyed by thread, so each thread starts with an empty draft and no error. */
function Card({
  t,
  gone,
  pos,
  total,
  fresh,
  now,
  t3cli,
  upcoming,
  onSkip,
  onFinish,
  close,
  compact,
  strip,
  setStrip,
  showNext = true,
  onReply,
}: CardProps) {
  const [draft, setDraft] = useState("");
  const [more, setMore] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<SendError>();
  const field = useRef<HTMLTextAreaElement>(null);
  const approval = isApproval(t);
  const picks = chips(t);
  const canSend = t3cli?.available !== false && draft.trim() !== "" && !busy;

  /** The disabled fieldset drops focus from the field, so a failure gives it back. */
  useEffect(() => {
    if (err) field.current?.focus();
  }, [err]);

  const run = async (call: () => Promise<Result>, outcome: Outcome) => {
    if (busy) return;
    setBusy(true);
    setErr(undefined);
    const r = await call();
    setBusy(false);
    if (r.ok) onFinish(outcome);
    else setErr(r.err);
  };
  const send = () => canSend && void run(() => postSend(t.id, draft), "sent");
  const settle = () => void run(() => postSettle(t.id, true), "settled");
  const snooze = (at: Date) => void run(() => postSnooze(t.id, at.toISOString()), "snoozed");
  const open = () => {
    onSkip();
    location.assign(t.href);
  };
  const fill = (text: string) => {
    setDraft(text);
    field.current?.focus();
  };

  useTriageKeys((e, inField) => {
    if (inField) {
      if (e.key === "Escape" && e.target === field.current) {
        e.preventDefault();
        (e.target as HTMLElement).blur();
      }
      return;
    }
    if (e.key === "Escape" || e.key === "t") return close();
    if (busy) return;
    const n = Number(e.key);
    const act: Record<string, (() => void) | undefined> = gone
      ? { j: onSkip, ArrowRight: onSkip }
      : {
          e: settle,
          z: () => setMenu(true),
          o: open,
          j: onSkip,
          ArrowRight: onSkip,
          " ": () => setMore((m) => !m),
          r: approval
            ? undefined
            : () => {
                setStrip?.(false);
                onReply?.();
                requestAnimationFrame(() => field.current?.focus());
              },
        };
    const pick = !gone && !approval && n >= 1 && n <= picks.length ? () => fill(picks[n - 1].text) : act[e.key];
    if (!pick) return;
    e.preventDefault();
    pick();
  });

  const since = t.since ? ago(t.since, now) : "";
  if (strip)
    return (
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <StatusIcon t={t} now={now} />
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left text-sm font-semibold hover:underline"
          onClick={() => setStrip?.(false)}
        >
          {t.key && <span className="mr-1.5 font-mono text-xs text-muted-foreground">{t.key}</span>}
          {(t.key ? stripKey(t.title, t.key) : t.title) || t.id}
        </button>
        <span className="text-muted-foreground tabular-nums">
          {pos}/{total}
        </span>
        <Button variant="ghost" size="icon-xs" aria-label="Show the card" onClick={() => setStrip?.(false)}>
          <ChevronDown />
        </Button>
        <Button variant="ghost" size="xs" onClick={onSkip}>
          <ArrowRight />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label="Close Triage" onClick={close}>
          <X />
        </Button>
      </div>
    );
  return (
    <div className={cn("flex flex-col", compact ? "gap-1.5" : "gap-2.5")}>
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <StatusIcon t={t} now={now} />
        <span className={cn(STATUS[t.status].shape, "font-semibold whitespace-nowrap")}>
          {SECTIONS.find(([, , statuses]) => statuses.includes(t.status))?.[1]}
        </span>
        <span className={cn("text-muted-foreground", compact && "min-w-0 truncate")}>· {t.phrase}</span>
        {since && <span className={cn(STATUS[t.status].shape, "tabular-nums")}>{since}</span>}
        <span className="ml-auto whitespace-nowrap text-muted-foreground tabular-nums">
          {compact ? `${pos}/${total}` : `${pos} of ${total}`}
          {fresh > 0 && <span className="ml-1 text-status-needs-input">+{fresh} new</span>}
        </span>
        {setStrip && (
          <Button variant="ghost" size="icon-xs" aria-label="Fold the card" onClick={() => setStrip(true)}>
            <ChevronUp />
          </Button>
        )}
        <Button variant="ghost" size="icon-xs" aria-label="Close Triage" onClick={close}>
          <X />
        </Button>
      </div>
      <a href={t.href} className={cn("text-sm font-semibold break-words hover:underline", compact && "line-clamp-2")}>
        {t.key && <span className="mr-1.5 font-mono text-xs text-muted-foreground">{t.key}</span>}
        {(t.key ? stripKey(t.title, t.key) : t.title) || t.id}
      </a>
      {gone ? (
        <div className="rounded-md border border-dashed px-2 py-1.5 text-xs text-muted-foreground">
          No longer waits.{" "}
          <Button variant="link" size="xs" className="h-auto p-0" onClick={onSkip}>
            Next
          </Button>
        </div>
      ) : (
        <>
          <CatchUpText t={t} />
          {!compact && (
            <button
              type="button"
              className="self-start text-xs text-muted-foreground hover:underline"
              onClick={() => setMore((m) => !m)}
            >
              {more ? "Hide" : "Show"} last message <Cap>space</Cap>
            </button>
          )}
          {more && <Last t={t} />}
          <fieldset disabled={busy} className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
            {approval ? (
              <div className="flex flex-col gap-2 rounded-md bg-muted p-2 text-sm">
                T3 does not take an approval as a message. Approve it in T3.
                <Button size="sm" className="self-start" onClick={open}>
                  <ExternalLink /> Open in T3 <Cap>o</Cap>
                </Button>
              </div>
            ) : (
              <>
                {picks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {picks.map((c, i) => (
                      <Button
                        key={`${i}${c.label}`}
                        variant="outline"
                        size="xs"
                        title={c.text}
                        onClick={() => fill(c.text)}
                      >
                        <Cap>{String(i + 1)}</Cap> {c.label}
                      </Button>
                    ))}
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <Textarea
                    ref={field}
                    aria-label="Reply"
                    placeholder="Reply…"
                    rows={compact ? 1 : 2}
                    className="max-h-40 min-h-9 flex-1 resize-none text-sm"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onFocus={onReply}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        send();
                      }
                    }}
                  />
                  <CliGate t3cli={t3cli}>
                    {compact ? (
                      <Button size="icon" aria-label="Send" disabled={!canSend} onClick={send}>
                        {busy ? <LoaderCircle className="animate-spin" /> : <Send />}
                      </Button>
                    ) : (
                      <Button size="sm" disabled={!canSend} onClick={send}>
                        {busy ? <LoaderCircle className="animate-spin" /> : <Send />} Send
                      </Button>
                    )}
                  </CliGate>
                </div>
              </>
            )}
            {err && <SendErrorAlert err={err} />}
            {compact ? (
              <div className="flex items-center gap-1">
                <IconAct label="Settle" cap="e" onClick={settle}>
                  <CircleCheckBig />
                </IconAct>
                <DropdownMenu open={menu} onOpenChange={setMenu}>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-xs" aria-label="Snooze">
                      <Moon />
                      <Cap>z</Cap>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {snoozeTimes(new Date(now)).map(({ label, at }) => (
                      <DropdownMenuItem key={label} onSelect={() => snooze(at)}>
                        {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {!approval && (
                  <IconAct label="Open in T3" cap="o" onClick={open}>
                    <ExternalLink />
                  </IconAct>
                )}
                <IconAct
                  label={more ? "Hide last message" : "Show last message"}
                  cap="space"
                  onClick={() => setMore((m) => !m)}
                >
                  <MessageSquareText />
                </IconAct>
                <Button variant="ghost" size="xs" className="ml-auto" onClick={onSkip}>
                  Skip <Cap>j</Cap> <ArrowRight />
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1">
                <Button variant="ghost" size="xs" onClick={settle}>
                  <CircleCheckBig /> Settle <Cap>e</Cap>
                </Button>
                <DropdownMenu open={menu} onOpenChange={setMenu}>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="xs">
                      <Moon /> Snooze <Cap>z</Cap>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {snoozeTimes(new Date(now)).map(({ label, at }) => (
                      <DropdownMenuItem key={label} onSelect={() => snooze(at)}>
                        {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {!approval && (
                  <Button variant="ghost" size="xs" onClick={open}>
                    <ExternalLink /> Open in T3 <Cap>o</Cap>
                  </Button>
                )}
                <Button variant="ghost" size="xs" className="ml-auto" onClick={onSkip}>
                  Skip <Cap>j</Cap> <ArrowRight />
                </Button>
              </div>
            )}
          </fieldset>
        </>
      )}
      {showNext && upcoming.length > 0 && (
        <p className="m-0 truncate border-t pt-2 text-xs text-muted-foreground">Next: {upcoming.join(" · ")}</p>
      )}
    </div>
  );
}

/** The end of the walk: counts, a way back to the skipped threads, and a slot for an offer. */
function End({
  done,
  skippedLeft,
  onRestart,
  close,
  extra,
}: {
  done: Map<string, Outcome>;
  skippedLeft: number;
  onRestart: () => void;
  close: () => void;
  extra?: ReactNode;
}) {
  useTriageKeys((e, inField) => !inField && (e.key === "Escape" || e.key === "t") && close());
  const n = (o: Outcome) => [...done.values()].filter((x) => x === o).length;
  return (
    <div className="flex flex-col items-center gap-2 py-3 text-center">
      <CheckCheck className="size-5 text-status-done" />
      <span className="text-sm font-semibold">Nothing waits</span>
      <span className="text-xs text-muted-foreground">
        {[
          `${n("sent")} sent`,
          `${n("settled")} settled`,
          `${n("snoozed")} snoozed`,
          ...(["answered", "resumed", "cancelled"] as const).flatMap((o) => (n(o) > 0 ? [`${n(o)} ${o}`] : [])),
        ].join(" · ")}
      </span>
      <div data-slot="triage-end-extra">{extra}</div>
      <div className="flex gap-2">
        {skippedLeft > 0 && (
          <Button variant="outline" size="sm" onClick={onRestart}>
            Start again ({skippedLeft} skipped)
          </Button>
        )}
        <Button size="sm" onClick={close}>
          Close
        </Button>
      </div>
    </div>
  );
}

/** The sticky card at the top of the list. It mounts on open, so each open starts a new round. */
export function TriageCard({
  queue,
  live,
  now,
  t3cli,
  close,
  endExtra,
}: {
  queue: (ThreadNode | RunItem)[];
  live: Map<string, ThreadNode | RunItem>;
  now: number;
  t3cli: CliStatus | null;
  close: () => void;
  endExtra?: ReactNode;
}) {
  const reveal = useContext(Reveal);
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });
  const [round, setRound] = useState(() => newRound(queue));
  const pinned = pin(round, queue);
  if (pinned !== round) setRound(pinned);
  const card = cardOf(queue, round);
  /** A thread that left the tree keeps its last node, so its card can say it no longer waits. */
  const [kept, setKept] = useState<ThreadNode | RunItem>();
  const node = card.id ? live.get(card.id) : undefined;
  if (node && node !== kept) setKept(node);
  const t = node ?? (kept?.id === card.id ? kept : undefined);
  const onRun = !!t && isRun(t);
  /** PROTOTYPE: the variant look, only at 720 px and below. */
  const narrow = useNarrow();
  const v = narrow ? variant() : "A";
  const [strip, setStrip] = useState(true);
  const [snap, setSnap] = useState<number | string | null>(PEEK);
  const look = { compact: v !== "A", showNext: v === "A" || v === "C", ...(v === "D" ? { strip, setStrip } : {}) };
  const box = useRef<HTMLElement>(null);
  /** PROTOTYPE: scroll padding so a revealed row lands outside the card. A shows the current behavior. */
  useEffect(() => {
    const el = box.current;
    const scroller = el?.parentElement?.closest<HTMLElement>(".overflow-y-auto");
    if (!el || !scroller) return;
    const set = () => {
      const h = v === "F" ? `${parseInt(PEEK) + 12}px` : `${el.offsetHeight + 12}px`;
      scroller.style.scrollPaddingTop = v === "B" || v === "D" ? h : "";
      scroller.style.scrollPaddingBottom = v === "C" || v === "F" ? h : "";
      scroller.style.paddingBottom = v === "C" || v === "F" ? h : "";
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      scroller.style.scrollPaddingTop = "";
      scroller.style.scrollPaddingBottom = "";
      scroller.style.paddingBottom = "";
    };
  }, [v]);
  useEffect(() => {
    const id = card.id;
    /** `reveal` flushes a render, which React forbids inside an effect. */
    if (id && !onRun) queueMicrotask(() => void revealRef.current(id));
  }, [card.id, onRun]);

  const body =
    card.id && t ? (
      isRun(t) ? (
        <RunCard
          key={t.id}
          r={t}
          gone={card.gone}
          pos={card.pos}
          total={card.total}
          fresh={card.fresh}
          now={now}
          upcoming={card.upcoming.map((id) => live.get(id)?.title || id)}
          onSkip={() => setRound((r) => skip(r, t.id))}
          onFinish={(o) => setRound((r) => finish(r, t.id, o))}
          close={close}
        />
      ) : (
        <Card
          key={t.id}
          t={t}
          gone={card.gone}
          pos={card.pos}
          total={card.total}
          fresh={card.fresh}
          now={now}
          t3cli={t3cli}
          {...look}
          onReply={() => setSnap(FULL)}
          upcoming={card.upcoming.map((id) => live.get(id)?.title || id)}
          onSkip={() => setRound((r) => skip(r, t.id))}
          onFinish={(o) => setRound((r) => finish(r, t.id, o))}
          close={close}
        />
      )
    ) : (
      <End
        done={round.done}
        skippedLeft={card.skippedLeft}
        onRestart={() => setRound(restart)}
        close={close}
        extra={endExtra}
      />
    );

  /** PROTOTYPE: variant F, a bottom drawer that peeks and snaps open. Non-modal, so the tree stays usable. */
  if (v === "F")
    return (
      <section ref={box} aria-label="Triage">
        <Switcher />
        <DrawerPrimitive.Root
          open
          modal={false}
          dismissible={false}
          snapPoints={[PEEK, FULL]}
          activeSnapPoint={snap}
          setActiveSnapPoint={setSnap}
        >
          <DrawerPrimitive.Portal>
            <DrawerPrimitive.Content
              aria-describedby={undefined}
              data-triage-drawer=""
              className="fixed inset-x-0 bottom-0 z-40 flex h-dvh flex-col rounded-t-xl border-t bg-card shadow-[0_-8px_24px_rgb(0_0_0/0.18)] outline-none"
            >
              <button
                type="button"
                aria-label={snap === FULL ? "Lower the card" : "Raise the card"}
                className="mx-auto my-2 h-1.5 w-12 shrink-0 rounded-full bg-muted-foreground/40"
                onClick={() => setSnap(snap === FULL ? PEEK : FULL)}
              />
              <DrawerPrimitive.Title className="sr-only">Triage</DrawerPrimitive.Title>
              <div className={cn("min-h-0 flex-1 px-3 pb-3", snap === FULL ? "overflow-y-auto" : "overflow-hidden")}>
                {body}
              </div>
            </DrawerPrimitive.Content>
          </DrawerPrimitive.Portal>
        </DrawerPrimitive.Root>
      </section>
    );

  return (
    <section
      ref={box}
      aria-label="Triage"
      className={cn(
        "z-30 bg-background",
        v === "C" ? "fixed inset-x-3 bottom-3 bg-transparent" : "mb-3",
        (v === "A" || v === "B" || v === "D") && "sticky top-0",
        v === "E" && "relative",
      )}
    >
      <Switcher />
      <div
        className={cn(
          "rounded-lg border bg-card shadow-sm",
          v === "A" ? "p-3" : "p-2",
          v === "C" && "max-h-[50dvh] overflow-y-auto shadow-lg",
          v === "B" && "max-h-[45dvh] overflow-y-auto",
        )}
      >
        {body}
      </div>
    </section>
  );
}
