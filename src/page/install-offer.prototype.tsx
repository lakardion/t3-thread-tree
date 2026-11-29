/**
 * PROTOTYPE, throwaway. Three looks of the repo workflows install offer, in Settings → Workflows and Find (`>` mode).
 * Run `WF_LIST=none bun run demo`, open Settings or Find, then use the pill at the bottom right.
 * URL: `?variant=A|B|C&install=none|off|installing|bundle|checkout|failed|unavailable&toast=1`.
 */
import { ArrowLeft, ArrowRight, Check, CircleAlert, Download, FolderGit2, Loader2, X } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { cn } from "@/lib/utils";

import { IconState } from "./icon-state.tsx";
import { Fold, HINT, Row } from "./settings-ui.tsx";

const VARIANTS = { A: "Row", B: "Callout", C: "Fold + command" } as const;
type Variant = keyof typeof VARIANTS;
const STATES = ["none", "off", "installing", "bundle", "checkout", "failed", "unavailable"] as const;
type State = (typeof STATES)[number];

const COUNT = 5;
const CHECKOUT = "~/repos/t3-thread-tree/workflows";
const KEPT = ["review-pr.ts: your own file"];
const FAIL = "~/.t3/workflows/t3-thread-tree is a folder, not a link. Move it away, then try again.";
const LABS = "Turn on Workflows in T3 Code: Settings → Labs";

const listeners = new Set<() => void>();
const sub = (f: () => void) => (listeners.add(f), () => listeners.delete(f));
const params = () => new URLSearchParams(location.search);
const snap = () => location.search;
function setParam(key: string, value: string | null) {
  const p = params();
  if (value === null) p.delete(key);
  else p.set(key, value);
  history.replaceState(null, "", `?${p}`);
  for (const f of listeners) f();
}

function useProto() {
  useSyncExternalStore(sub, snap);
  const p = params();
  const variant = (p.get("variant") ?? "A") as Variant;
  const state = (p.get("install") ?? "none") as State;
  return { variant: variant in VARIANTS ? variant : "A", state: STATES.includes(state) ? state : "none" };
}

/** Fakes the route: "installing" for a moment, then the next snapshot says "bundle". */
function install() {
  setParam("install", "installing");
  setTimeout(() => setParam("install", "bundle"), 900);
}
/** Stands in for the desktop call that brings T3 Code to the front. */
const openT3 = () => console.info("prototype: bring T3 Code to the front");

/** The status words every variant shares. */
const status = (s: State) =>
  s === "bundle"
    ? `Installed (${COUNT} workflows)`
    : s === "checkout"
      ? "Installed from a checkout"
      : s === "installing"
        ? "Installing…"
        : s === "failed"
          ? "Install failed"
          : "Not installed";

const InstallButton = ({ s, size = "sm" }: { s: State; size?: "sm" | "xs" }) =>
  s === "installing" ? (
    <Button size={size} disabled>
      <Loader2 className="animate-spin" /> Installing
    </Button>
  ) : (
    <Button size={size} onClick={install}>
      <Download /> {s === "failed" ? "Try again" : "Install"}
    </Button>
  );

const OpenT3 = ({ size = "sm" }: { size?: "sm" | "xs" }) => (
  <Button size={size} variant="outline" onClick={openT3}>
    Open T3 Code
  </Button>
);

/** Settings → Workflows: one status line at the top of the group. */
export function InstallSettings() {
  const { variant, state: s } = useProto();
  if (s === "unavailable") return null;
  const offer = s === "none" || s === "off" || s === "installing" || s === "failed";

  if (variant === "A")
    return (
      <>
        <Row
          label="Repo workflows"
          hint={
            s === "checkout" ? (
              <code className="text-[11px]">{CHECKOUT}</code>
            ) : s === "failed" ? (
              <span className="text-destructive">{FAIL}</span>
            ) : s === "bundle" && KEPT.length ? (
              `Kept ${KEPT.join(", ")}`
            ) : (
              status(s)
            )
          }
        >
          {offer ? (
            <InstallButton s={s} />
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-status-done-fg">
              <Check className="size-3.5" /> {s === "checkout" ? "From checkout" : `${COUNT} installed`}
            </span>
          )}
        </Row>
        {s === "off" && (
          <Row label="Workflows are off" hint={LABS}>
            <OpenT3 />
          </Row>
        )}
      </>
    );

  if (variant === "B")
    return offer ? (
      <div className="grid gap-2 border-l-[3px] border-l-primary px-3 py-3">
        <div className="text-[13px] font-medium">Get the repo workflows</div>
        <p className={cn(HINT, "m-0")}>
          {COUNT} workflows for stacks, reviews and maps. One click links them into T3 Code. The app keeps them current.
        </p>
        {s === "off" && <p className={cn(HINT, "m-0 text-status-needs-input-fg")}>{LABS}.</p>}
        {s === "failed" && <p className={cn(HINT, "m-0 text-destructive")}>{FAIL}</p>}
        <div className="flex gap-2">
          <InstallButton s={s} />
          {s === "off" && <OpenT3 />}
        </div>
      </div>
    ) : (
      <p className={cn(HINT, "m-0 flex items-center gap-1.5 px-3 py-2.5")}>
        {s === "checkout" ? <FolderGit2 className="size-3.5" /> : <Check className="size-3.5 text-status-done-fg" />}
        {s === "checkout" ? (
          <>
            Repo workflows: installed from <code className="text-[11px]">{CHECKOUT}</code>
          </>
        ) : (
          `Repo workflows: ${COUNT} installed. Kept ${KEPT.join(", ")}.`
        )}
      </p>
    );

  return (
    <Fold
      label="Repo workflows"
      value={status(s)}
      tone={s === "bundle" || s === "checkout" ? "ok" : s === "failed" || s === "off" ? "warn" : "none"}
      defaultOpen={offer}
      action={offer ? <InstallButton s={s} size="xs" /> : undefined}
    >
      <div className={cn(HINT, "grid gap-1.5")}>
        {s === "checkout" && (
          <span>
            Links to <code className="text-[11px]">{CHECKOUT}</code>. Run <code>bun run workflows:install</code> to
            change it.
          </span>
        )}
        {s === "bundle" && <span>Linked to the app. The app keeps them current. Kept: {KEPT.join(", ")}.</span>}
        {offer && <span>{COUNT} workflows for stacks, reviews and maps, linked from the app.</span>}
        {s === "failed" && <span className="text-destructive">{FAIL}</span>}
        {s === "off" && (
          <span className="flex items-center justify-between gap-2 text-status-needs-input-fg">
            {LABS}. <OpenT3 size="xs" />
          </span>
        )}
      </div>
    </Fold>
  );
}

/** Find (`>` mode), "no workflow found" state only. `base` is the empty-state text. */
export function InstallFind({ base }: { base: string }) {
  const { variant, state: s } = useProto();
  const text = s === "off" ? `Workflows are off. ${LABS}.` : base;
  if (s === "unavailable" || s === "checkout")
    return <IconState icon={<Download className="size-6" aria-hidden />}>{text}</IconState>;
  const done = s === "bundle" && (
    <span className="inline-flex items-center gap-1 text-status-done-fg">
      <Check className="size-4" /> Installed {COUNT} workflows. T3 lists them in a moment.
    </span>
  );

  if (variant === "C")
    return (
      <>
        <p className="m-0 px-4 pt-4 pb-1 text-center text-sm text-muted-foreground">{done || text}</p>
        {s === "failed" && <p className="m-0 px-4 pb-1 text-center text-xs text-destructive">{FAIL}</p>}
        {s !== "bundle" && (
          <CommandGroup heading="Set up">
            <CommandItem
              value="proto:install"
              onSelect={install}
              disabled={s === "installing"}
              className="gap-2.5 py-2"
            >
              {s === "installing" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              <span className="text-[13px] font-medium">
                {s === "installing" ? "Installing the repo workflows…" : "Install the repo workflows"}
              </span>
              <span className="text-[11px] text-muted-foreground">· {COUNT} workflows</span>
            </CommandItem>
            {s === "off" && (
              <CommandItem value="proto:open-t3" onSelect={openT3} className="gap-2.5 py-2">
                <ArrowRight className="size-4" />
                <span className="text-[13px] font-medium">Open T3 Code to turn on Workflows</span>
              </CommandItem>
            )}
          </CommandGroup>
        )}
      </>
    );

  if (variant === "B")
    return (
      <div className="m-3 grid gap-2 rounded-lg border border-l-[3px] border-l-primary p-3 text-sm">
        {done || (
          <>
            <div className="font-medium">No workflows yet</div>
            <p className={cn(HINT, "m-0")}>
              Get {COUNT} repo workflows for stacks, reviews and maps. One click links them into T3 Code.
            </p>
            {s === "off" && <p className={cn(HINT, "m-0 text-status-needs-input-fg")}>{LABS}.</p>}
            {s === "failed" && <p className={cn(HINT, "m-0 text-destructive")}>{FAIL}</p>}
            <div className="flex gap-2">
              <InstallButton s={s} />
              {s === "off" && <OpenT3 />}
            </div>
          </>
        )}
      </div>
    );

  return (
    <IconState
      icon={<Download className="size-6" aria-hidden />}
      action={
        !done && (
          <div className="flex gap-2">
            <InstallButton s={s} />
            {s === "off" && <OpenT3 />}
          </div>
        )
      }
    >
      {done || (
        <>
          <span>{text}</span>
          {s === "failed" && <span className="text-xs text-destructive">{FAIL}</span>}
        </>
      )}
    </IconState>
  );
}

/** The restart toast, once per app update. Same shape as the settle toast. */
function RestartToast() {
  useSyncExternalStore(sub, snap);
  if (params().get("toast") !== "1") return null;
  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm shadow-md"
    >
      <span>Restart T3 Code to load the updated workflows.</span>
      <Button variant="ghost" size="xs" aria-label="Dismiss" onClick={() => setParam("toast", null)}>
        <X />
      </Button>
    </div>
  );
}

/** The floating prototype bar: variant arrows, install state, toast. Not part of the design. */
export function InstallProtoBar() {
  const { variant, state } = useProto();
  const keys = Object.keys(VARIANTS) as Variant[];
  const step = (d: number) => setParam("variant", keys[(keys.indexOf(variant) + d + keys.length) % keys.length]);
  return (
    <>
      <RestartToast />
      <div className="fixed right-4 bottom-4 z-[100] flex items-center gap-2 rounded-full bg-foreground px-3 py-1.5 text-xs text-background shadow-lg">
        <button type="button" onClick={() => step(-1)} aria-label="Previous variant">
          <ArrowLeft className="size-4" />
        </button>
        <span className="font-mono">
          {variant} ({VARIANTS[variant]})
        </span>
        <button type="button" onClick={() => step(1)} aria-label="Next variant">
          <ArrowRight className="size-4" />
        </button>
        <select
          className="rounded bg-background px-1 text-foreground"
          value={state}
          onChange={(e) => setParam("install", e.target.value)}
        >
          {STATES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button type="button" onClick={() => setParam("toast", params().get("toast") === "1" ? null : "1")}>
          <CircleAlert className="size-4" />
        </button>
      </div>
    </>
  );
}
