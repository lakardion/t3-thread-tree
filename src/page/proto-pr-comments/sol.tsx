/** PROTOTYPE, throwaway. Three ways to surface open review comments in the existing row. */
import { MessageSquare } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import type { RowProps, Variant } from "./variants.ts";

function countLabel(count: number) {
  return `${count} open review ${count === 1 ? "comment" : "comments"}`;
}

function Tallies({ comments }: RowProps) {
  const [open, setOpen] = useState(false);
  if (!comments.size) return null;
  const count = Array.from(comments.values()).flat().length;

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={countLabel(count)}
          className="-ml-0.5 inline-flex h-5 min-w-4 shrink-0 items-center justify-center gap-0.5 rounded text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-ring"
          onClick={(event) => {
            /** Keep the tooltip open on activation, including taps. */
            event.preventDefault();
            setOpen(true);
          }}
        >
          {Array.from({ length: Math.min(count, 3) }, (_, index) => (
            <span key={index} aria-hidden="true" className="h-1.5 w-0.5 rounded-full bg-current" />
          ))}
        </button>
      </TooltipTrigger>
      <TooltipContent sideOffset={4}>
        {Array.from(comments, ([pr, entries]) => (
          <div key={pr}>
            #{pr} · {countLabel(entries.length)}
          </div>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}

function HoverLink({ comments }: RowProps) {
  const first = comments.entries().next().value;
  if (!first) return null;
  const [pr, [comment]] = first;
  const count = Array.from(comments.values()).flat().length;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          asChild
          size="chip"
          variant="quiet"
          className="tabular-nums opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
        >
          <a href={comment.url} target="_blank" rel="noreferrer" aria-label={countLabel(count)}>
            <MessageSquare aria-hidden="true" />
            <span aria-hidden="true" className="max-slim:hidden">
              {count}
            </span>
          </a>
        </Badge>
      </TooltipTrigger>
      <TooltipContent sideOffset={4}>
        <div>{countLabel(count)}</div>
        <div>Open comment on #{pr}</div>
      </TooltipContent>
    </Tooltip>
  );
}

function ReviewerStack({ comments }: RowProps) {
  if (!comments.size) return null;
  const all = Array.from(comments.values()).flat();
  const reviewers = [...new Map(all.map(({ author }) => [author.login, author])).values()].slice(0, 2);

  return (
    <Popover>
      <PopoverTrigger
        aria-label={countLabel(all.length)}
        className="inline-flex h-5 shrink-0 items-center -space-x-1 rounded-full text-muted-foreground/80 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:text-foreground"
      >
        {reviewers.map(({ login, name }, index) => (
          <span
            key={login}
            aria-hidden="true"
            className={cn(
              "grid size-[17px] place-items-center rounded-full border border-border bg-muted text-[8px] leading-none font-medium",
              index > 0 && "max-slim:hidden",
            )}
          >
            {(
              name
                ?.trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("") || login.slice(0, 2)
            ).toUpperCase()}
          </span>
        ))}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={8}
        aria-label="Open review comments"
        className="w-72 max-w-[calc(100vw-1rem)] p-2.5"
      >
        <h3 className="px-1 text-xs font-medium">{countLabel(all.length)}</h3>
        <div className="mt-1 max-h-[min(16rem,50vh)] space-y-2 overflow-y-auto">
          {Array.from(comments, ([pr, entries]) => (
            <section key={pr} aria-label={`PR #${pr}`}>
              <h4 className="px-1 font-mono text-meta text-muted-foreground">#{pr}</h4>
              <ul>
                {entries.map((comment) => (
                  <li key={comment.id}>
                    <a
                      href={comment.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded px-1 py-1 text-xs hover:bg-accent focus-visible:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="max-w-1/2 truncate font-medium">
                          {comment.author.name || comment.author.login}
                        </span>
                        <span
                          className="truncate font-mono text-meta text-muted-foreground"
                          title={comment.path ?? undefined}
                        >
                          {comment.path
                            ? `${comment.path.split("/").at(-1)}${comment.line == null ? "" : `:${comment.line}`}`
                            : "PR discussion"}
                        </span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 break-words text-muted-foreground">{comment.body}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export const variants: Variant[] = [
  {
    key: "s1",
    name: "Tallies",
    idea: "Tiny strokes mark open comments. Hover for the count on each PR.",
    Row: Tallies,
  },
  {
    key: "s2",
    name: "Hover link",
    idea: "Hover or focus the row to reveal a badge that opens a review comment.",
    Row: HoverLink,
  },
  {
    key: "s3",
    name: "Reviewer stack",
    idea: "Reviewer initials open a list of linked comments with file and line.",
    Row: ReviewerStack,
  },
];
