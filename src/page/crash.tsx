import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

import { CRASH_TEXT_MAX, type PageCrash } from "../shared/desktop.ts";

/** A page that fails in a loop must not fill the log. */
const MAX_REPORTS = 20;
let reports = 0;

function report(kind: PageCrash["kind"], error: unknown, componentStack = "") {
  if (reports++ >= MAX_REPORTS) return;
  const bridge = window.desktopBridge ?? window.upNextBridge;
  bridge?.logCrash({
    kind,
    error: errorText(error).slice(0, CRASH_TEXT_MAX),
    componentStack: componentStack.slice(0, CRASH_TEXT_MAX),
  });
}

/** The message and the stack. The stack of an `Error` in Chromium starts with the message; other engines leave it out. */
export function errorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const head = `${error.name}: ${error.message}`;
  if (!error.stack) return head;
  return error.stack.startsWith(head) ? error.stack : `${head}\n${error.stack}`;
}

/** Sends the errors that React does not see to the crash log. Call it once, before the first render. */
export function watchErrors() {
  /** An event with no `error` is a browser notice, such as the ResizeObserver loop notice. */
  window.addEventListener("error", (e) => e.error != null && report("error", e.error));
  window.addEventListener("unhandledrejection", (e) => report("rejection", e.reason));
}

type Crash = { error: unknown; componentStack: string };

/** Logs a render error and shows the crash screen. Without a boundary, React removes the page and leaves the window empty. */
export class CrashBoundary extends Component<{ children: ReactNode }, { crash: Crash | null }> {
  override state: { crash: Crash | null } = { crash: null };

  static getDerivedStateFromError(error: unknown) {
    return { crash: { error, componentStack: "" } };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    const componentStack = info.componentStack ?? "";
    report("react", error, componentStack);
    this.setState({ crash: { error, componentStack } });
  }

  override render() {
    const { crash } = this.state;
    return crash ? <CrashScreen {...crash} /> : this.props.children;
  }
}

function CrashScreen({ error, componentStack }: Crash) {
  const bridge = window.desktopBridge ?? window.upNextBridge;
  return (
    <main role="alert" className="mx-auto flex h-dvh max-w-3xl flex-col justify-center gap-4 p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">The page crashed</h1>
        <p className="text-sm text-muted-foreground">
          Your threads still run. Reload to continue.
          {bridge && " The error is in the crash log."}
        </p>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => location.reload()}>Reload</Button>
        {bridge && (
          <Button variant="outline" onClick={() => bridge.showCrashLog()}>
            Show crash log
          </Button>
        )}
      </div>
      <pre
        aria-label="Error details"
        className="min-h-0 overflow-auto rounded-lg border bg-card p-3 font-mono text-xs whitespace-pre-wrap select-text"
      >
        {errorText(error)}
        {componentStack && `\n\nComponent stack:${componentStack}`}
      </pre>
    </main>
  );
}
