/** PROTOTYPE, throwaway. Variants by opus. */
import { MessageSquare } from "lucide-react";
import { useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { useNow } from "../clock.ts";
import { ago, initials } from "../format.ts";
import type { Author, OpenComment } from "./data.ts";
import type { RowProps, Variant } from "./variants.ts";

const who = (a: Author) => a.name ?? a.login;
const all = (m: RowProps["comments"]) => [...m.values()].flat();
const label = (n: number) => `${n} open review comment${n === 1 ? "" : "s"}`;
const where = (c: OpenComment) => (c.path ? `${c.path.split("/").at(-1)}:${c.line}` : "PR");

/** Distinct authors, most comments first, with their count. */
function authors(list: OpenComment[]): [Author, number][] {
  const by = new Map<string, [Author, number]>();
  for (const c of list) {
    const e = by.get(c.author.login) ?? [c.author, 0];
    by.set(c.author.login, [e[0], e[1] + 1]);
  }
  return [...by.values()].toSorted((a, b) => b[1] - a[1]);
}

const Initials = ({ a, className }: { a: Author; className?: string }) => (
  <span
    className={cn(
      "flex size-4 flex-none items-center justify-center rounded-full bg-muted text-[8px] font-medium text-muted-foreground ring-1 ring-card",
      className,
    )}
  >
    {initials(who(a)).slice(0, 2)}
  </span>
);

/**
 * A pip like an unread mark. With one PR it sits on that chip's corner; with more PRs the slot cannot tell which
 * chip it follows, so it stands beside them as a row mark.
 */
function Pip({ t, comments }: RowProps) {
  const list = all(comments);
  if (!list.length) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label(list.length)}
          className={cn(
            "relative flex size-3 flex-none items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-6",
            t.prs.length === 1 ? "-mt-4 -ml-3.5" : "-ml-1",
          )}
        >
          <span className="size-1.5 rounded-full bg-muted-foreground/70 ring-2 ring-card transition-transform group-hover/row:scale-125 group-hover/row:bg-status-needs-input" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-left">
        <div className="font-medium">{label(list.length)}</div>
        {[...comments].map(([n, cs]) => (
          <div key={n} className="opacity-80">
            {t.prs.length > 1 && <span className="font-mono">#{n} · </span>}
            {authors(cs)
              .map(([a, k]) => (k > 1 ? `${who(a)} ×${k}` : who(a)))
              .join(", ")}
          </div>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}

/** Nothing at rest; on row hover or focus a quiet chip slides open with the reviewers' initials. */
function Reveal({ comments }: RowProps) {
  const list = all(comments);
  if (!list.length) return null;
  const people = authors(list);
  const latest = list.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="quiet"
          size="chip"
          tabIndex={0}
          role="img"
          aria-label={label(list.length)}
          className={cn(
            "-ml-1.5 max-w-0 gap-1 overflow-hidden border-0 px-0 opacity-0 transition-[max-width,opacity,padding,margin] duration-200 motion-reduce:transition-none",
            "group-hover/row:ml-0 group-hover/row:max-w-28 group-hover/row:border group-hover/row:px-1 group-hover/row:opacity-100",
            "focus-visible:ml-0 focus-visible:max-w-28 focus-visible:border focus-visible:px-1 focus-visible:opacity-100",
            "pointer-coarse:ml-0 pointer-coarse:max-w-28 pointer-coarse:border pointer-coarse:px-1 pointer-coarse:opacity-100",
          )}
        >
          <span className="flex -space-x-1">
            {people.slice(0, 3).map(([a]) => (
              <Initials key={a.login} a={a} />
            ))}
          </span>
          <span className="tabular-nums">{list.length}</span>
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-72 text-left">
        <div className="font-medium">
          {label(list.length)} · {people.map(([a]) => who(a)).join(", ")}
        </div>
        <div className="mt-0.5 line-clamp-2 opacity-80">
          Latest, {who(latest.author)}: “{latest.body}”
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

/** A muted count chip that opens a card of every open comment on hover, focus or click; each links to GitHub. */
function Card({ comments }: RowProps) {
  const [open, setOpen] = useState(false);
  const now = useNow();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** True while hover alone holds the card open: no focus move, and a click pins it instead of closing it. */
  const peek = useRef(false);
  const list = all(comments);
  if (!list.length) return null;
  const hold = (v: boolean) => {
    if (!v && !peek.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => {
        if (v && !open) peek.current = true;
        setOpen(v);
      },
      v ? 150 : 120,
    );
  };
  const change = (v: boolean) => {
    clearTimeout(timer.current);
    peek.current = false;
    setOpen(v);
  };
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Badge
          variant="quiet"
          size="chip"
          asChild
          className="gap-0.5 border-transparent px-1 text-muted-foreground/80 hover:border-border hover:text-foreground focus-visible:border-border"
        >
          <button
            type="button"
            aria-label={label(list.length)}
            onClick={(e) => {
              if (!peek.current) return;
              e.preventDefault();
              clearTimeout(timer.current);
              peek.current = false;
            }}
            onPointerEnter={(e) => e.pointerType === "mouse" && hold(true)}
            onPointerLeave={(e) => e.pointerType === "mouse" && hold(false)}
          >
            <MessageSquare />
            <span className="tabular-nums">{list.length}</span>
          </button>
        </Badge>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 p-0 text-xs max-slim:w-[calc(100vw-32px)]"
        onPointerEnter={() => hold(true)}
        onPointerLeave={() => hold(false)}
        onOpenAutoFocus={(e) => peek.current && e.preventDefault()}
      >
        {[...comments].map(([n, cs]) => (
          <section key={n} className="border-b last:border-b-0">
            <div className="flex items-center justify-between px-3 pt-2 pb-1 text-meta text-muted-foreground">
              <span className="font-mono">#{n}</span>
              <span>{label(cs.length)}</span>
            </div>
            <ul className="m-0 max-h-64 list-none overflow-y-auto p-0 pb-1">
              {cs.map((c) => (
                <li key={c.id}>
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex gap-2 px-3 py-1.5 outline-none hover:bg-accent focus-visible:bg-accent"
                  >
                    <Initials a={c.author} className="mt-0.5" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-1.5">
                        <span className="truncate font-medium">{who(c.author)}</span>
                        <span className="flex-none text-meta text-muted-foreground">{ago(c.createdAt, now)}</span>
                        <span
                          className={cn(
                            "ml-auto truncate font-mono text-meta text-muted-foreground",
                            c.isOutdated && "line-through",
                          )}
                          title={c.isOutdated ? "Outdated" : (c.path ?? "Whole PR")}
                        >
                          {where(c)}
                        </span>
                      </span>
                      <span className="line-clamp-2 text-muted-foreground">{c.body}</span>
                      {c.replies > 0 && (
                        <span className="text-meta text-muted-foreground/80">
                          {c.replies} repl{c.replies === 1 ? "y" : "ies"}
                        </span>
                      )}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export const variants: Variant[] = [
  {
    key: "o1",
    name: "Corner pip",
    idea: "A grey pip on the PR chip's corner, like an unread mark; it warms on row hover and names the reviewers in a tooltip.",
    Row: Pip,
  },
  {
    key: "o2",
    name: "Hover reveal",
    idea: "Nothing at rest; on row hover or focus a chip slides open with reviewer initials and the count.",
    Row: Reveal,
  },
  {
    key: "o3",
    name: "Comment card",
    idea: "A faint icon and count; hover peeks, click or Enter pins a card of each comment with author, file:line, snippet and a link.",
    Row: Card,
  },
];
