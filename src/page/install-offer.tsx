/** The install offer of the repo workflows: rows in Settings, the empty state of Find and the restart toast. */
import { Check, Download, Loader2, Workflow as WorkflowIcon, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import type { InstallState } from "../shared/workflows-install.ts";
import { IconState } from "./icon-state.tsx";
import { Row } from "./settings-ui.tsx";

const LABS = "Turn on Workflows in T3 Code: Settings → Labs";
const DISMISSED = "workflows-restart-dismissed";

/** The offer has nothing to say when the app cannot install. */
export const offerShown = (install: InstallState | null | undefined): install is InstallState =>
  !!install && install.kind !== "unavailable";

type Run = { phase: "idle" | "installing" | "failed" | "done"; error?: string; written?: number };

/** The click state of the Install button. The install state itself comes from the snapshot. */
function useInstall() {
  const [run, setRun] = useState<Run>({ phase: "idle" });
  const go = async () => {
    setRun({ phase: "installing" });
    try {
      const r = await fetch("/workflows/install", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = (await r.json().catch(() => null)) as { error?: string; written?: string[] } | null;
      setRun(
        r.ok
          ? { phase: "done", written: body?.written?.length ?? 0 }
          : { phase: "failed", error: body?.error ?? `HTTP ${r.status}` },
      );
    } catch {
      setRun({ phase: "failed", error: "The server did not answer." });
    }
  };
  return { run, go };
}

function InstallButton({ run, go }: { run: Run; go: () => void }) {
  return run.phase === "installing" ? (
    <Button size="sm" disabled>
      <Loader2 className="animate-spin" /> Installing
    </Button>
  ) : (
    <Button size="sm" onClick={go}>
      <Download /> {run.phase === "failed" ? "Try again" : "Install"}
    </Button>
  );
}

/** Brings T3 Code to the front: the system opens `t3code://` and T3 ignores a link with no path. */
function OpenT3Button() {
  return (
    <Button asChild size="sm" variant="outline">
      <a href="t3code://">Open T3 Code</a>
    </Button>
  );
}

/** The first rows of Settings › Workflows. */
export function InstallRows({
  install,
  enabled,
}: {
  install: InstallState | null | undefined;
  enabled: boolean | null | undefined;
}) {
  const { run, go } = useInstall();
  if (!offerShown(install)) return null;
  const kept = install.kind === "bundle" ? install.kept.map((l) => l.replace(/^kept /, "")).join(", ") : "";
  return (
    <>
      <Row
        label="Repo workflows"
        hint={
          install.kind === "checkout" ? (
            <code className="text-[11px]">{install.path}</code>
          ) : run.phase === "failed" ? (
            <span className="text-destructive">{run.error}</span>
          ) : install.kind === "bundle" ? (
            kept ? (
              `Kept ${kept}`
            ) : (
              "Installed"
            )
          ) : (
            "Not installed"
          )
        }
      >
        {install.kind === "none" ? (
          <InstallButton run={run} go={() => void go()} />
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs whitespace-nowrap text-status-done-fg">
            <Check className="size-3.5" />
            {install.kind === "bundle" ? `${install.count} installed` : "From checkout"}
          </span>
        )}
      </Row>
      {enabled === false && (
        <Row label="Workflows are off" hint={LABS}>
          <OpenT3Button />
        </Row>
      )}
    </>
  );
}

/** The empty state of the `>` mode of Find. `text` is the text to show with no install offer. */
export function InstallFind({
  install,
  enabled,
  text,
}: {
  install: InstallState | null | undefined;
  enabled: boolean | null | undefined;
  text: string;
}) {
  const { run, go } = useInstall();
  const icon = <WorkflowIcon className="size-6" aria-hidden />;
  if (!offerShown(install) || install.kind === "checkout") return <IconState icon={icon}>{text}</IconState>;
  if (run.phase === "done") {
    const n = run.written ?? 0;
    return (
      <IconState icon={<Check className="size-6 text-status-done-fg" aria-hidden />}>
        <span className="text-status-done-fg">
          Installed {n} workflow{n === 1 ? "" : "s"}. T3 lists them in a moment.
        </span>
      </IconState>
    );
  }
  const off = enabled === false;
  return (
    <IconState
      icon={icon}
      action={
        (install.kind === "none" || off) && (
          <div className="flex gap-2">
            {install.kind === "none" && <InstallButton run={run} go={() => void go()} />}
            {off && <OpenT3Button />}
          </div>
        )
      }
    >
      <span>{text}</span>
      {run.phase === "failed" && <span className="text-xs text-destructive">{run.error}</span>}
    </IconState>
  );
}

/** Shows once per app version, after a start updated the install. It stays until dismissed. */
export function RestartToast({ install }: { install: InstallState | null | undefined }) {
  const updated = install?.kind === "bundle" ? install.updated : null;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISSED);
    } catch {
      return null;
    }
  });
  if (!updated || dismissed === updated) return null;
  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm shadow-md"
    >
      <span>Restart T3 Code to load the updated workflows.</span>
      <Button
        variant="ghost"
        size="xs"
        aria-label="Dismiss"
        onClick={() => {
          try {
            localStorage.setItem(DISMISSED, updated);
          } catch {
            /** Without storage the toast returns on the next load. */
          }
          setDismissed(updated);
        }}
      >
        <X />
      </Button>
    </div>
  );
}
