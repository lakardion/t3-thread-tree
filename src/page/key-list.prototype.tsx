/**
 * PROTOTYPE, throwaway. Three variants of the `?` key list, switched with `?variant=A|B|C`
 * on the main page. The key sets are the ones the keyboard navigation map decided.
 */
import { Fragment, useEffect, useState } from "react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

type Ctx = "page" | "row" | "header" | "triage" | "find" | "graph" | "upnext" | "app";
type Act = "Move" | "Open" | "Act" | "Views" | "Window";
type K = { keys: string; does: string; ctx: Ctx; act: Act };

const CTX: Record<Ctx, string> = {
  page: "Page",
  row: "Focused row",
  header: "Focused header",
  triage: "Triage",
  find: "Find",
  graph: "PR graph",
  upnext: "Up next window",
  app: "Desktop app",
};

const ALL: K[] = [
  { keys: "j k", does: "Move between rows", ctx: "page", act: "Move" },
  { keys: "n", does: "Open next", ctx: "page", act: "Open" },
  { keys: "t", does: "Triage", ctx: "page", act: "Views" },
  { keys: "G", does: "PR graph, all projects", ctx: "page", act: "Views" },
  { keys: "⌘K", does: "Find", ctx: "page", act: "Views" },
  { keys: ",", does: "Settings", ctx: "page", act: "Views" },
  { keys: "d", does: "Looks done", ctx: "page", act: "Views" },
  { keys: "⌘Z", does: "Undo settle (while the toast shows)", ctx: "page", act: "Act" },
  { keys: "⌥ hold", does: "Show key hints", ctx: "page", act: "Views" },
  { keys: "?", does: "This key list", ctx: "page", act: "Views" },
  { keys: "↑ ↓", does: "Move", ctx: "row", act: "Move" },
  { keys: "↵", does: "Open in T3", ctx: "row", act: "Open" },
  { keys: "o", does: "Details", ctx: "row", act: "Views" },
  { keys: "l h", does: "Open, close details", ctx: "row", act: "Views" },
  { keys: "s", does: "Send", ctx: "row", act: "Act" },
  { keys: "p", does: "Pin", ctx: "row", act: "Act" },
  { keys: "e", does: "Settle (unsettle in Settled)", ctx: "row", act: "Act" },
  { keys: "↵ o", does: "Fold, unfold", ctx: "header", act: "Views" },
  { keys: "l h", does: "Unfold, fold", ctx: "header", act: "Views" },
  { keys: "p", does: "Pin", ctx: "header", act: "Act" },
  { keys: "g", does: "Group PR graph", ctx: "header", act: "Views" },
  { keys: "j →", does: "Skip", ctx: "triage", act: "Move" },
  { keys: "e", does: "Settle", ctx: "triage", act: "Act" },
  { keys: "z", does: "Snooze", ctx: "triage", act: "Act" },
  { keys: "o", does: "Open in T3", ctx: "triage", act: "Open" },
  { keys: "r", does: "Reply", ctx: "triage", act: "Act" },
  { keys: "1–9", does: "Pick a chip", ctx: "triage", act: "Act" },
  { keys: "space", does: "Show last message", ctx: "triage", act: "Views" },
  { keys: "⌘↵", does: "Send", ctx: "triage", act: "Act" },
  { keys: "esc t", does: "Close", ctx: "triage", act: "Window" },
  { keys: "↑ ↓", does: "Move", ctx: "find", act: "Move" },
  { keys: "↵", does: "Open", ctx: "find", act: "Open" },
  { keys: "⇧↵", does: "Show in tree", ctx: "find", act: "Open" },
  { keys: "esc", does: "Close", ctx: "find", act: "Window" },
  { keys: "j k ↓ ↑", does: "Move between cards", ctx: "graph", act: "Move" },
  { keys: "h l ← →", does: "Base, child", ctx: "graph", act: "Move" },
  { keys: "a A", does: "Next, previous anomaly", ctx: "graph", act: "Move" },
  { keys: "↵", does: "Open thread", ctx: "graph", act: "Open" },
  { keys: "p", does: "Open PR", ctx: "graph", act: "Open" },
  { keys: "s", does: "Scope", ctx: "graph", act: "Views" },
  { keys: "r", does: "Refresh", ctx: "graph", act: "Act" },
  { keys: "esc", does: "Close", ctx: "graph", act: "Window" },
  { keys: "j k ↑ ↓", does: "Move", ctx: "upnext", act: "Move" },
  { keys: "↵ space", does: "Open", ctx: "upnext", act: "Open" },
  { keys: "n", does: "Open next", ctx: "upnext", act: "Open" },
  { keys: "esc", does: "Hide", ctx: "upnext", act: "Window" },
  { keys: "⌥⌘U", does: "Show, focus, hide Up next", ctx: "app", act: "Window" },
  { keys: "⌘W", does: "Close window", ctx: "app", act: "Window" },
  { keys: "⌘,", does: "Settings", ctx: "app", act: "Window" },
];

const ORDER = Object.keys(CTX) as Ctx[];
const VARIANTS = ["A", "B", "C"] as const;
type V = (typeof VARIANTS)[number];
const NAMES: Record<V, string> = { A: "Dialog by place", B: "Side panel, here first", C: "Search by action" };

const variant = (): V => {
  const v = new URLSearchParams(location.search).get("variant");
  return VARIANTS.includes(v as V) ? (v as V) : "A";
};

/** The place the user is in, read from focus and open overlays. */
const detect = (): Ctx => {
  if (document.querySelector("[data-find]")) return "find";
  const a = document.activeElement;
  if (a?.matches("[data-stop]")) return a.closest(".thread-row") ? "row" : "header";
  return "page";
};

const KeyRow = ({ k, dim }: { k: K; dim?: boolean }) => (
  <>
    <dt className={cn("flex gap-1", dim && "opacity-50")}>
      {k.keys.split(" ").map((x) => (
        <Kbd key={x} size="sm">{x}</Kbd>
      ))}
    </dt>
    <dd className={cn("m-0 text-muted-foreground", dim && "opacity-50")}>{k.does}</dd>
  </>
);

const Group = ({ ctx, here }: { ctx: Ctx; here?: boolean }) => (
  <section className={cn("break-inside-avoid rounded-md p-2", here && "bg-accent/60 ring-1 ring-ring/30")}>
    <h3 className="m-0 mb-1.5 flex items-center gap-2 text-xs font-semibold">
      {CTX[ctx]}
      {here && <span className="rounded bg-primary px-1.5 text-[10px] text-primary-foreground">Here</span>}
    </h3>
    <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 text-xs">
      {ALL.filter((k) => k.ctx === ctx).map((k) => (
        <KeyRow key={k.keys + k.does} k={k} />
      ))}
    </dl>
  </section>
);

/** A: a dialog with every place, the current one first, in columns; full screen at phone width. */
const VariantA = ({ here, onClose }: { here: Ctx; onClose: () => void }) => (
  <Dialog open onOpenChange={(o) => !o && onClose()}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl max-[720px]:top-0 max-[720px]:left-0 max-[720px]:h-dvh max-[720px]:max-h-none max-[720px]:max-w-none! max-[720px]:translate-x-0 max-[720px]:translate-y-0 max-[720px]:rounded-none">
      <DialogTitle className="text-base">Keys</DialogTitle>
      <DialogDescription className="-mt-3 text-xs">Every key, by place. Where you are comes first.</DialogDescription>
      <div className="columns-1 gap-3 space-y-1 sm:columns-2 lg:columns-3">
        {[here, ...ORDER.filter((c) => c !== here)].map((c) => (
          <Group key={c} ctx={c} here={c === here} />
        ))}
      </div>
    </DialogContent>
  </Dialog>
);

/** B: a non-modal side panel. The current place shows open; the others are folds. Bottom sheet at phone width. */
const VariantB = ({ here, onClose }: { here: Ctx; onClose: () => void }) => {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <aside
      aria-label="Keys"
      className="fixed top-0 right-0 z-40 flex h-dvh w-[340px] flex-col border-l bg-background shadow-xl max-[720px]:top-auto max-[720px]:bottom-0 max-[720px]:h-[70dvh] max-[720px]:w-full max-[720px]:rounded-t-xl max-[720px]:border-t max-[720px]:border-l-0"
    >
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="m-0 text-sm font-semibold">Keys</h2>
        <button className="text-xs text-muted-foreground" onClick={onClose}>
          <Kbd>esc</Kbd> Close
        </button>
      </div>
      <div className="grid content-start gap-2 overflow-y-auto p-3">
        <Group ctx={here} here />
        {here !== "page" && <Group ctx="page" />}
        {ORDER.filter((c) => c !== here && c !== "page").map((c) => (
          <details key={c} className="rounded-md px-2 py-1 text-xs">
            <summary className="cursor-pointer font-semibold">
              {CTX[c]} <span className="font-normal text-muted-foreground">· {ALL.filter((k) => k.ctx === c).length}</span>
            </summary>
            <div className="pt-1.5">
              <Group ctx={c} />
            </div>
          </details>
        ))}
      </div>
    </aside>
  );
};

/** C: a search dialog grouped by action. Each key names its place; keys outside the current place are dimmed. */
const VariantC = ({ here, onClose }: { here: Ctx; onClose: () => void }) => {
  const [q, setQ] = useState("");
  const hit = (k: K) => !q || `${k.keys} ${k.does} ${CTX[k.ctx]}`.toLowerCase().includes(q.toLowerCase());
  const acts: Act[] = ["Move", "Open", "Act", "Views", "Window"];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="top-[12%] max-h-[80dvh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl max-[720px]:top-0 max-[720px]:left-0 max-[720px]:h-dvh max-[720px]:max-h-none max-[720px]:max-w-none! max-[720px]:translate-x-0 max-[720px]:rounded-none">
        <DialogTitle className="sr-only">Keys</DialogTitle>
        <div className="border-b p-2">
          <Input autoFocus placeholder="Find a key or an action" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="overflow-y-auto p-3">
          {acts.map((a) => {
            const ks = ALL.filter((k) => k.act === a && hit(k)).sort(
              (x, y) => Number(y.ctx === here || y.ctx === "page") - Number(x.ctx === here || x.ctx === "page"),
            );
            if (!ks.length) return null;
            return (
              <section key={a} className="mb-3">
                <h3 className="m-0 mb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{a}</h3>
                <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-xs">
                  {ks.map((k) => {
                    const dim = !q && k.ctx !== here && k.ctx !== "page";
                    return (
                      <Fragment key={k.ctx + k.keys + k.does}>
                        <KeyRow k={k} dim={dim} />
                        <span
                          className={cn(
                            "justify-self-end rounded border px-1.5 text-[10px] text-muted-foreground",
                            k.ctx === here && "border-primary text-foreground",
                            dim && "opacity-50",
                          )}
                        >
                          {CTX[k.ctx]}
                        </span>
                      </Fragment>
                    );
                  })}
                </dl>
              </section>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
};

const OPEN = "key-list-open";

/** The Settings › Keys fold per variant: A and C swap it for a link to the list, B keeps it. */
export const KeysFoldProto = ({ fallback }: { fallback: React.ReactNode }) =>
  variant() === "B" ? (
    fallback
  ) : (
    <button
      className="text-xs underline underline-offset-2"
      onClick={() => dispatchEvent(new CustomEvent(OPEN, { detail: "page" }))}
    >
      Show all keys <Kbd>?</Kbd>
    </button>
  );

/** Mounts the `?` key, the open variant and the switcher bar. */
export const KeyListProto = () => {
  const [v, setV] = useState<V>(variant);
  const [here, setHere] = useState<Ctx | null>(null);
  const [pretend, setPretend] = useState<Ctx | "auto">("auto");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const field = (e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]");
      if (e.key === "?" && !field && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setHere((h) => (h ? null : pretend === "auto" ? detect() : pretend));
      }
      if (field || e.metaKey || e.ctrlKey) return;
      const i = VARIANTS.indexOf(variant());
      if (e.key === "[" || e.key === "]") {
        const next = VARIANTS[(i + (e.key === "]" ? 1 : VARIANTS.length - 1)) % VARIANTS.length];
        const u = new URL(location.href);
        u.searchParams.set("variant", next);
        history.replaceState(null, "", u);
        setV(next);
      }
    };
    const onOpen = (e: Event) => setHere((e as CustomEvent<Ctx>).detail);
    addEventListener("keydown", onKey, true);
    addEventListener(OPEN, onOpen);
    return () => {
      removeEventListener("keydown", onKey, true);
      removeEventListener(OPEN, onOpen);
    };
  }, [pretend]);
  const close = () => setHere(null);
  const step = (d: number) => {
    const next = VARIANTS[(VARIANTS.indexOf(v) + d + VARIANTS.length) % VARIANTS.length];
    const u = new URL(location.href);
    u.searchParams.set("variant", next);
    history.replaceState(null, "", u);
    setV(next);
  };
  return (
    <>
      {here && v === "A" && <VariantA here={here} onClose={close} />}
      {here && v === "B" && <VariantB here={here} onClose={close} />}
      {here && v === "C" && <VariantC here={here} onClose={close} />}
      <div className="fixed bottom-3 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-black px-3 py-1.5 text-xs text-white shadow-lg">
        <button onClick={() => step(-1)}>◀</button>
        <span>
          {v} ({NAMES[v]})
        </span>
        <button onClick={() => step(1)}>▶</button>
        <span className="opacity-60">[ ] · ? opens · place:</span>
        <select
          className="rounded bg-white/10 px-1"
          value={pretend}
          onChange={(e) => setPretend(e.target.value as Ctx | "auto")}
        >
          <option value="auto">auto ({here ? CTX[here] : "focus"})</option>
          {ORDER.map((c) => (
            <option key={c} value={c}>
              {CTX[c]}
            </option>
          ))}
        </select>
      </div>
    </>
  );
};
