/** The parts of a `KeyboardEvent` that the page keys read. */
export type KeyEvent = Pick<
  KeyboardEvent,
  "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "repeat" | "defaultPrevented"
>;

export type KeyContext = {
  /** True on macOS, where Find is Cmd+K. */
  mac: boolean;
  /** Focus is in an input, a textarea or a contenteditable element. */
  field: boolean;
  /** The View panel is open. */
  panel: boolean;
  /** The overlay that is open: the key list, Find, the PR graph, another dialog, or a menu or listbox. */
  overlay: "keys" | "find" | "graph" | "dialog" | "menu" | null;
  /** The kind of the target stop (the hovered row, else the focused stop): a thread row, a fold header, or none. */
  stop: "thread" | "header" | null;
  /** The "Settled N · Undo" toast shows. */
  toast: boolean;
  /** The active view has tweaks and the saved list is loaded, so Save works. */
  modified: boolean;
};

/** The action of a key press, or null when the page does nothing. */
export function pageKey(
  e: KeyEvent,
  ctx: KeyContext,
):
  | "next"
  | "triage"
  | "find"
  | "down"
  | "up"
  | "toggle"
  | "expand"
  | "collapse"
  | "send"
  | "pin"
  | "graph"
  | "menu"
  | "graphAll"
  | "settle"
  | "undo"
  | "settings"
  | "looksDone"
  | "keys"
  | "views"
  | "prevView"
  | "nextView"
  | "pickView"
  | "filter"
  | "display"
  | "save"
  | "saveAs"
  | null {
  if (
    e.key.toLowerCase() === "k" &&
    !e.altKey &&
    !e.shiftKey &&
    (ctx.mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey)
  )
    return ctx.overlay && ctx.overlay !== "find" ? null : "find";
  if (
    e.key.toLowerCase() === "z" &&
    !e.altKey &&
    !e.shiftKey &&
    (ctx.mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey)
  )
    return ctx.toast && !e.defaultPrevented && !ctx.field && !ctx.panel && !ctx.overlay ? "undo" : null;
  if (e.key.toLowerCase() === "s" && !e.altKey && (ctx.mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey))
    return ctx.modified && !e.repeat && !e.defaultPrevented && !ctx.field && !ctx.panel && !ctx.overlay
      ? e.shiftKey
        ? "saveAs"
        : "save"
      : null;
  /** The `?` character, so it takes Shift. Opens and closes the key list, also over Find and the PR graph. */
  if (e.key === "?")
    return e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.repeat ||
      e.defaultPrevented ||
      ctx.field ||
      ctx.overlay === "dialog" ||
      ctx.overlay === "menu" ||
      (ctx.panel && ctx.overlay !== "keys")
      ? null
      : "keys";
  /** Shift with `g`, so Caps Lock alone does not open it. */
  const graphAll = e.shiftKey && e.key.toLowerCase() === "g" && !e.metaKey && !e.ctrlKey && !e.altKey;
  /** Shift with `d`, so Caps Lock alone does not open it. */
  const display = e.shiftKey && e.key.toLowerCase() === "d" && !e.metaKey && !e.ctrlKey && !e.altKey;
  if (!graphAll && !display && (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey)) return null;
  if (e.defaultPrevented || ctx.field || ctx.overlay) return null;
  /** Opens and closes the Settings panel, so it passes the panel guard. */
  if (e.key === ",") return e.repeat ? null : "settings";
  if (ctx.panel) return null;
  if (graphAll) return e.repeat ? null : "graphAll";
  if (display) return e.repeat ? null : "display";
  /** Moves repeat; the arrows move only from a stop, else the page scrolls. */
  if (e.key === "j" || (ctx.stop && e.key === "ArrowDown")) return "down";
  if (e.key === "k" || (ctx.stop && e.key === "ArrowUp")) return "up";
  if (e.repeat) return null;
  /** On a thread these act on its details, on a header on its fold. */
  if (ctx.stop && e.key === "o") return "toggle";
  if (ctx.stop && e.key === "l") return "expand";
  if (ctx.stop && e.key === "h") return "collapse";
  if (ctx.stop === "thread" && e.key === "s") return "send";
  if (ctx.stop === "thread" && e.key === "e") return "settle";
  if (ctx.stop && e.key === "p") return "pin";
  if (ctx.stop && e.key === "g") return "graph";
  if (ctx.stop && e.key === "m") return "menu";
  if (e.key === "v") return "views";
  if (e.key === "[") return "prevView";
  if (e.key === "]") return "nextView";
  if (e.key === "f") return "filter";
  if (e.key >= "1" && e.key <= "9") return "pickView";
  if (e.key === "n") return "next";
  if (e.key === "d") return "looksDone";
  return e.key === "t" ? "triage" : null;
}

/** A place of the key list: a group of keys that act there. */
export type KeyPlace = "page" | "row" | "header" | "triage" | "find" | "graph" | "upNext" | "app";

/** The place the user is in when the key list opens: an open Find or PR graph, else Triage, else the focused stop. */
export function keyPlace(at: { overlay: KeyContext["overlay"]; triage: boolean; stop: KeyContext["stop"] }): KeyPlace {
  if (at.overlay === "find" || at.overlay === "graph") return at.overlay;
  if (at.triage) return "triage";
  return at.stop === "thread" ? "row" : at.stop === "header" ? "header" : "page";
}

export type GraphKeyContext = {
  /** Focus is in an input, a textarea or a contenteditable element. */
  field: boolean;
  /** The scope picker or the sort menu is open. */
  menu: boolean;
  /** A PR card has focus. */
  card: boolean;
};

export type GraphAction =
  | "next"
  | "prev"
  | "base"
  | "child"
  | "open"
  | "pr"
  | "nextAnomaly"
  | "prevAnomaly"
  | "scope"
  | "refresh";

/** The action of a key press in the PR graph modal, or null when the modal does nothing. */
export function graphKey(e: KeyEvent, ctx: GraphKeyContext): GraphAction | null {
  /** Shift with `a`, so Caps Lock alone does not move back. */
  const prevAnomaly = e.shiftKey && e.key.toLowerCase() === "a";
  if (!prevAnomaly && e.shiftKey) return null;
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return null;
  if (ctx.field || ctx.menu) return null;
  /** Moves repeat; the arrows move only from a card, else the canvas scrolls. */
  if (e.key === "j" || (ctx.card && e.key === "ArrowDown")) return "next";
  if (e.key === "k" || (ctx.card && e.key === "ArrowUp")) return "prev";
  if (ctx.card && (e.key === "h" || e.key === "ArrowLeft")) return "base";
  if (ctx.card && (e.key === "l" || e.key === "ArrowRight")) return "child";
  if (e.repeat) return null;
  if (prevAnomaly) return "prevAnomaly";
  if (e.key === "a") return "nextAnomaly";
  if (ctx.card && e.key === "Enter") return "open";
  if (ctx.card && e.key === "p") return "pr";
  if (e.key === "s") return "scope";
  return e.key === "r" ? "refresh" : null;
}

/** The Find action of an Enter press on a thread result, or null to leave it to cmdk, which opens the thread. */
export function findEnter(
  e: KeyEvent,
  o: { mac: boolean; enterShows: boolean; canShow: boolean },
): "open" | "show" | null {
  if (e.key !== "Enter") return null;
  if (e.shiftKey) return o.canShow ? "show" : null;
  if (o.enterShows && (o.mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey)) return "open";
  return o.enterShows && o.canShow ? "show" : null;
}
