/**
 * PROTOTYPE, throw away. Three forms of the click-only `⋯` row menu, switched by `?variant=A|B|C`.
 * `?empty=show` shows a disabled `⋯` on rows with no action, `?cli=off` disables Send. Actions are stubs or read-only.
 */
import {
  ChevronsDownUp,
  ChevronsUpDown,
  CircleCheckBig,
  Ellipsis,
  ExternalLink,
  GitBranch,
  type LucideIcon,
  Send,
  Undo2,
  Workflow,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type MenuItem = {
  label: string;
  icon: LucideIcon;
  /** Which thing the item acts on: the thread of the row, or the group the row heads. */
  scope: "Thread" | "Group" | "Stack" | "Project";
  key?: string;
  disabled?: string;
  /** Items of a submenu (Start workflow). */
  sub?: string[];
  href?: string;
  run?: () => void;
};

const param = (k: string) => new URLSearchParams(location.search).get(k);
export const cliOff = () => param("cli") === "off";
const VARIANTS = { A: "Icon toolbar", B: "Labeled list", C: "Context panel" } as const;
type Variant = keyof typeof VARIANTS;
const variantOf = (): Variant => (param("variant") as Variant) in VARIANTS ? (param("variant") as Variant) : "B";

/** Made-up workflows, so each row shows the Start workflow item. */
export const WORKFLOWS = ["Review PR", "Fix CI", "Split into a stack"];

const stub = (what: string) => () => console.log("[row-menu prototype]", what);

export const settleItem = (settled: boolean | undefined, name: string): MenuItem =>
  settled
    ? { label: "Unsettle", icon: Undo2, scope: "Thread", run: stub(`unsettle ${name}`) }
    : { label: "Settle", icon: CircleCheckBig, scope: "Thread", run: stub(`settle ${name}`) };
export const sendItem = (open: () => void): MenuItem => ({
  label: "Send message",
  icon: Send,
  scope: "Thread",
  key: "s",
  disabled: cliOff() ? "Needs the T3 CLI" : undefined,
  run: open,
});
export const workflowItem = (scope: MenuItem["scope"], name: string): MenuItem => ({
  label: "Start workflow",
  icon: Workflow,
  scope,
  disabled: cliOff() ? "Needs the T3 CLI" : undefined,
  sub: WORKFLOWS,
  run: stub(`start workflow on ${name}`),
});
export const graphItem = (scope: MenuItem["scope"], open: () => void): MenuItem => ({
  label: "PR graph",
  icon: GitBranch,
  scope,
  key: "g",
  run: open,
});
export const foldAllItem = (scope: MenuItem["scope"], shut: boolean, run: () => void): MenuItem => ({
  label: shut ? "Collapse all" : "Expand all",
  icon: shut ? ChevronsDownUp : ChevronsUpDown,
  scope,
  run,
});
export const linearItem = (scope: MenuItem["scope"], href: string): MenuItem => ({
  label: "Open in Linear",
  icon: ExternalLink,
  scope,
  href,
});

const TRIGGER = "size-5 flex-none rounded-[6px] relative z-10 pointer-coarse:min-h-11 pointer-coarse:min-w-11";

function Trigger(props: { disabled?: boolean }) {
  return (
    <Button variant="ghost" size="icon" className={TRIGGER} aria-label="Row actions" {...props}>
      <Ellipsis className="size-3.5" />
    </Button>
  );
}

const act = (i: MenuItem, w?: string) => {
  if (i.href) window.open(i.href, "_blank");
  else if (w) stub(`start ${w}`)();
  else i.run?.();
};

/** Runs of items that share a scope, in order. */
const byScope = (items: MenuItem[]) =>
  items.reduce<MenuItem[][]>((out, i) => {
    const last = out.at(-1);
    if (last && last[0].scope === i.scope) last.push(i);
    else out.push([i]);
    return out;
  }, []);

/** A: today's horizontal icon strip, left of `⋯`, opened by click only. A thin line splits the scopes. */
function IconToolbar({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Trigger />
      </PopoverTrigger>
      <PopoverContent side="left" align="center" sideOffset={2} className="flex w-auto items-center gap-1 p-1">
        {byScope(items).map((run, r) => (
          <span key={r} className="flex items-center gap-1">
            {r > 0 && <span className="mx-0.5 h-4 w-px bg-border" />}
            {run.map((i) =>
              i.sub ? (
                <DropdownMenu key={i.label} modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={i.label}
                      title={i.disabled ?? `${i.label} (${i.scope})`}
                      disabled={!!i.disabled}
                    >
                      <i.icon className="size-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {i.sub.map((w) => (
                      <DropdownMenuItem key={w} onSelect={() => (act(i, w), setOpen(false))}>
                        {w}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Tooltip key={i.label}>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={i.label}
                      disabled={!!i.disabled}
                      onClick={() => (act(i), setOpen(false))}
                    >
                      <i.icon className="size-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {i.disabled ?? `${i.label} · ${i.scope}`} {i.key && <Kbd>{i.key}</Kbd>}
                  </TooltipContent>
                </Tooltip>
              ),
            )}
          </span>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** B: a vertical list under `⋯`, each item with an icon, a label and its key. A scope label heads each scope when the row mixes two. */
function LabeledList({ items }: { items: MenuItem[] }) {
  const runs = byScope(items);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Trigger />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {runs.map((run, r) => (
          <div key={r}>
            {r > 0 && <DropdownMenuSeparator />}
            {runs.length > 1 && (
              <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">{run[0].scope}</DropdownMenuLabel>
            )}
            {run.map((i) =>
              i.sub ? (
                <DropdownMenuSub key={i.label}>
                  <DropdownMenuSubTrigger disabled={!!i.disabled}>
                    <i.icon className="size-3.5" />
                    {i.label}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {i.sub.map((w) => (
                      <DropdownMenuItem key={w} onSelect={() => act(i, w)}>
                        {w}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ) : (
                <DropdownMenuItem key={i.label} disabled={!!i.disabled} onSelect={() => act(i)}>
                  <i.icon className="size-3.5" />
                  <span className="flex flex-col">
                    {i.label}
                    {i.disabled && <span className="text-[11px] text-muted-foreground">{i.disabled}</span>}
                  </span>
                  {i.key && (
                    <DropdownMenuShortcut>
                      <Kbd>{i.key}</Kbd>
                    </DropdownMenuShortcut>
                  )}
                </DropdownMenuItem>
              ),
            )}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * C: a panel that names the row it acts on, puts the first items as large tiles,
 * and lists each workflow inline, with no submenu.
 */
function ContextPanel({ items, title }: { items: MenuItem[]; title: string }) {
  const [open, setOpen] = useState(false);
  const flat = items.filter((i) => !i.sub);
  const tiles = flat.slice(0, 3);
  const rest = flat.slice(3);
  const wf = items.find((i) => i.sub);
  const row = (i: MenuItem, label = i.label, w?: string) => (
    <button
      key={label}
      type="button"
      disabled={!!i.disabled}
      onClick={() => (act(i, w), setOpen(false))}
      className="flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-[13px] hover:bg-accent disabled:opacity-50"
    >
      <i.icon className="size-3.5 text-muted-foreground" />
      <span className="flex-1">{label}</span>
      <span className="text-[11px] text-muted-foreground">{i.scope}</span>
    </button>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Trigger />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1.5">
        <p className="truncate px-1 pb-1.5 text-[11px] text-muted-foreground">{title}</p>
        <div className="grid grid-cols-3 gap-1">
          {tiles.map((i) => (
            <button
              key={i.label}
              type="button"
              disabled={!!i.disabled}
              title={i.disabled}
              onClick={() => (act(i), setOpen(false))}
              className="flex flex-col items-center gap-1 rounded-md border px-1 py-2 text-[11px] hover:bg-accent disabled:opacity-50"
            >
              <i.icon className="size-4" />
              {i.label}
              {i.key && <Kbd className="h-4 text-[10px]">{i.key}</Kbd>}
            </button>
          ))}
        </div>
        {rest.length > 0 && <div className="mt-1.5 border-t pt-1">{rest.map((i) => row(i))}</div>}
        {wf && (
          <div className="mt-1.5 border-t pt-1">
            <p className="px-2 py-1 text-[11px] text-muted-foreground">
              Start workflow{wf.disabled && ` · ${wf.disabled}`}
            </p>
            {wf.sub!.map((w) => row({ ...wf, icon: Workflow }, w, w))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** The `⋯` of a row in the variant the URL names. A row with no item shows nothing, or a disabled `⋯` with `?empty=show`. */
export function RowMenu({ items, title }: { items: MenuItem[]; title: string }) {
  const [v] = useState(variantOf);
  if (items.length === 0) return param("empty") === "show" ? <Trigger disabled /> : null;
  if (v === "A") return <IconToolbar items={items} />;
  if (v === "C") return <ContextPanel items={items} title={title} />;
  return <LabeledList items={items} />;
}

/** The floating bar that switches variants and the forced states. */
export function PrototypeSwitcher() {
  const keys = Object.keys(VARIANTS) as Variant[];
  const v = variantOf();
  const go = (next: Record<string, string | null>) => {
    const u = new URL(location.href);
    for (const [k, val] of Object.entries(next)) val === null ? u.searchParams.delete(k) : u.searchParams.set(k, val);
    location.href = u.toString();
  };
  const step = (d: number) => go({ variant: keys[(keys.indexOf(v) + d + keys.length) % keys.length] });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const pill = "rounded-full px-2 py-0.5 hover:bg-white/15";
  return (
    <div className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-full bg-black px-3 py-1.5 text-xs text-white shadow-lg">
      <button type="button" className={pill} onClick={() => step(-1)}>
        ←
      </button>
      <span className="font-semibold">
        {v} ({VARIANTS[v]})
      </span>
      <button type="button" className={pill} onClick={() => step(1)}>
        →
      </button>
      <span className="h-4 w-px bg-white/30" />
      <button
        type="button"
        className={cn(pill, param("empty") === "show" && "bg-white/25")}
        onClick={() => go({ empty: param("empty") === "show" ? null : "show" })}
      >
        Empty ⋯
      </button>
      <button
        type="button"
        className={cn(pill, cliOff() && "bg-white/25")}
        onClick={() => go({ cli: cliOff() ? null : "off" })}
      >
        No CLI
      </button>
    </div>
  );
}
