import { useEffect, useRef } from "react";

import { Hint } from "./key-hints.tsx";

export const Cap = ({ children }: { children: string }) => (
  <Hint surface="triage" className="-top-2 -right-2">
    {children}
  </Hint>
);

/** Open overlays that pause the Triage keys: Find, the Settings panel, a dialog, a menu. The Triage drawer is a dialog too, but not one of them. */
export const PAUSE_KEYS =
  "[data-find], [data-settings], [role=dialog]:not([data-triage-drawer]), [role=alertdialog], [role=menu], [role=listbox]";

/** The controls that Space and Enter press. */
const CONTROL =
  "button, a[href], summary, select, [role=button], [role=link], [role=checkbox], [role=switch], [role=radio], [role=tab], [role=combobox], [role=menuitem], [role=option]";

/** True when Space or Enter belongs to the focused control, inside or outside the Triage card. */
export const skipsCard = (key: string, focus: { control: boolean }) =>
  (key === " " || key === "Enter") && focus.control;

/** Runs `on` for each plain key press while mounted. Pauses with Find, the Settings panel, a dialog or a menu open, and with a modifier down. Leaves Space and Enter to a focused control. */
export function useTriageKeys(on: (e: KeyboardEvent, inField: boolean) => void) {
  const latest = useRef(on);
  useEffect(() => {
    latest.current = on;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.repeat) return;
      if (document.querySelector(PAUSE_KEYS)) return;
      const inField =
        e.target instanceof HTMLElement &&
        !!e.target.closest("input, textarea, [contenteditable]:not([contenteditable=false])");
      const a = document.activeElement;
      if (skipsCard(e.key, { control: !!a?.matches(CONTROL) })) return;
      latest.current(e, inField);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
}
