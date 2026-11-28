import { Pin } from "lucide-react";
import { createContext, useContext } from "react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** The pinned ids and the toggle. Null outside the main list: no Pin item or pinned mark shows. */
export const Pins = createContext<{ pins: ReadonlySet<string>; toggle: (id: string) => void } | null>(null);

/** The rose pin of a pinned row. Click it to unpin. Nothing when `id` is not pinned. */
export function PinnedMark({ id, className }: { id: string; className?: string }) {
  const ctx = useContext(Pins);
  if (!ctx?.pins.has(id)) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("relative z-10", className)}
          aria-label="Unpin"
          onClick={(e) => {
            e.stopPropagation();
            ctx.toggle(id);
          }}
        >
          <Pin className="size-3.5 text-rose-500" fill="currentColor" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Unpin</TooltipContent>
    </Tooltip>
  );
}
