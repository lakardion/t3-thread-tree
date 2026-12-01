import { useRef, useState } from "react";

/**
 * Controlled props for a tooltip around a popover trigger, and the popover's `onCloseAutoFocus`. The focus that returns
 * to the trigger when the popover closes does not open the tooltip. It relies on Radix focusing the trigger
 * synchronously after `onCloseAutoFocus`.
 */
export function useQuietTip() {
  const [open, setOpen] = useState(false);
  const quiet = useRef(false);
  return {
    tip: { open, onOpenChange: (o: boolean) => setOpen(o && !quiet.current) },
    onCloseAutoFocus: () => {
      quiet.current = true;
      queueMicrotask(() => (quiet.current = false));
    },
  };
}
