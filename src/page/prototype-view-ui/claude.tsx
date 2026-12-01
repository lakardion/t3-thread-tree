/**
 * PROTOTYPE, throwaway. Variants of the View UI.
 * A: view dropdown in the header, filter chips in a row above the list, conditions built in a facet → value popover.
 * B: view tabs in the header, one Filter panel that builds conditions as sentence rows; chips stay in the header.
 */
import { Check, ChevronDown, Filter, ListFilter, MoreHorizontal, Plus, Rows3, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import type { Variant, VariantProps } from "./index.tsx";

/* ---------- Stub model ---------- */

type Facet = { id: string; label: string; values: string[]; groupable: boolean };

const FACETS: Facet[] = [
  {
    id: "status",
    label: "Status",
    values: ["Needs input", "Plan ready", "Your turn", "Failed", "Working", "Idle and snoozed", "Done", "Snoozed"],
    groupable: true,
  },
  { id: "stack", label: "Stack", values: ["PR stack", "Virtual stack", "Joined stack", "None"], groupable: true },
  { id: "bottom", label: "Bottom of stack", values: ["Yes", "No"], groupable: false },
  { id: "pr", label: "PR state", values: ["Draft", "Open", "Merged", "Closed", "No PR"], groupable: true },
  { id: "checks", label: "Checks", values: ["Failing", "Pending", "Passing", "None"], groupable: true },
  {
    id: "review",
    label: "Review",
    values: ["Changes requested", "Review required", "Approved", "None"],
    groupable: true,
  },
  { id: "conflicts", label: "Conflicts", values: ["Conflicting", "Clean"], groupable: true },
  { id: "t3", label: "T3 project", values: ["t3-thread-tree", "frontend", "wiki"], groupable: false },
  { id: "linear", label: "Linear project", values: ["Filter views", "Triage v2", "No project"], groupable: false },
  { id: "key", label: "Issue key", values: ["TT-101", "TT-117", "TT-142", "No key"], groupable: false },
  { id: "thread", label: "Review thread", values: ["Yes", "No"], groupable: true },
  { id: "label", label: "Watched label", values: ["needs-design", "hotfix", "None"], groupable: true },
];
const facet = (id: string) => FACETS.find((f) => f.id === id)!;

type Cond = { facet: string; not: boolean; values: string[] };
type View = { id: string; name: string; conds: Cond[]; builtin?: boolean };

const BUILTIN: View[] = [
  { id: "all", name: "All", builtin: true, conds: [{ facet: "status", not: true, values: ["Snoozed"] }] },
  {
    id: "needs",
    name: "Needs you",
    builtin: true,
    conds: [{ facet: "status", not: false, values: ["Needs input", "Plan ready", "Your turn"] }],
  },
];
const STUB_SAVED: View[] = [
  { id: "v1", name: "My stacks", conds: [{ facet: "stack", not: false, values: ["PR stack", "Joined stack"] }] },
  {
    id: "v2",
    name: "Failing CI",
    conds: [
      { facet: "checks", not: false, values: ["Failing"] },
      { facet: "pr", not: true, values: ["Merged", "Closed"] },
    ],
  },
];
const NEEDS_COUNT = 3;

const GROUP_BY: [string, string][] = [
  ["none", "None"],
  ["t3", "T3 project"],
  ["linear", "Linear project"],
  ...FACETS.filter((f) => f.groupable).map((f): [string, string] => [f.id, f.label]),
];
const groupLabel = (id: string) => GROUP_BY.find(([g]) => g === id)?.[1] ?? "None";
const subOptions = (group: string) => FACETS.filter((f) => f.groupable && f.id !== group);

/** Returns an error for a view name, or null when it is valid. */
function nameError(raw: string, views: View[], selfId?: string) {
  const name = raw.trim();
  if (!name) return "Enter a name.";
  if (name.length > 40) return "Use 40 characters or fewer.";
  if (views.some((v) => v.id !== selfId && v.name.toLowerCase() === name.toLowerCase())) return "A view has this name.";
  return null;
}

const same = (a: Cond[], b: Cond[]) => JSON.stringify(a) === JSON.stringify(b);

function useViews() {
  const [saved, setSaved] = useState<View[]>(STUB_SAVED);
  const [activeId, setActiveId] = useState("all");
  const views = [...BUILTIN, ...saved];
  const active = views.find((v) => v.id === activeId) ?? BUILTIN[0];
  const [draft, setDraft] = useState<Cond[]>(active.conds);
  const [group, setGroupRaw] = useState("none");
  const [sub, setSub] = useState("none");
  const [empty, setEmpty] = useState(false);
  const [toast, setToast] = useState<{ view: View; index: number } | null>(null);
  const modified = !same(draft, active.conds);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const pick = (id: string) => {
    setActiveId(id);
    setDraft((views.find((v) => v.id === id) ?? BUILTIN[0]).conds);
  };
  return {
    views,
    saved,
    active,
    draft,
    modified,
    group,
    sub,
    empty,
    toast,
    pick,
    setEmpty,
    setGroup: (g: string) => {
      setGroupRaw(g);
      if (g === "none" || g === sub || g === "t3" || g === "linear") setSub("none");
    },
    setSub,
    setCond: (i: number, c: Cond | null) =>
      setDraft((d) => (c ? d.map((x, j) => (j === i ? c : x)) : d.filter((_, j) => j !== i))),
    addCond: (c: Cond) => setDraft((d) => [...d, c]),
    discard: () => setDraft(active.conds),
    save: () => setSaved((s) => s.map((v) => (v.id === active.id ? { ...v, conds: draft } : v))),
    saveAs: (name: string) => {
      const id = `v${Date.now()}`;
      setSaved((s) => [...s, { id, name: name.trim(), conds: draft }]);
      setActiveId(id);
    },
    rename: (id: string, name: string) =>
      setSaved((s) => s.map((v) => (v.id === id ? { ...v, name: name.trim() } : v))),
    remove: (id: string) => {
      const index = saved.findIndex((v) => v.id === id);
      setToast({ view: saved[index], index });
      setSaved((s) => s.filter((v) => v.id !== id));
      if (id === activeId) pick("all");
    },
    undo: () => {
      if (!toast) return;
      setSaved((s) => [...s.slice(0, toast.index), toast.view, ...s.slice(toast.index)]);
      setToast(null);
    },
    showAll: () => {
      setEmpty(false);
      pick("all");
    },
  };
}
type Model = ReturnType<typeof useViews>;

/* ---------- Shared pieces ---------- */

const condText = (c: Cond) => {
  const vals = c.values.length > 2 ? `${c.values[0]} +${c.values.length - 1}` : c.values.join(", ");
  return { label: facet(c.facet).label, op: c.not ? "is not" : "is", vals };
};

function NeedsBadge() {
  return (
    <span className="rounded-[4px] bg-status-needs-input px-1 text-[11px] leading-4 text-white tabular-nums">
      {NEEDS_COUNT}
    </span>
  );
}

function ModifiedDot({ on }: { on: boolean }) {
  return on ? <span aria-label="Modified" className="size-1.5 flex-none rounded-full bg-primary" /> : null;
}

/** Asks for a view name: required, trimmed, unique (case-insensitive), at most 40 characters. */
function NameDialog(p: {
  open: boolean;
  title: string;
  initial: string;
  views: View[];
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
    p.onDone(name);
    p.onClose();
  };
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
            <span className={cn(name.trim().length > 40 && "text-destructive")}>{name.trim().length}/40</span>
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

/** Rename and Save-as dialogs, driven by one state. */
function useNameDialog(m: Model) {
  const [state, setState] = useState<{ kind: "new" } | { kind: "rename"; view: View } | null>(null);
  const node = (
    <NameDialog
      key={state ? (state.kind === "rename" ? state.view.id : "new") : "closed"}
      open={!!state}
      title={state?.kind === "rename" ? "Rename view" : "Save as new view"}
      initial={state?.kind === "rename" ? state.view.name : ""}
      views={m.views}
      selfId={state?.kind === "rename" ? state.view.id : undefined}
      onClose={() => setState(null)}
      onDone={(n) => (state?.kind === "rename" ? m.rename(state.view.id, n) : m.saveAs(n))}
    />
  );
  return { node, saveAs: () => setState({ kind: "new" }), rename: (view: View) => setState({ kind: "rename", view }) };
}

function UndoToast({ m }: { m: Model }) {
  if (!m.toast) return null;
  return createPortal(
    <div
      role="status"
      className="fixed bottom-14 left-1/2 z-[999] flex -translate-x-1/2 items-center gap-3 rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-lg"
    >
      Deleted “{m.toast.view.name}”
      <Button size="xs" variant="outline" onClick={m.undo}>
        Undo
      </Button>
    </div>,
    document.body,
  );
}

function EmptyState({ m }: { m: Model }) {
  return (
    <div className="mb-3 flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
      <span className="text-foreground">No threads match {m.active.name}</span>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" variant="outline" onClick={m.showAll}>
          Show all threads
        </Button>
        {m.modified && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              m.discard();
              m.setEmpty(false);
            }}
          >
            Clear filter
          </Button>
        )}
      </div>
    </div>
  );
}

/** Group by and Subgroup by as two radio groups; Subgroup is a submenu, off while Group by is None. */
function GroupItems({ m }: { m: Model }) {
  return (
    <>
      <DropdownMenuLabel>Group by</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={m.group} onValueChange={m.setGroup}>
        {GROUP_BY.map(([g, name]) => (
          <DropdownMenuRadioItem key={g} value={g}>
            {name}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger disabled={m.group === "none"}>
          Subgroup by: {m.sub === "none" ? "None" : facet(m.sub).label}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup value={m.sub} onValueChange={m.setSub}>
            <DropdownMenuRadioItem value="none">None</DropdownMenuRadioItem>
            {subOptions(m.group).map((f) => (
              <DropdownMenuRadioItem key={f.id} value={f.id}>
                {f.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </>
  );
}

/** is / is not, then a checklist of values. */
function ValueList({ c, set }: { c: Cond; set: (c: Cond) => void }) {
  const f = facet(c.facet);
  return (
    <Command>
      <div className="flex gap-1 border-b p-1.5">
        {[false, true].map((not) => (
          <Button
            key={String(not)}
            size="xs"
            variant={c.not === not ? "secondary" : "ghost"}
            onClick={() => set({ ...c, not })}
          >
            {not ? "is not" : "is"}
          </Button>
        ))}
      </div>
      {f.values.length > 5 && <CommandInput placeholder={`Find ${f.label.toLowerCase()}…`} />}
      <CommandList>
        <CommandEmpty>No value.</CommandEmpty>
        <CommandGroup>
          {f.values.map((v) => {
            const on = c.values.includes(v);
            return (
              <CommandItem
                key={v}
                value={v}
                onSelect={() => set({ ...c, values: on ? c.values.filter((x) => x !== v) : [...c.values, v] })}
              >
                <Check className={cn("size-4", !on && "opacity-0")} />
                {v}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

/* ---------- Variant A: view dropdown + chip row ---------- */

function ViewDropdown({ m, dialog }: { m: Model; dialog: ReturnType<typeof useNameDialog> }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="max-w-56 gap-1.5 pointer-coarse:min-h-11">
          <span className="truncate">{m.active.name}</span>
          {m.active.id === "needs" && <NeedsBadge />}
          <ModifiedDot on={m.modified} />
          <ChevronDown className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <DropdownMenuRadioGroup value={m.active.id} onValueChange={m.pick}>
          {m.views.map((v, i) => (
            <div key={v.id}>
              {i === BUILTIN.length && <DropdownMenuSeparator />}
              <div className="group/row relative">
                <DropdownMenuRadioItem value={v.id} className="pr-9">
                  <span className="truncate">{v.name}</span>
                  {v.id === "needs" && <NeedsBadge />}
                  {v.id === m.active.id && <ModifiedDot on={m.modified} />}
                </DropdownMenuRadioItem>
                {!v.builtin && (
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`More for ${v.name}`}
                        className="absolute top-1/2 right-1 -translate-y-1/2"
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="right" align="start">
                      <DropdownMenuItem onSelect={() => dialog.rename(v)}>Rename…</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => m.remove(v.id)}>
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={m.empty} onCheckedChange={(o) => m.setEmpty(o)}>
          Stub: empty result
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ChipA({ c, set }: { c: Cond; set: (c: Cond | null) => void }) {
  const t = condText(c);
  return (
    <div className="flex h-7 items-center rounded-md border bg-card text-xs">
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className="flex h-full items-center gap-1 rounded-l-md px-2 hover:bg-accent">
            <span className="text-muted-foreground">{t.label}</span>
            <span className={cn(c.not && "text-destructive")}>{t.op}</span>
            <span className="max-w-40 truncate font-medium">{t.vals || "…"}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-60 p-0">
          <ValueList c={c} set={set} />
        </PopoverContent>
      </Popover>
      <button
        type="button"
        aria-label={`Remove ${t.label} filter`}
        onClick={() => set(null)}
        className="flex h-full items-center rounded-r-md border-l px-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <X className="size-3" />
      </button>
    </div>
  );
}

/** Two steps in one popover: pick a facet, then tick values. The condition exists from the first value. */
function AddFilterA({ m }: { m: Model }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Cond | null>(null);
  const used = new Set(m.draft.map((c) => c.facet));
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          if (pending?.values.length) m.addCond(pending);
          setPending(null);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button size="xs" variant="ghost" className="h-7 text-muted-foreground">
          <Plus />
          Filter
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-0">
        {pending ? (
          <>
            <div className="border-b px-2 py-1.5 text-xs font-medium">{facet(pending.facet).label}</div>
            <ValueList c={pending} set={setPending} />
          </>
        ) : (
          <Command>
            <CommandInput placeholder="Filter by…" />
            <CommandList>
              <CommandEmpty>No facet.</CommandEmpty>
              <CommandGroup>
                {FACETS.filter((f) => !used.has(f.id)).map((f) => (
                  <CommandItem
                    key={f.id}
                    value={f.label}
                    onSelect={() => setPending({ facet: f.id, not: false, values: [] })}
                  >
                    {f.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}

function GroupMenuA({ m }: { m: Model }) {
  const label =
    m.group === "none"
      ? null
      : m.sub === "none"
        ? groupLabel(m.group)
        : `${groupLabel(m.group)} › ${facet(m.sub).label}`;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="Group by" className="gap-1.5 px-2 text-muted-foreground">
          <Rows3 />
          {label && <span className="max-w-40 truncate text-xs max-narrow:hidden">{label}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        <GroupItems m={m} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function VariantA({ listTop }: VariantProps) {
  const m = useViews();
  const dialog = useNameDialog(m);
  return (
    <>
      <div className="flex items-center gap-1">
        <ViewDropdown m={m} dialog={dialog} />
        <GroupMenuA m={m} />
      </div>
      {listTop &&
        createPortal(
          <>
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              {m.draft.map((c, i) => (
                <ChipA key={c.facet} c={c} set={(x) => m.setCond(i, x)} />
              ))}
              <AddFilterA m={m} />
              {m.modified && (
                <div className="ml-auto flex items-center gap-1">
                  <Button size="xs" variant="ghost" onClick={m.discard}>
                    Discard
                  </Button>
                  <Button size="xs" variant="outline" onClick={dialog.saveAs}>
                    Save as new
                  </Button>
                  {!m.active.builtin && (
                    <Button size="xs" onClick={m.save}>
                      Save
                    </Button>
                  )}
                </div>
              )}
            </div>
            {m.empty && <EmptyState m={m} />}
          </>,
          listTop,
        )}
      {dialog.node}
      <UndoToast m={m} />
    </>
  );
}

/* ---------- Variant B: view tabs + filter panel ---------- */

function Tabs({ m, dialog }: { m: Model; dialog: ReturnType<typeof useNameDialog> }) {
  const tab = (v: View) => (
    <button
      key={v.id}
      type="button"
      onClick={() => m.pick(v.id)}
      onDoubleClick={() => !v.builtin && dialog.rename(v)}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-sm whitespace-nowrap pointer-coarse:min-h-11",
        v.id === m.active.id
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {v.name}
      {v.id === "needs" && <NeedsBadge />}
      {v.id === m.active.id && <ModifiedDot on={m.modified} />}
    </button>
  );
  /** Built-ins always show; saved views show as tabs only from 840 px, and live in the overflow menu below that. */
  return (
    <div className="flex items-center gap-0.5 rounded-md bg-muted p-0.5">
      {BUILTIN.map(tab)}
      <div className="flex items-center gap-0.5 max-compact:hidden">{m.saved.map(tab)}</div>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button size="icon-xs" variant="ghost" aria-label="Views" className="h-7">
            {m.saved.some((v) => v.id === m.active.id) ? (
              <span className="hidden max-w-28 truncate px-1 text-sm max-compact:inline">{m.active.name}</span>
            ) : null}
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-52">
          <DropdownMenuLabel>Saved views</DropdownMenuLabel>
          {m.saved.map((v) => (
            <DropdownMenuSub key={v.id}>
              <DropdownMenuSubTrigger onClick={() => m.pick(v.id)}>
                {v.id === m.active.id ? <Check /> : <span className="size-4" />}
                {v.name}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem onSelect={() => m.pick(v.id)}>Open</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => dialog.rename(v)}>Rename…</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => m.remove(v.id)}>
                  Delete
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ))}
          {m.saved.length === 0 && <DropdownMenuItem disabled>No saved views</DropdownMenuItem>}
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem checked={m.empty} onCheckedChange={(o) => m.setEmpty(o)}>
            Stub: empty result
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function Pick(p: { value: string; children: ReactNode; className?: string; icon?: ReactNode; label?: string }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          size="xs"
          variant="outline"
          aria-label={p.label}
          className={cn("justify-between font-normal", p.className)}
        >
          {p.icon}
          {p.value && <span className="truncate">{p.value}</span>}
          <ChevronDown className="opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">{p.children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One condition as a sentence: [facet] [is | is not] [values]  ×. */
function Row({ c, used, set }: { c: Cond; used: Set<string>; set: (c: Cond | null) => void }) {
  const f = facet(c.facet);
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Pick value={f.label} className="w-32">
        <DropdownMenuRadioGroup value={c.facet} onValueChange={(id) => set({ facet: id, not: false, values: [] })}>
          {FACETS.map((x) => (
            <DropdownMenuRadioItem key={x.id} value={x.id} disabled={x.id !== c.facet && used.has(x.id)}>
              {x.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </Pick>
      <Pick value={c.not ? "is not" : "is"} className="w-18">
        <DropdownMenuRadioGroup value={String(c.not)} onValueChange={(v) => set({ ...c, not: v === "true" })}>
          <DropdownMenuRadioItem value="false">is</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="true">is not</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </Pick>
      <Pick value={c.values.length ? condText(c).vals : "any of…"} className="min-w-0 flex-1">
        {f.values.map((v) => (
          <DropdownMenuCheckboxItem
            key={v}
            checked={c.values.includes(v)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(on) => set({ ...c, values: on ? [...c.values, v] : c.values.filter((x) => x !== v) })}
          >
            {v}
          </DropdownMenuCheckboxItem>
        ))}
      </Pick>
      <Button size="icon-xs" variant="ghost" aria-label={`Remove ${f.label} condition`} onClick={() => set(null)}>
        <X />
      </Button>
    </div>
  );
}

function FilterPanel({
  m,
  dialog,
  open,
  setOpen,
}: {
  m: Model;
  dialog: ReturnType<typeof useNameDialog>;
  open: boolean;
  setOpen: (o: boolean) => void;
}) {
  const used = new Set(m.draft.map((c) => c.facet));
  const next = FACETS.find((f) => !used.has(f.id));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          aria-label="Filter"
          variant={m.modified ? "secondary" : "ghost"}
          className="gap-1.5 px-2 text-muted-foreground pointer-coarse:min-h-11"
        >
          <ListFilter />
          <span className="max-compact:hidden">Filter</span>
          <span className="rounded-[4px] bg-muted px-1 text-[11px] tabular-nums">{m.draft.length}</span>
          <ModifiedDot on={m.modified} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(30rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-3 py-2 text-xs">
          <span className="font-medium">
            {m.active.name}
            {m.modified && <span className="ml-1.5 text-muted-foreground">· modified</span>}
          </span>
          <span className="text-muted-foreground">Match all conditions</span>
        </div>
        <div className="grid gap-1.5 p-3">
          {m.draft.map((c, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="w-9 flex-none text-right text-xs text-muted-foreground">
                {i === 0 ? "Where" : "and"}
              </span>
              <div className="min-w-0 flex-1">
                <Row c={c} used={used} set={(x) => m.setCond(i, x)} />
              </div>
            </div>
          ))}
          {m.draft.length === 0 && <p className="text-xs text-muted-foreground">No conditions: every thread shows.</p>}
          {next && (
            <Button
              size="xs"
              variant="ghost"
              className="justify-self-start text-muted-foreground"
              onClick={() => m.addCond({ facet: next.id, not: false, values: [] })}
            >
              <Plus />
              Add condition
            </Button>
          )}
        </div>
        <div className="flex items-center gap-1 border-t px-3 py-2">
          <Button size="xs" variant="ghost" disabled={!m.modified} onClick={m.discard}>
            Discard
          </Button>
          <span className="flex-1" />
          <Button size="xs" variant="outline" disabled={!m.modified} onClick={dialog.saveAs}>
            Save as new…
          </Button>
          {!m.active.builtin && (
            <Button size="xs" disabled={!m.modified} onClick={m.save}>
              Save
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function GroupPicksB({ m }: { m: Model }) {
  return (
    <div className="flex items-center gap-1 text-xs">
      <Pick
        value={m.group === "none" ? "" : groupLabel(m.group)}
        icon={<Rows3 />}
        label="Group by"
        className="max-w-32"
      >
        <DropdownMenuLabel>Group by</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={m.group} onValueChange={m.setGroup}>
          {GROUP_BY.map(([g, name]) => (
            <DropdownMenuRadioItem key={g} value={g}>
              {name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </Pick>
      {m.group !== "none" && (
        <Pick value={m.sub === "none" ? "No subgroup" : facet(m.sub).label} className="max-w-32">
          <DropdownMenuLabel>Subgroup by</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={m.sub} onValueChange={m.setSub}>
            <DropdownMenuRadioItem value="none">None</DropdownMenuRadioItem>
            {subOptions(m.group).map((f) => (
              <DropdownMenuRadioItem key={f.id} value={f.id}>
                {f.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </Pick>
      )}
    </div>
  );
}

function VariantB({ listTop }: VariantProps) {
  const m = useViews();
  const dialog = useNameDialog(m);
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <Tabs m={m} dialog={dialog} />
        <FilterPanel m={m} dialog={dialog} open={open} setOpen={setOpen} />
        <GroupPicksB m={m} />
      </div>
      {listTop &&
        createPortal(
          <>
            {/** Chips as one read-only sentence; a click opens the panel, × removes. Building happens only in the panel. */}
            {m.draft.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <span>{m.active.name} where</span>
                {m.draft.map((c, i) => {
                  const t = condText(c);
                  return (
                    <span key={i} className="flex items-center gap-1">
                      {i > 0 && <span>and</span>}
                      <span className="flex h-6 items-center rounded-full border text-[11px]">
                        <button type="button" className="flex items-center gap-1 pl-2" onClick={() => setOpen(true)}>
                          <Filter className="size-3 opacity-50" />
                          {t.label}
                          <span className={cn(c.not && "text-destructive")}>{c.not ? "≠" : "="}</span>
                          <span className="max-w-28 truncate font-medium text-foreground">{t.vals || "…"}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${t.label} filter`}
                          className="px-1.5 hover:text-foreground"
                          onClick={() => m.setCond(i, null)}
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
            {m.empty && <EmptyState m={m} />}
          </>,
          listTop,
        )}
      {dialog.node}
      <UndoToast m={m} />
    </>
  );
}

export const variants: Variant[] = [
  { key: "A", name: "View dropdown + chip row", model: "Claude Opus 5.5", Component: VariantA },
  { key: "B", name: "View tabs + filter panel", model: "Claude Opus 5.5", Component: VariantB },
];
