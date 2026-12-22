import { ChevronDown, Pencil, Trash2 } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { BUILT_IN_VIEWS, type View } from "../shared/views.ts";
import { Hint } from "./key-hints.tsx";
import { nameError } from "./saved-views.ts";

export const FILTER_ITEM =
  "pointer-coarse:min-h-11 pointer-coarse:min-w-11 focus-visible:ring-0 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** A view pill: the active one is filled, the others show text only. */
const PILL = cn(
  FILTER_ITEM,
  "h-7 rounded-full border border-transparent px-2.5 text-muted-foreground hover:bg-transparent hover:text-foreground aria-checked:border-border aria-checked:text-foreground aria-checked:hover:bg-accent",
);

const COUNT = "rounded-[4px] bg-status-needs-input px-1 text-[11px] text-white tabular-nums";

type Needs = { count: number; tip: string };

type PillProps = {
  views: readonly View[];
  active: string;
  modified: boolean;
  needs: Needs;
  pick: (id: string) => void;
  rename: (view: View) => void;
  remove: (id: string) => void;
};

/**
 * The view pills with the Filter menu and the buttons after them. A view picker takes the place of the pills when they
 * do not fit. `listOpen` opens the view list: the picker's menu, else the same menu under the active pill.
 */
export function ViewBar({
  children,
  listOpen,
  setListOpen,
  ...p
}: PillProps & { children: ReactNode; listOpen: boolean; setListOpen: (open: boolean) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const pillsRef = useRef<HTMLDivElement>(null);
  /** Where the list sits while it opens from the pills: over the active pill. */
  const [anchor, setAnchor] = useState<{ left: number; width: number } | null>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);
  const measure = useCallback(() => {
    const box = boxRef.current;
    const slot = slotRef.current;
    const sizer = sizerRef.current;
    if (!box?.lastElementChild || !slot || !sizer) return;
    /** The box fills the row, so its content ends at its last child, not at `scrollWidth`. */
    const content = box.lastElementChild.getBoundingClientRect().right - box.getBoundingClientRect().left;
    setFits(content - slot.offsetWidth + sizer.offsetWidth <= box.clientWidth);
  }, []);
  /** The other header items change their width without a resize, so every render measures. */
  useLayoutEffect(measure);
  useEffect(() => {
    const ro = new ResizeObserver(measure);
    ro.observe(boxRef.current!);
    ro.observe(sizerRef.current!);
    return () => ro.disconnect();
  }, [measure]);
  useLayoutEffect(() => {
    const pill = listOpen ? pillsRef.current?.querySelector<HTMLElement>('[aria-checked="true"]') : null;
    setAnchor(pill ? { left: pill.offsetLeft, width: pill.offsetWidth } : null);
  }, [listOpen]);
  const pills = <Pills {...p} />;
  /** Read in the render that opens the list, so it follows the CSS: the picker shows when the pills do not. */
  const picker = !fits || matchMedia("(width < 62rem)").matches;
  return (
    <div ref={boxRef} className="flex min-w-0 flex-1 items-center gap-x-4 max-compact:gap-x-2">
      <div ref={slotRef} className="flex min-w-0">
        <div ref={pillsRef} className={cn("relative flex min-w-0 max-wide:hidden", !fits && "hidden")}>
          {pills}
          <DropdownMenu modal={false} open={listOpen && !picker && !!anchor} onOpenChange={setListOpen}>
            <DropdownMenuTrigger asChild>
              <span
                aria-hidden
                className="pointer-events-none absolute top-0 h-full"
                style={{ left: anchor?.left, width: anchor?.width }}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="min-w-52"
              onCloseAutoFocus={(e) => {
                e.preventDefault();
                pillsRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
              }}
            >
              <ViewListItems {...p} />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className={cn("min-w-0", fits ? "hidden max-wide:flex" : "flex")}>
          <Picker {...p} open={listOpen && picker} setOpen={setListOpen} />
        </div>
        {/** Gives the natural width of the pills. It takes no room and no scroll width. */}
        <div className="relative h-0 w-0 overflow-hidden">
          <div ref={sizerRef} aria-hidden inert className="invisible absolute top-0 left-0 w-max">
            {pills}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

const ViewHint = ({ on }: { on: boolean }) =>
  on && (
    <Hint surface="header" className="-top-2 -right-2">
      v
    </Hint>
  );

const Dot = ({ on }: { on: boolean }) =>
  on && <span aria-hidden title="Modified" className="size-1.5 flex-none rounded-full bg-primary" />;

function Pills({ views, active, modified, needs, pick, rename, remove }: PillProps) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ToggleGroup
      type="single"
      size="sm"
      spacing={1}
      aria-label="Views"
      value={active}
      onValueChange={(v) => v && pick(v)}
    >
      {views.map((v) => {
        const dot = <Dot on={modified && v.id === active} />;
        if (v.id === "all")
          return (
            <ToggleGroupItem key={v.id} value={v.id} className={cn(PILL, "gap-1.5")}>
              {v.name}
              {dot}
              <ViewHint on={v.id === active} />
            </ToggleGroupItem>
          );
        if (v.id === "needs")
          return (
            <ToggleGroupItem
              key={v.id}
              value={v.id}
              aria-label={[
                needs.tip ? `${v.name}, ${needs.tip}` : v.name,
                ...(modified && v.id === active ? ["modified"] : []),
              ].join(", ")}
              className={cn(PILL, "gap-1.5")}
            >
              {/** One baseline for the label and the numbers: centered, the smaller numbers look raised. */}
              <span className="flex items-baseline gap-1.5">
                {v.name}
                {needs.tip && (
                  /** The tooltip sits inside the item so that the item keeps `data-state`. */
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="flex items-baseline gap-1">
                        {needs.count > 0 && <span className={COUNT}>{needs.count}</span>}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>{needs.tip}</TooltipContent>
                  </Tooltip>
                )}
              </span>
              {dot}
              <ViewHint on={v.id === active} />
            </ToggleGroupItem>
          );
        /** Every saved pill has the menu wrapper, so the tree stays the same when it becomes active. The menu opens only on the active pill. */
        return (
          <DropdownMenu
            key={v.id}
            modal={false}
            open={open === v.id}
            onOpenChange={(o) => {
              if (!o) setOpen(null);
              else if (v.id === active) setOpen(v.id);
              else pick(v.id);
            }}
          >
            <DropdownMenuTrigger asChild>
              <ToggleGroupItem
                value={v.id}
                title={v.name}
                className={cn(PILL, "max-w-40 min-w-0 gap-1.5")}
                /** The menu trigger blocks the focus of a pointer press. */
                onPointerDown={(e) => e.currentTarget.focus()}
              >
                <span className="truncate">{v.name}</span>
                {dot}
                <ViewHint on={v.id === active} />
              </ToggleGroupItem>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => rename(v)}>
                <Pencil />
                Rename…
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => remove(v.id)}>
                <Trash2 />
                Delete view
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}
    </ToggleGroup>
  );
}

/** The view list: one radio item for each view, and for a saved active view Rename and Delete. */
function ViewListItems({ views, active, needs, pick, rename, remove }: PillProps) {
  const current = views.find((v) => v.id === active) ?? views[0];
  const saved = !BUILT_IN_VIEWS.some((v) => v.id === current.id);
  return (
    <>
      <DropdownMenuRadioGroup value={active} onValueChange={pick}>
        {views.map((v, i) => (
          <div key={v.id}>
            {i === BUILT_IN_VIEWS.length && <DropdownMenuSeparator />}
            <DropdownMenuRadioItem value={v.id}>
              <span className="truncate">{v.name}</span>
              {v.id === "needs" && needs.count > 0 && <span className={COUNT}>{needs.count}</span>}
            </DropdownMenuRadioItem>
          </div>
        ))}
      </DropdownMenuRadioGroup>
      {saved && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => rename(current)}>
            <Pencil />
            Rename “{current.name}”…
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => remove(current.id)}>
            <Trash2 />
            Delete view
          </DropdownMenuItem>
        </>
      )}
    </>
  );
}

function Picker({ open, setOpen, ...p }: PillProps & { open: boolean; setOpen: (open: boolean) => void }) {
  const current = p.views.find((v) => v.id === p.active) ?? p.views[0];
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          size="xs"
          variant="ghost"
          aria-label="Views"
          aria-keyshortcuts="V"
          className="h-7 max-w-32 min-w-0 gap-1.5 rounded-full border bg-accent text-sm text-foreground"
        >
          <span className="truncate">{current.name}</span>
          <Dot on={p.modified} />
          <ChevronDown />
          <ViewHint on />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <ViewListItems {...p} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Asks for a view name: required, trimmed, unique, at most 40 characters. `onDone` gets the trimmed name. */
export function NameDialog(p: {
  open: boolean;
  title: string;
  initial: string;
  views: readonly View[];
  selfId?: string;
  onClose: () => void;
  onDone: (name: string) => void;
}) {
  const [name, setName] = useState(p.initial);
  const [touched, setTouched] = useState(false);
  const err = nameError(name, p.views, p.selfId);
  const submit = () => {
    setTouched(true);
    if (err) return;
    p.onDone(name.trim());
    p.onClose();
  };
  const length = Array.from(name.trim()).length;
  return (
    <Dialog open={p.open} onOpenChange={(o) => !o && p.onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{p.title}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="grid gap-1.5"
        >
          <Input
            value={name}
            maxLength={60}
            aria-invalid={touched && !!err}
            onChange={(e) => setName(e.target.value)}
            placeholder="View name"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span className={cn(touched && err && "text-destructive")}>{touched && err ? err : " "}</span>
            <span className={cn(length > 40 && "text-destructive")}>{length}/40</span>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={p.onClose}>
            Cancel
          </Button>
          <Button size="sm" onClick={submit}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A message for 10 s, with an Undo button when `undo` is given. Give each toast its own `key`. */
export function ViewToast({ text, undo, onClose }: { text: string; undo?: () => void; onClose: () => void }) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const timer = setTimeout(() => closeRef.current(), 10_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm shadow-md in-[body:has([data-triage-drawer])]:top-4 in-[body:has([data-triage-drawer])]:bottom-auto"
    >
      <span>{text}</span>
      {undo && (
        <Button variant="ghost" size="xs" onClick={undo}>
          Undo
        </Button>
      )}
    </div>
  );
}
