/** The menu that a right-click opens, at the pointer or below a chip, and the items of the Chip menus. */
import { Brackets, ExternalLink, GitBranch, Hash, Layers, Link2, List } from "lucide-react";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import type { PrNode } from "../shared/tree.ts";
import { mdLink, prList, prMarkdown } from "./copy-text.ts";
import { menuOpeners } from "./opener-focus.ts";
import { mainStop } from "./row-menu.ts";
import {
  focusNext,
  MENU_WIDTH,
  MenuClose,
  MenuItem,
  PointerMenu,
  StartItem,
  type MenuSpec,
  type PointerMenuApi,
} from "./row-menu.tsx";
import { prOf } from "./workflow-start.ts";

/** True when the selected text covers a part of `el`. */
const inSelection = (el: Node) => {
  const s = getSelection();
  return !!s && !s.isCollapsed && s.containsNode(el, true);
};

/** The element that takes focus when the menu of `el` closes: `el`, the first control in it, or the stop of its row. */
const focusOf = (el: Element): HTMLElement | null =>
  (el.matches("a[href], button, [tabindex]") ? (el as HTMLElement) : null) ??
  el.querySelector<HTMLElement>("a[href], button") ??
  mainStop(el);

/** A short message for 2 s. */
function CopyToast({ text, onClose }: { text: string; onClose: () => void }) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const timer = setTimeout(() => closeRef.current(), 2000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm shadow-md"
    >
      {text}
    </div>
  );
}

/** `x` and `y` are the pointer. `chip` is the box that the menu opens below, or null to open at the pointer. */
type Opened = MenuSpec & { x: number; y: number; chip: DOMRect | null; from: HTMLElement | null };

/** A menu that is open from its mount, at a point or below a chip. Mount a new one for each open: a new menu must not share the close state of the last one. */
function MenuAt({ x, y, chip, label, items, from }: Opened) {
  const [open, setOpen] = useState(true);
  const closedBy = useRef<"tab" | "tab-back" | "outside" | "other">("other");
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      {createPortal(
        <DropdownMenuTrigger asChild>
          <span
            ref={(el) => {
              if (el && from) menuOpeners.set(el, from);
            }}
            aria-label={label}
            tabIndex={-1}
            className="pointer-events-none fixed"
            style={{ left: chip?.x ?? x, top: chip?.y ?? y, width: chip?.width ?? 0, height: chip?.height ?? 0 }}
          />
        </DropdownMenuTrigger>,
        document.body,
      )}
      <DropdownMenuContent
        align="start"
        sideOffset={chip ? 4 : 2}
        collisionPadding={16}
        loop
        className={MENU_WIDTH}
        onContextMenu={(e) => e.preventDefault()}
        /** Radix picks an item on the release of a press that began outside, and the slide-in can put one under a still pointer. */
        onPointerUpCapture={(e) => {
          if (Math.hypot(e.clientX - x, e.clientY - y) < 6) e.stopPropagation();
        }}
        onInteractOutside={() => (closedBy.current = "outside")}
        onKeyDown={(e) => {
          if (e.key !== "Tab") return;
          e.preventDefault();
          closedBy.current = e.shiftKey ? "tab-back" : "tab";
          setOpen(false);
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          const by = closedBy.current;
          if (by === "outside" || !from) return;
          if (by === "other" || !focusNext(from, by === "tab-back")) from.focus();
        }}
      >
        <MenuClose value={() => setOpen(false)}>{items}</MenuClose>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Gives `PointerMenu` to `children`: one menu for right-clicks and the copy toast. The items render here, so mount it
 * inside the contexts that they read. Both render in a portal: a list holds only rows, and a `fixed` element in a
 * transformed dialog is placed from the dialog.
 */
export function PointerMenus({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<(Opened & { seq: number }) | null>(null);
  const [toast, setToast] = useState<{ seq: number; text: string } | null>(null);
  const seq = useRef(0);
  /** Whether the last press was on selected text. macOS selects the word under the pointer before `contextmenu`. */
  const onSelected = useRef(false);
  useEffect(() => {
    const press = (e: PointerEvent) => {
      onSelected.current = e.target instanceof Node && inSelection(e.target);
    };
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, []);
  const [api] = useState<PointerMenuApi>(() => ({
    open: (e, spec, from) => {
      if (onSelected.current) return;
      e.preventDefault();
      if (inSelection(e.target as Node)) getSelection()?.removeAllRanges();
      setMenu({
        ...spec,
        seq: ++seq.current,
        x: e.clientX,
        y: e.clientY,
        chip: from === undefined ? e.currentTarget.getBoundingClientRect() : null,
        from: from ?? focusOf(e.currentTarget),
      });
    },
    copy: async (text, said) => {
      let done = true;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        done = false;
      }
      setToast({ seq: ++seq.current, text: done ? `Copied ${said}` : "Could not copy" });
    },
  }));
  return (
    <PointerMenu value={api}>
      {children}
      {menu && <MenuAt key={menu.seq} {...menu} />}
      {toast &&
        createPortal(<CopyToast key={toast.seq} text={toast.text} onClose={() => setToast(null)} />, document.body)}
    </PointerMenu>
  );
}

const openUrl = (url: string) => window.open(url, "_blank", "noopener,noreferrer");

function PrItems({ p, project }: { p: PrNode; project?: string }) {
  const { copy } = useContext(PointerMenu);
  const { head } = p;
  const pr = prOf(p);
  return (
    <>
      <MenuItem icon={<ExternalLink />} label="Open PR" onPick={() => openUrl(p.url)} />
      <MenuItem icon={<Link2 />} label="Copy link" onPick={() => copy(p.url, "link")} />
      <MenuItem icon={<Hash />} label="Copy PR number" onPick={() => copy(String(p.n), `#${p.n}`)} />
      {head && <MenuItem icon={<GitBranch />} label="Copy branch name" onPick={() => copy(head, "branch name")} />}
      <MenuItem icon={<Brackets />} label="Copy as Markdown" onPick={() => copy(prMarkdown(p), "Markdown link")} />
      {pr && <StartItem point={{ kind: "pr", pr }} project={project} />}
    </>
  );
}

function IssueItems({ issue, href }: { issue: string; href: string | null }) {
  const { copy } = useContext(PointerMenu);
  return (
    <>
      {href && (
        <>
          <MenuItem icon={<ExternalLink />} label="Open in Linear" onPick={() => openUrl(href)} />
          <MenuItem icon={<Link2 />} label="Copy link" onPick={() => copy(href, "link")} />
        </>
      )}
      <MenuItem icon={<Hash />} label="Copy issue key" onPick={() => copy(issue, issue)} />
      {href && (
        <MenuItem
          icon={<Brackets />}
          label="Copy as Markdown"
          onPick={() => copy(mdLink(issue, href), "Markdown link")}
        />
      )}
    </>
  );
}

function StackItems({ number, prs }: { number: number; prs: PrNode[] }) {
  const { copy } = useContext(PointerMenu);
  const list = prList(prs);
  return (
    <>
      <MenuItem icon={<Layers />} label="Copy stack number" onPick={() => copy(String(number), `stack #${number}`)} />
      {list && <MenuItem icon={<List />} label="Copy PR links" onPick={() => copy(list, "PR links")} />}
    </>
  );
}

/** The Chip menu of a PR. `project` is the path of its T3 project, for Start workflow. */
export const prMenu = (p: PrNode, project?: string): MenuSpec => ({
  label: `PR #${p.n} actions`,
  items: <PrItems p={p} project={project} />,
});

/** The Chip menu of an issue key. `href` is null when the key has no Linear link. */
export const issueMenu = (issue: string, href: string | null): MenuSpec => ({
  label: `${issue} actions`,
  items: <IssueItems issue={issue} href={href} />,
});

/** The Chip menu of a stack number. `prs` are the PRs of the stack that the chip names, bottom first. */
export const stackMenu = (number: number, prs: PrNode[]): MenuSpec => ({
  label: `PR stack #${number} actions`,
  items: <StackItems number={number} prs={prs} />,
});
