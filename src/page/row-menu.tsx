import {
  ChevronRight,
  CircleCheckBig,
  Copy,
  Ellipsis,
  FolderGit2,
  GitBranch,
  Link2,
  LoaderCircle,
  Pin,
  Send,
  Undo2,
  Workflow,
} from "lucide-react";
import {
  Children,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

import type { CliStatus } from "../shared/send.ts";
import type { ThreadNode } from "../shared/tree.ts";
import { Pins } from "./pin-button.tsx";
import {
  closeFocus,
  mainStop,
  pinLabel,
  pointerOpeners,
  registerGraph,
  registerMenu,
  registerPin,
  tabNext,
} from "./row-menu.ts";
import { postSettle } from "./send.ts";
import { prChoices, type StartPoint } from "./workflow-start.ts";
import { useFit, WorkflowStarter } from "./workflow-start.tsx";

/** Opens the send dialog for a thread. Null where rows cannot send. */
export const SendTo = createContext<{ t3cli: CliStatus | null; open: (id: string) => void } | null>(null);

/** Called after a thread settles or unsettles, for the Undo toast and the reveal. */
export const Settles = createContext<{ settled: (id: string) => void; unsettled: (id: string) => void }>({
  settled: () => {},
  unsettled: () => {},
});

/** Opens the PR graph of a scope: `all`, `project:<id>`, `map:<key>` or `lineage:<id>`. `from` is the thread whose card takes focus. */
export const OpenGraph = createContext<(scope: string, from?: string) => void>(() => {});

/** What a right-click menu holds: its name and its items. */
export type MenuSpec = { label: string; items: ReactNode };

export type PointerMenuApi = {
  /**
   * Opens a menu in place of the browser's menu. On selected text it does nothing. With no `from`, the element of the
   * handler is a chip: the menu opens below it, and the chip or its row takes focus after the close. A handler for a
   * larger surface gives `from`, the element that takes focus: the menu opens at the pointer.
   */
  open: (e: MouseEvent, menu: MenuSpec, from?: HTMLElement | null) => void;
  /** Copies `text` and shows "Copied <said>", or "Could not copy". */
  copy: (text: string, said: string) => void;
};

/** The one menu for right-clicks, and the copy toast. The value never changes. */
export const PointerMenu = createContext<PointerMenuApi>({ open: () => {}, copy: () => {} });

/** Closes the menu that holds the item. */
export const MenuClose = createContext<() => void>(() => {});

/** The size and focus ring of a row button. */
export const ROW_BUTTON =
  "size-5 rounded-[6px] motion-reduce:transition-none pointer-coarse:min-h-11 pointer-coarse:min-w-11 focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring";

/** The end slot of a row: as wide as a row button, so that every `⋯` lines up. */
export const END_SLOT = "flex w-5 flex-none items-center justify-center pointer-coarse:min-w-11";

/** The fold chevron: points right when closed, down when open. */
export const Chevron = ({ open }: { open: boolean }) => (
  <ChevronRight
    className={cn(
      "size-3.5 flex-none text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
      open && "rotate-90",
    )}
  />
);

/** The Open link of a header row: sits above the fold trigger overlay and has a touch hit area. */
export const OPEN_LINK =
  "relative z-10 flex flex-none items-center justify-center rounded-[6px] text-muted-foreground hover:text-foreground pointer-coarse:min-h-11 pointer-coarse:min-w-11 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring";

export const MENU_WIDTH = "min-w-48 max-w-[calc(100vw-32px)]";
const NEEDS_CLI = "Needs the T3 CLI";
const TABBABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]",
]
  .map((q) => `${q}:not([tabindex="-1"]):not([data-radix-focus-guard])`)
  .join(", ");

/** Focuses the tabbable element after `from`, or before it when `back`. False when there is none. */
export function focusNext(from: HTMLElement, back: boolean): boolean {
  const list = [...document.querySelectorAll<HTMLElement>(TABBABLE)].filter((el) => el.checkVisibility());
  const to = tabNext(list, from, back);
  to?.focus();
  return !!to;
}

/**
 * The `⋯` button and its menu. A right-click on the row opens the same items at the pointer. `stop` is the `data-stop` of the row, so that the key `m` opens the menu.
 * Tab closes the menu and moves focus to the next tabbable element.
 */
export function RowMenu({
  stop,
  className,
  pin,
  graph,
  thread,
  children,
}: {
  stop: string;
  className?: string;
  pin?: { id: string; group?: boolean };
  /** The PR graph scope of a group head. */
  graph?: string | null;
  /** The thread items of the row. */
  thread?: ReactNode;
  /** The other group items of the row. */
  children?: ReactNode;
}) {
  const pins = useContext(Pins);
  const openGraph = useContext(OpenGraph);
  const pointerMenu = useContext(PointerMenu);
  const pinId = pin?.id;
  const canPin = !!pinId && !!pins;
  const group = !!graph || Children.toArray(children).length > 0;
  const shown = canPin || !!thread || group;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const openedBy = useRef<"trigger" | "key">("trigger");
  const closedBy = useRef<"tab" | "tab-back" | "outside" | "other">("other");
  const stopEl = useRef<Element | null>(null);
  useEffect(
    () =>
      shown
        ? registerMenu(stop, () => {
            openedBy.current = "key";
            closedBy.current = "other";
            stopEl.current = document.activeElement;
            setOpen(true);
          })
        : undefined,
    [stop, shown],
  );
  useEffect(() => (canPin ? registerPin(stop, () => pins.toggle(pinId)) : undefined), [stop, pinId, pins, canPin]);
  useEffect(() => (graph ? registerGraph(stop, () => openGraph(graph, stop)) : undefined), [stop, graph, openGraph]);
  const headings = !!thread && group;
  const items = (
    <>
      {canPin && <PinItem id={pinId} group={!!pin.group} />}
      {headings ? (
        <>
          {canPin && <DropdownMenuSeparator />}
          <DropdownMenuLabel variant="meta">Thread</DropdownMenuLabel>
          {thread}
          <DropdownMenuSeparator />
          <DropdownMenuLabel variant="meta">Group</DropdownMenuLabel>
        </>
      ) : (
        thread
      )}
      {graph && <MenuItem icon={<GitBranch />} label="PR graph" kbd="g" onPick={() => openGraph(graph, stop)} />}
      {children}
    </>
  );
  useEffect(() => {
    const button = trigger.current;
    if (button)
      pointerOpeners.set(button, (e) => pointerMenu.open(e, { label: "Row actions", items }, mainStop(button)));
  });
  if (!shown) return null;
  return (
    <DropdownMenu
      modal={false}
      open={open}
      onOpenChange={(o) => {
        if (o) {
          openedBy.current = "trigger";
          closedBy.current = "other";
        }
        setOpen(o);
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          ref={trigger}
          variant="quiet"
          size="icon"
          className={cn(className, "data-[state=open]:bg-accent data-[state=open]:text-accent-foreground")}
          aria-label="Row actions"
          data-row-menu=""
        >
          <Ellipsis className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        collisionPadding={16}
        loop
        className={MENU_WIDTH}
        onContextMenu={(e) => e.preventDefault()}
        onInteractOutside={() => (closedBy.current = "outside")}
        onKeyDown={(e) => {
          if (e.key !== "Tab") return;
          e.preventDefault();
          closedBy.current = e.shiftKey ? "tab-back" : "tab";
          setOpen(false);
        }}
        onCloseAutoFocus={(e) => {
          const to = closeFocus(openedBy.current, closedBy.current);
          if (to === "trigger") return;
          e.preventDefault();
          if (to === "stop") {
            if (stopEl.current instanceof HTMLElement) stopEl.current.focus();
            return;
          }
          if (trigger.current) focusNext(trigger.current, to === "prev");
        }}
      >
        <MenuClose value={() => setOpen(false)}>{items}</MenuClose>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One menu item. An `off` item stays focusable, is greyed and does nothing when picked. `note` is the muted line under the label. */
export function MenuItem({
  icon,
  label,
  kbd,
  off,
  note,
  danger,
  onPick,
}: {
  icon: ReactNode;
  label: string;
  kbd?: string;
  off?: boolean;
  note?: string;
  danger?: boolean;
  onPick?: (e: Event) => void;
}) {
  return (
    <DropdownMenuItem
      textValue={label}
      variant={danger ? "destructive" : "default"}
      aria-disabled={off || undefined}
      data-off={off ? "" : undefined}
      className="cursor-pointer data-[off]:cursor-default data-[off]:opacity-50 pointer-coarse:min-h-11"
      onSelect={(e) => {
        if (off) e.preventDefault();
        else onPick?.(e);
      }}
    >
      {icon}
      <span className="flex min-w-0 flex-col">
        {label}
        {note && <span className="text-meta font-normal text-muted-foreground">{note}</span>}
      </span>
      {kbd && <Kbd className="ml-auto pointer-coarse:hidden!">{kbd}</Kbd>}
    </DropdownMenuItem>
  );
}

function PinItem({ id, group }: { id: string; group: boolean }) {
  const ctx = useContext(Pins);
  if (!ctx) return null;
  const pinned = ctx.pins.has(id);
  return (
    <MenuItem
      icon={<Pin fill={pinned ? "currentColor" : "none"} />}
      label={pinLabel(pinned, group)}
      kbd="p"
      onPick={() => ctx.toggle(id)}
    />
  );
}

/** Mount it with `key={String(t.settled)}` so that an error clears when the state changes. */
function SettleItem({ t }: { t: ThreadNode }) {
  const close = useContext(MenuClose);
  const settles = useContext(Settles);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  return (
    <MenuItem
      icon={busy ? <LoaderCircle className="animate-spin" /> : t.settled ? <Undo2 /> : <CircleCheckBig />}
      label={t.settled ? "Unsettle" : "Settle"}
      kbd="e"
      off={busy}
      danger={!!err}
      note={err}
      onPick={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(undefined);
        const r = await postSettle(t.id, !t.settled);
        setBusy(false);
        if (!r.ok) return setErr(r.err.error);
        close();
        if (t.settled) settles.unsettled(t.id);
        else settles.settled(t.id);
      }}
    />
  );
}

function SendItem({ t }: { t: ThreadNode }) {
  const sendTo = useContext(SendTo);
  if (!sendTo) return null;
  const off = sendTo.t3cli?.available === false;
  return (
    <MenuItem
      icon={<Send />}
      label="Send message"
      kbd="s"
      off={off}
      note={off ? NEEDS_CLI : undefined}
      onPick={() => sendTo.open(t.id)}
    />
  );
}

/** An item that opens a submenu. Escape closes only the submenu. */
function SubMenu({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLDivElement>(null);
  return (
    <DropdownMenuSub open={open} onOpenChange={setOpen}>
      <DropdownMenuSubTrigger ref={trigger} textValue={label} className="pointer-coarse:min-h-11">
        {icon}
        {label}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent
        loop
        collisionPadding={16}
        className={MENU_WIDTH}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          setOpen(false);
          trigger.current?.focus();
        }}
      >
        {children}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

export function StartItem({ point, project, forTitle }: { point: StartPoint; project?: string; forTitle?: string }) {
  const { t3cli, open } = useContext(WorkflowStarter);
  const fit = useFit(point);
  if (fit.length === 0) return null;
  if (t3cli?.available === false) return <MenuItem icon={<Workflow />} label="Start workflow" off note={NEEDS_CLI} />;
  return (
    <SubMenu icon={<Workflow />} label="Start workflow">
      <DropdownMenuLabel variant="meta">Start a workflow</DropdownMenuLabel>
      {fit.map((w) => (
        <DropdownMenuItem
          key={w.name}
          className="cursor-pointer pointer-coarse:min-h-11"
          onSelect={() => open({ workflow: w, point, project, forTitle })}
        >
          <Workflow />
          <span className="font-mono text-[12px]">{w.name}</span>
        </DropdownMenuItem>
      ))}
    </SubMenu>
  );
}

function CopyItem({ t }: { t: ThreadNode }) {
  const { copy } = useContext(PointerMenu);
  const { worktreePath, branch } = t.detail;
  return (
    <SubMenu icon={<Copy />} label="Copy">
      <MenuItem icon={<Link2 />} label="Copy thread link" onPick={() => copy(t.href, "thread link")} />
      {worktreePath && (
        <MenuItem icon={<FolderGit2 />} label="Copy worktree path" onPick={() => copy(worktreePath, "worktree path")} />
      )}
      {branch && <MenuItem icon={<GitBranch />} label="Copy branch name" onPick={() => copy(branch, "branch name")} />}
    </SubMenu>
  );
}

/** The Row menu of a thread row. */
export function ThreadMenu({
  t,
  projectPath,
  className,
  pin,
  graph,
}: {
  t: ThreadNode;
  projectPath?: string;
  className?: string;
  pin?: { id: string; group?: boolean };
  graph?: string | null;
}) {
  return (
    <RowMenu
      stop={t.id}
      className={className}
      pin={pin}
      graph={graph}
      thread={
        <>
          <SettleItem key={String(t.settled)} t={t} />
          <SendItem t={t} />
          <StartItem
            point={{ kind: "row", threadId: t.id, prs: prChoices(t.prs) }}
            project={projectPath}
            forTitle={t.title || t.id}
          />
          <CopyItem t={t} />
        </>
      }
    />
  );
}
