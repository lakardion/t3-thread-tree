import {
  ArrowDownToLine,
  Ban,
  Box,
  Check,
  CircleCheck,
  CircleDashed,
  Eye,
  GitMerge,
  GitPullRequest,
  Hash,
  Hexagon,
  Layers,
  ListFilter,
  MessagesSquare,
  SlidersHorizontal,
  Tag,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import type { Group, LinearKeyState } from "../shared/tree.ts";
import { FACET_IDS, FACETS, type Condition, type FacetId, type View } from "../shared/views.ts";
import type { ActiveView } from "./active-view.ts";
import { facetOptions, tweakFacets, tweakText, valueCounts, type Option } from "./filter.ts";
import { Hint } from "./key-hints.tsx";
import type { Rule } from "./prefs.ts";
import { useQuietTip } from "./quiet-tip.ts";

const FACET_ICON: Record<FacetId, LucideIcon> = {
  status: CircleDashed,
  stack: Layers,
  bottom: ArrowDownToLine,
  pr: GitPullRequest,
  checks: CircleCheck,
  review: Eye,
  conflicts: GitMerge,
  t3: Box,
  linear: Hexagon,
  key: Hash,
  thread: MessagesSquare,
  label: Tag,
};

/** What the menu and the chips read, and the two changes they make. */
export type FilterModel = {
  active: ActiveView;
  view: View;
  /** The view's conditions with the tweaks applied. */
  conditions: Condition[];
  /** The whole tree: options and counts do not shrink with the view. */
  projects: Group[];
  labels: string[];
  rules: Rule[];
  linearKey: LinearKeyState | undefined;
  /** Sets the condition of a facet. `keys` are the option keys in menu order. */
  edit: (facet: FacetId, c: Condition | null, keys: string[]) => void;
  /** Called each time the menu opens. The page latches the first call to ask for the Linear data. */
  opened: () => void;
};

const keys = (options: Option[]) => options.map((o) => o.key);

const countText = (n: number) => `${n} ${n === 1 ? "thread" : "threads"}`;

/** Menu content that keeps typed characters in its search input, even after the pointer moves focus to an item. */
function useMenuSearch(focus = true) {
  const [q, setQ] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  /** The menu focuses its content on open; the input takes focus after that. */
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => ref.current?.focus());
    return () => clearTimeout(t);
  }, [focus]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target === ref.current) {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Escape" && e.key !== "Enter") e.stopPropagation();
      return;
    }
    if (e.metaKey || e.ctrlKey) return;
    /** Space stays with the focused row, which it toggles. */
    if ((e.key.length === 1 && e.key !== " ") || e.key === "Backspace") {
      e.preventDefault();
      e.stopPropagation();
      setQ((x) => (e.key === "Backspace" ? x.slice(0, -1) : x + e.key));
      ref.current?.focus();
    }
  };
  const input = (placeholder: string) => (
    <input
      ref={ref}
      value={q}
      onChange={(e) => setQ(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      aria-label={placeholder}
      className="h-9 w-full border-b bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground"
    />
  );
  return { q: q.trim().toLowerCase(), reset: () => setQ(""), onKeyDown, input };
}

/** The facets the menu lists. Linear project needs a working key and Watched label needs a Watched label, unless a condition names them. */
const shownFacets = (m: FilterModel): FacetId[] =>
  FACET_IDS.filter(
    (f) =>
      m.conditions.some((c) => c.facet === f) ||
      m.view.conditions.some((c) => c.facet === f) ||
      (f === "linear" ? m.linearKey === "ok" : f !== "label" || m.labels.length > 0),
  );

const conditionOf = (m: FilterModel, f: FacetId) => m.conditions.find((c) => c.facet === f);

/** The options of a facet, with the values of its condition kept. */
const optionsOf = (m: FilterModel, f: FacetId): Option[] =>
  facetOptions(f, m.projects, m.labels, m.rules, conditionOf(m, f)?.values);

/** Ticks or unticks `key` in the condition of `f`. A new condition takes `op`. */
const toggle = (m: FilterModel, f: FacetId, key: string, options: Option[], op: Condition["op"] = "is") => {
  const c = conditionOf(m, f) ?? { facet: f, op, values: [] };
  m.edit(
    f,
    { ...c, values: c.values.includes(key) ? c.values.filter((x) => x !== key) : [...c.values, key] },
    keys(options),
  );
};

/** A value row marks "is" values with a tick and "is not" values with an exclude mark. */
function ValueRow(p: { label: string; n: number; c?: Condition; value: string; toggle: () => void; prefix?: string }) {
  const on = !!p.c?.values.includes(p.value);
  const out = on && p.c!.op === "isNot";
  return (
    <DropdownMenuItem
      role="menuitemcheckbox"
      aria-checked={on}
      onSelect={(e) => {
        e.preventDefault();
        p.toggle();
      }}
      className="gap-2"
    >
      <span className="flex size-4 flex-none items-center justify-center">
        {out ? <Ban className="size-3.5 text-destructive" aria-label="Excluded" /> : on && <Check />}
      </span>
      <span className={cn("truncate", out && "text-muted-foreground line-through")}>
        {p.prefix && <span className="text-muted-foreground">{p.prefix} › </span>}
        {p.label}
      </span>
      <span className="ml-auto pl-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
        {countText(p.n)}
      </span>
    </DropdownMenuItem>
  );
}

/**
 * The values of one facet as menu content: its own search, an is / is not switch for the whole facet, and the values
 * with no match hidden behind "Show N options with no matches".
 */
function ValueMenu({
  m,
  f,
  sub,
  keepOpenOn,
}: {
  m: FilterModel;
  f: FacetId;
  sub?: boolean;
  /** A press inside this element does not close the menu: its own button handles it. */
  keepOpenOn?: RefObject<HTMLElement | null>;
}) {
  const Content = sub ? DropdownMenuSubContent : DropdownMenuContent;
  const s = useMenuSearch();
  const [showEmpty, setShowEmpty] = useState(false);
  /** The op that a first tick takes while the facet has no condition. */
  const [pending, setPending] = useState<Condition["op"]>("is");
  const c = conditionOf(m, f);
  const op = c?.op ?? pending;
  const options = optionsOf(m, f);
  const counts = useMemo(() => valueCounts(f, m.projects, m.conditions), [f, m.projects, m.conditions]);
  const match = options.filter((o) => o.label.toLowerCase().includes(s.q));
  const hidden = match.filter((o) => !counts.get(o.key) && !c?.values.includes(o.key));
  const shown = showEmpty ? match : match.filter((o) => !hidden.includes(o));
  return (
    <Content
      className="w-64 p-0"
      onKeyDown={s.onKeyDown}
      onInteractOutside={(e) => keepOpenOn?.current?.contains(e.target as Node) && e.preventDefault()}
    >
      {s.input("Filter…")}
      <div className="flex gap-1 border-b p-1.5" role="radiogroup" aria-label={`${FACETS[f].label} operator`}>
        {(["is", "isNot"] as const).map((x) => (
          <Button
            key={x}
            size="xs"
            role="radio"
            aria-checked={op === x}
            variant={op === x ? "secondary" : "ghost"}
            onClick={() => (c ? m.edit(f, { ...c, op: x }, keys(options)) : setPending(x))}
          >
            {x === "is" ? "is" : "is not"}
          </Button>
        ))}
      </div>
      <div className="max-h-72 overflow-y-auto p-1">
        {shown.map((o) => (
          <ValueRow
            key={o.key}
            label={o.label}
            value={o.key}
            n={counts.get(o.key) ?? 0}
            c={c}
            toggle={() => toggle(m, f, o.key, options, op)}
          />
        ))}
        {match.length === 0 && <div className="px-2 py-1.5 text-sm text-muted-foreground">No value</div>}
      </div>
      {hidden.length > 0 && (
        <>
          <DropdownMenuSeparator className="my-0" />
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              setShowEmpty((o) => !o);
            }}
            className="m-1 text-muted-foreground"
          >
            {showEmpty ? "Hide" : "Show"} {hidden.length} {hidden.length === 1 ? "option" : "options"} with no matches
          </DropdownMenuItem>
        </>
      )}
    </Content>
  );
}

/**
 * The Filter button and its cascading menu: one submenu of values for each facet, and a search over the facets and
 * their values. Below 560 px the footer item "Display…" takes the place of the Display button; `at` is the item that
 * takes focus when the menu opens.
 */
export function FilterMenu({
  m,
  open,
  onOpenChange,
  at,
  openDisplay,
}: {
  m: FilterModel;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  at: "search" | "display";
  openDisplay: () => void;
}) {
  const s = useMenuSearch(open && at === "search");
  const displayItem = useRef<HTMLDivElement>(null);
  const { opened } = m;
  /** A controlled open does not fire `onOpenChange`, so the open state itself calls it. */
  useEffect(() => {
    if (open) opened();
  }, [open, opened]);
  useEffect(() => {
    if (!open || at !== "display") return;
    const t = setTimeout(() => displayItem.current?.focus());
    return () => clearTimeout(t);
  }, [open, at]);
  const { tip, onCloseAutoFocus } = useQuietTip();
  const modified = m.active.tweaks.length > 0;
  const facets = shownFacets(m);
  const named = facets.filter((f) => !s.q || FACETS[f].label.toLowerCase().includes(s.q));
  const hits = s.q
    ? facets.flatMap((f) => {
        const options = optionsOf(m, f);
        const counts = valueCounts(f, m.projects, m.conditions);
        return options
          .filter(
            (o) =>
              o.label.toLowerCase().includes(s.q) && (counts.get(o.key) || conditionOf(m, f)?.values.includes(o.key)),
          )
          .map((o) => ({ f, o, options, n: counts.get(o.key) ?? 0 }));
      })
    : [];
  return (
    <DropdownMenu
      modal={false}
      open={open}
      onOpenChange={(o) => {
        if (!o) s.reset();
        onOpenChange(o);
      }}
    >
      <Tooltip {...tip}>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Filter"
              aria-keyshortcuts="F"
              className="relative pointer-coarse:min-h-11"
            >
              <ListFilter />
              <Hint surface="header" className="-top-2 -right-2">
                f
              </Hint>
              {modified && (
                <>
                  <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />
                  <span className="sr-only">Modified</span>
                </>
              )}
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Filter (f)</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="start"
        className="w-72 p-0"
        onKeyDown={s.onKeyDown}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {s.input("Add filter…")}
        <div className="max-h-[min(28rem,70vh)] overflow-y-auto p-1">
          {named.map((f) => {
            const Icon = FACET_ICON[f];
            const c = conditionOf(m, f);
            return (
              <DropdownMenuSub key={f}>
                <DropdownMenuSubTrigger className="gap-2">
                  <Icon className="text-muted-foreground" />
                  {FACETS[f].label}
                  {c && (
                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                      {c.op === "isNot" ? "not " : ""}
                      {c.values.length}
                    </span>
                  )}
                </DropdownMenuSubTrigger>
                <ValueMenu sub m={m} f={f} />
              </DropdownMenuSub>
            );
          })}
          {hits.length > 0 && named.length > 0 && <DropdownMenuSeparator />}
          {hits.map(({ f, o, options, n }) => (
            <ValueRow
              key={f + o.key}
              label={o.label}
              value={o.key}
              n={n}
              prefix={FACETS[f].label}
              c={conditionOf(m, f)}
              toggle={() => toggle(m, f, o.key, options)}
            />
          ))}
          {s.q && hits.length === 0 && named.length === 0 && (
            <div className="px-2 py-1.5 text-sm text-muted-foreground">No filter</div>
          )}
        </div>
        <div className="hidden border-t p-1 max-tight:block">
          <DropdownMenuItem ref={displayItem} className="gap-2" onSelect={() => setTimeout(openDisplay)}>
            <SlidersHorizontal className="text-muted-foreground" />
            Display…
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const SEGMENT = "flex h-full items-center gap-1 px-2 hover:bg-accent";
const REMOVE = "flex h-full items-center px-1.5 text-muted-foreground hover:bg-accent hover:text-foreground";

/** The values of a condition in words: up to two labels, else the first and a count. */
const valuesText = (c: Condition, options: Option[]): string => {
  const labels = c.values.map((v) => options.find((o) => o.key === v)?.label ?? v);
  return labels.length <= 2 ? labels.join(", ") : `${labels[0]} +${labels.length - 1}`;
};

/** A tweak on a facet that the view does not hold: `[Facet] [is | is not] [values] [×]`. The facet and the values open the value list, the op flips. */
function ConditionChip({ m, c }: { m: FilterModel; c: Condition }) {
  const f = c.facet;
  const Icon = FACET_ICON[f];
  const options = optionsOf(m, f);
  const [open, setOpen] = useState(false);
  const chip = useRef<HTMLDivElement>(null);
  return (
    <div ref={chip} className="flex h-7 items-center divide-x overflow-hidden rounded-md border bg-card text-xs">
      <button type="button" className={cn(SEGMENT, "text-muted-foreground")} onClick={() => setOpen((o) => !o)}>
        <Icon className="size-3.5" />
        {FACETS[f].label}
      </button>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <button
          type="button"
          className={cn(SEGMENT, c.op === "isNot" && "text-destructive")}
          title="Switch between is and is not"
          onClick={() => m.edit(f, { ...c, op: c.op === "is" ? "isNot" : "is" }, keys(options))}
        >
          {c.op === "is" ? "is" : "is not"}
        </button>
        <DropdownMenuTrigger asChild>
          <button type="button" className={cn(SEGMENT, "max-w-48 font-medium")}>
            <span className="truncate">{valuesText(c, options)}</span>
          </button>
        </DropdownMenuTrigger>
        <ValueMenu m={m} f={f} keepOpenOn={chip} />
      </DropdownMenu>
      <button
        type="button"
        aria-label={`Remove ${FACETS[f].label} filter`}
        onClick={() => m.edit(f, null, keys(options))}
        className={REMOVE}
      >
        <X className="size-3" />
      </button>
    </div>
  );
}

/** A tweak on a facet that the view holds: `[Facet: change in words] [×]`. The text opens the value list, × gives back the view's own condition. */
function ViewChip({ m, f, own }: { m: FilterModel; f: FacetId; own: Condition }) {
  const Icon = FACET_ICON[f];
  const options = optionsOf(m, f);
  return (
    <div className="flex h-7 items-center divide-x overflow-hidden rounded-md border bg-card text-xs">
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button type="button" className={cn(SEGMENT, "max-w-64")}>
            <Icon className="size-3.5 flex-none text-muted-foreground" />
            <span className="text-muted-foreground">{FACETS[f].label}:</span>
            <span className="truncate font-medium">{tweakText(own, conditionOf(m, f), options)}</span>
          </button>
        </DropdownMenuTrigger>
        <ValueMenu m={m} f={f} />
      </DropdownMenu>
      <button
        type="button"
        aria-label={`Restore ${FACETS[f].label} to the view`}
        onClick={() => m.edit(f, own, keys(options))}
        className={REMOVE}
      >
        <X className="size-3" />
      </button>
    </div>
  );
}

/** One chip for each tweak, and `actions` at the right. Nothing shows while the view has no tweak. */
export function ChipRow({ m, actions }: { m: FilterModel; actions: ReactNode }) {
  if (m.active.tweaks.length === 0) return null;
  return (
    <div className="mb-3 flex flex-none flex-wrap items-center gap-1.5">
      {tweakFacets(m.active).map((f) => {
        const own = m.view.conditions.find((c) => c.facet === f);
        const c = conditionOf(m, f);
        return own ? <ViewChip key={f} m={m} f={f} own={own} /> : c && <ConditionChip key={f} m={m} c={c} />;
      })}
      <div className="ml-auto flex gap-1">{actions}</div>
    </div>
  );
}
