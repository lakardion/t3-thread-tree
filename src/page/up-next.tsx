import { CirclePause, SkipForward, Workflow } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { catchUpLines, type UpNext, type UpNextRow } from "../shared/desktop.ts";
import { CrashBoundary, watchErrors } from "./crash.tsx";
import { ago, stripKey } from "./format.ts";
import { Hint, useKeyHints } from "./key-hints.tsx";
import { flag, KEY_HINTS_KEY, load } from "./prefs.ts";
import { ProjectIcon } from "./project-icon.tsx";
import { STATUS, StatusIcon } from "./status-icon.tsx";
import { entryRow, keptRow, stepRow, upNextKey } from "./up-next-keys.ts";

const THEME_KEY = "thread-tree:theme";

/** Follows the app theme: the saved choice, or the system when it is not "light" or "dark". */
function useTheme() {
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      let theme: string | null = null;
      try {
        theme = localStorage.getItem(THEME_KEY);
      } catch {}
      document.documentElement.classList.toggle("dark", theme === "dark" || (theme !== "light" && mq.matches));
    };
    const onStorage = (e: StorageEvent) => e.key === THEME_KEY && apply();
    apply();
    mq.addEventListener("change", apply);
    addEventListener("storage", onStorage);
    return () => {
      mq.removeEventListener("change", apply);
      removeEventListener("storage", onStorage);
    };
  }, []);
}

const readKeyHints = () => flag(true).parse(load(KEY_HINTS_KEY));

/** The "Show key hints" switch of the main window, kept in step through `storage` events. */
function useKeyHintsPref() {
  const [on, setOn] = useState(readKeyHints);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => e.key === KEY_HINTS_KEY && setOn(readKeyHints());
    addEventListener("storage", onStorage);
    return () => removeEventListener("storage", onStorage);
  }, []);
  return on;
}

const rowIds = (list: UpNext | undefined) => list?.rows.map((r) => r.id) ?? [];
const rowEl = (id: string) => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
const openNextEl = () => document.querySelector<HTMLElement>("[data-open-next]");
/** Focuses row `id`, or Open next for null, with the focus ring. */
const focusRow = (id: string | null) => (id === null ? openNextEl() : rowEl(id))?.focus({ focusVisible: true });

/**
 * The window keys: `j k ↑ ↓` move, `n` opens next, Esc hides (Enter and Space sit on `Row`). It moves focus to the
 * entry row when ⌥⌘U gives the window focus, and keeps focus on a row when a new list drops the focused row.
 */
function useUpNextKeys(list: UpNext | undefined) {
  const state = useRef({
    list: undefined as UpNext | undefined,
    prevIds: [] as string[],
    row: null as string | null,
    wantFocus: false,
  });

  useEffect(() => {
    const s = state.current;
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const row = el instanceof HTMLElement ? el.dataset.row : undefined;
      const focus = el?.closest("a") ? "link" : row ? "row" : "other";
      const action = upNextKey(e, focus, (s.list?.targetId ?? null) !== null);
      if (!action || action === "open") return;
      e.preventDefault();
      if (action === "down" || action === "up")
        focusRow(stepRow(rowIds(s.list), row ?? null, action === "down" ? 1 : -1));
      else if (action === "next") window.upNextBridge?.openNext();
      else window.upNextBridge?.hide();
    };
    /** The row in focus, or null once focus or a click goes elsewhere. A removed row leaves it set. */
    const track = (e: Event) => {
      s.row = (e.target as Element | null)?.closest<HTMLElement>("[data-row]")?.dataset.row ?? null;
    };
    const onFocus = () => {
      s.wantFocus = !s.list;
      if (s.list) focusRow(entryRow(rowIds(s.list), s.list.targetId));
    };
    addEventListener("keydown", onKey);
    addEventListener("focusin", track);
    addEventListener("pointerdown", track);
    const off = window.upNextBridge?.onFocus(onFocus);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("focusin", track);
      removeEventListener("pointerdown", track);
      off?.();
    };
  }, []);

  useEffect(() => {
    const s = state.current;
    const ids = rowIds(list);
    s.list = list;
    if (s.wantFocus && list) {
      s.wantFocus = false;
      focusRow(entryRow(ids, list.targetId));
    } else if (s.row !== null && !ids.includes(s.row) && document.activeElement === document.body) {
      focusRow(keptRow(s.prevIds, ids, s.row));
    }
    s.prevIds = ids;
  }, [list]);
}

/** The list that main holds. A push that arrives before the first answer wins. */
function useUpNext(): UpNext | undefined {
  const [list, setList] = useState<UpNext>();
  useEffect(() => {
    const bridge = window.upNextBridge;
    if (!bridge) return;
    const off = bridge.onUpNext(setList);
    void bridge.upNext().then((l) => setList((cur) => cur ?? l));
    return off;
  }, []);
  return list;
}

/** The second line of a row: the ask, else what the thread did; a skeleton while the call runs; a dashed tag and the raw question when there is no clear ask. */
function SecondLine({ row }: { row: UpNextRow }) {
  const { catchUp } = row;
  if (!catchUp) return null;
  const lines = catchUpLines(catchUp);
  let line;
  if (!lines) line = <Skeleton className="h-2.5 w-40" />;
  else if (lines.ask)
    line = <span className="truncate">{row.status === "paused-run" ? lines.ask : `Asks: ${lines.ask}`}</span>;
  else
    line = (
      <>
        <span className="mr-1 flex-none rounded-sm border border-dashed px-1 text-[10px] tracking-wide uppercase">
          {lines.why}
        </span>
        <span className="truncate italic">{lines.raw ? `“${lines.raw}”` : (lines.did ?? row.title)}</span>
      </>
    );
  return <span className="flex h-4 min-w-0 items-center pl-[20px] text-[11px] text-muted-foreground">{line}</span>;
}

function Row({ row, target, now }: { row: UpNextRow; target: boolean; now: number }) {
  const bridge = window.upNextBridge;
  const open = () => bridge?.openThread(row.id);
  const { linearUrl, status } = row;
  return (
    <div
      role="button"
      tabIndex={0}
      title={row.title}
      onClick={open}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || upNextKey(e, "row", false) !== "open") return;
        e.preventDefault();
        open();
      }}
      data-row={row.id}
      className={cn(
        "flex w-full flex-col justify-center rounded-md border-l-2 border-transparent px-2 text-left text-[13px] hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring focus-visible:outline-solid",
        target && "border-status-needs-input bg-accent/50",
        row.catchUp && "pb-1",
      )}
    >
      <div className="flex h-7 min-w-0 items-center gap-1.5">
        {status === "run-question" ? (
          <Workflow className="size-3 flex-none text-status-plan" aria-label={row.phrase} />
        ) : status === "paused-run" ? (
          <CirclePause className="size-3 flex-none text-status-failed" aria-label={row.phrase} />
        ) : (
          <StatusIcon t={{ ...row, status }} now={now} />
        )}
        {status === "run-question" || status === "paused-run" ? (
          <span className="max-w-24 flex-none truncate text-[11px] text-muted-foreground">{row.project}</span>
        ) : (
          <span className="flex-none" aria-label={row.project}>
            <ProjectIcon name={row.project} src={row.icon} />
          </span>
        )}
        {row.key &&
          (linearUrl ? (
            <a
              href={linearUrl}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                bridge?.openLinear(linearUrl);
              }}
              className="flex-none font-mono text-[11px] text-muted-foreground hover:underline"
            >
              {row.key}
            </a>
          ) : (
            <span className="flex-none font-mono text-[11px] text-muted-foreground">{row.key}</span>
          ))}
        <span className="min-w-0 flex-1 truncate">
          {(row.key ? stripKey(row.title, row.key) : row.title) || row.id}
        </span>
        <span
          className={cn(
            status === "run-question"
              ? "text-status-plan"
              : status === "paused-run"
                ? "text-status-failed"
                : STATUS[status].shape,
            "font-mono text-[12px] tabular-nums",
          )}
        >
          {row.since ? ago(row.since, now) : ""}
        </span>
      </div>
      <SecondLine row={row} />
      <Hint surface="row" className="top-1 right-1">
        ↵
      </Hint>
    </div>
  );
}

function UpNextWindow() {
  useTheme();
  useKeyHints(useKeyHintsPref());
  const loaded = useUpNext();
  useUpNextKeys(loaded);
  const list = loaded ?? { rows: [], targetId: null };
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return (
    <TooltipProvider disableHoverableContent>
      <div className="flex h-screen flex-col bg-background text-foreground">
        <div className="flex h-9 flex-none items-center gap-2 border-b px-2">
          <span className="text-xs font-semibold">Up next</span>
          {list.rows.length > 0 && (
            <span className="text-xs text-muted-foreground tabular-nums">{list.rows.length}</span>
          )}
          <Button
            variant="outline"
            size="xs"
            disabled={list.targetId === null}
            onClick={() => window.upNextBridge?.openNext()}
            className="ml-auto"
            data-open-next
          >
            <SkipForward /> Open next
            <Hint surface="up-next" className="-top-2 -right-2">
              n
            </Hint>
          </Button>
        </div>
        {list.rows.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center text-muted-foreground">
            <span className="text-sm font-medium">Nothing waits</span>
            <span className="text-xs">Threads that need you show here.</span>
          </div>
        ) : (
          <ul className="flex-1 overflow-y-auto p-1">
            {list.rows.map((row) => (
              <li key={row.id}>
                <Row row={row} target={row.id === list.targetId} now={now} />
              </li>
            ))}
          </ul>
        )}
        <div
          aria-hidden
          data-hint="up-next-bar"
          className="key-hint right-2 bottom-2 left-2 h-8 items-center gap-3 rounded-md border bg-popover/95 px-3 text-[11px] text-muted-foreground shadow-md backdrop-blur"
        >
          <span className="flex items-center gap-1">
            <Kbd>j k</Kbd> Move
          </span>
          <span className="flex items-center gap-1">
            <Kbd>↵</Kbd> Open
          </span>
          <span className="flex items-center gap-1">
            <Kbd>n</Kbd> Open next
          </span>
          <span className="ml-auto flex items-center gap-1">
            <Kbd>esc</Kbd> Hide
          </span>
        </div>
      </div>
    </TooltipProvider>
  );
}

watchErrors();
createRoot(document.getElementById("root")!).render(
  <CrashBoundary>
    <UpNextWindow />
  </CrashBoundary>,
);
