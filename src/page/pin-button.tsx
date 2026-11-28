import { Pin } from "lucide-react";
import { createContext, useContext } from "react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** The pinned ids and the toggle. Null outside the main list: no Pin button shows. */
/**
 * PROTOTYPE (row-actions 03-pin-spot): where the Pin button sits, picked by `?pin=`.
 * today: in the flow, invisible when unpinned (takes width). float: unpinned floats over the age on hover, pinned sits in the flow. gutter: in the left gutter. menu: an item in `⋯`, a mark on pinned rows.
 */
export const PIN_VARIANTS = ["today", "float", "gutter", "menu"] as const;
export const pinVariant = (): (typeof PIN_VARIANTS)[number] =>
  (PIN_VARIANTS as readonly string[]).includes(new URLSearchParams(location.search).get("pin") ?? "")
    ? (new URLSearchParams(location.search).get("pin") as (typeof PIN_VARIANTS)[number])
    : "today";

/** PROTOTYPE: pinned-mark colors for the menu variant, picked by `?mark=`. */
const MARKS: Record<string, string> = {
  rose: "!text-rose-500",
  orange: "!text-orange-500",
  fuchsia: "!text-fuchsia-500",
  sky: "!text-sky-500",
};

const EDGE = "absolute top-1/2 z-10 -translate-y-1/2 pointer-fine:border pointer-fine:bg-card pointer-fine:shadow-sm";
const HOVER =
  "opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100";

/** PROTOTYPE: floating bar that cycles `?pin=`. Arrow keys cycle too. */
export function PinSwitcher() {
  const v = pinVariant();
  const go = (d: number) => {
    const i = (PIN_VARIANTS.indexOf(v) + d + PIN_VARIANTS.length) % PIN_VARIANTS.length;
    const u = new URL(location.href);
    u.searchParams.set("pin", PIN_VARIANTS[i]);
    location.replace(u);
  };
  return (
    <div className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-3 rounded-full bg-black px-4 py-2 font-mono text-xs text-white shadow-lg">
      <button onClick={() => go(-1)}>◀</button>
      <span>pin: {v}</span>
      <button onClick={() => go(1)}>▶</button>
    </div>
  );
}

/** PROTOTYPE: the "Pin" item of the `⋯` toolbar in the menu variant. */
export function PinMenuItem({ id, name, className }: { id: string; name: string; className?: string }) {
  const ctx = useContext(Pins);
  if (!ctx || pinVariant() !== "menu") return null;
  const pinned = ctx.pins.has(id);
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label={`${pinned ? "Unpin" : "Pin"} ${name}`}
      onClick={(e) => {
        e.stopPropagation();
        ctx.toggle(id);
      }}
    >
      <Pin className="size-3.5" fill={pinned ? "currentColor" : "none"} />
    </Button>
  );
}

export const Pins = createContext<{ pins: ReadonlySet<string>; toggle: (id: string) => void } | null>(null);

/**
 * Pins or unpins the item `id`. `stop` is the `data-stop` of the row or header, so that the `p` key finds the button.
 * An unpinned button shows on hover and focus of its row, and always on touch; a pinned one always shows.
 */
export function PinButton({
  id,
  stop,
  name,
  className,
}: {
  id: string;
  stop: string;
  name: string;
  className?: string;
}) {
  const ctx = useContext(Pins);
  if (!ctx) return null;
  const pinned = ctx.pins.has(id);
  const label = `${pinned ? "Unpin" : "Pin"} ${name}`;
  const v = pinVariant();
  const place =
    v === "float"
      ? pinned
        ? ""
        : cn(EDGE, "right-14", HOVER)
      : v === "gutter"
        ? cn(
            EDGE,
            "-left-6 pointer-fine:border-transparent pointer-fine:bg-transparent pointer-fine:shadow-none",
            !pinned && HOVER,
          )
        : v === "menu"
          ? pinned
            ? cn("size-4 flex-none", MARKS[new URLSearchParams(location.search).get("mark") ?? "rose"] ?? MARKS.rose)
            : "sr-only"
          : pinned
            ? ""
            : HOVER;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(className, pinned && "text-foreground", place)}
          aria-label={label}
          aria-pressed={pinned}
          data-pin-for={stop}
          onClick={(e) => {
            e.stopPropagation();
            ctx.toggle(id);
          }}
        >
          <Pin className={v === "menu" ? "size-3" : "size-3.5"} fill={pinned ? "currentColor" : "none"} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
