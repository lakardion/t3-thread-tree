import type { SendError, SendOk, StartOk, WorkflowStartOk } from "../shared/send.ts";
import { BUSY, isIn } from "../shared/status.ts";
import type { ThreadNode } from "../shared/tree.ts";
import type { SavedView } from "../shared/views.ts";

/** Whether a sent message waits for the thread's next turn. T3 starts a message at once on a thread that waits on its background work. */
export const isBusy = (t: Pick<ThreadNode, "status" | "phrase">) =>
  isIn(BUSY, t.status) && t.phrase !== "Background work";

export type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; err: SendError };

async function post<T extends object = object>(path: string, body: object): Promise<Result<T>> {
  let r: Response;
  try {
    r = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, err: { error: "The server did not answer.", exitCode: null, stderrTail: "" } };
  }
  if (r.ok) return { ok: true, ...((await r.json().catch(() => ({}))) as T) };
  try {
    return { ok: false, err: (await r.json()) as SendError };
  } catch {
    return { ok: false, err: { error: `HTTP ${r.status}`, exitCode: null, stderrTail: "" } };
  }
}

export const postSend = (threadId: string, message: string) => post<SendOk>("/t3/send", { threadId, message });

export const postStart = (projectId: string, title: string, message: string) =>
  post<StartOk>("/t3/start", { projectId, title, message });

export const postSettle = (threadId: string, settled: boolean) => post("/t3/settle", { threadId, settled });

export const postSnooze = (threadId: string, snoozedUntil: string) => post("/t3/snooze", { threadId, snoozedUntil });

export const postAnswer = (runId: string, name: string, choice: string, reason: string) =>
  post("/t3/workflows/answer", { runId, name, choice, reason });

export const postResume = (runId: string) => post("/t3/workflows/resume", { runId });

/** A 202 (T3 has not confirmed yet) is `ok`: the next snapshot settles it. */
export const postCancel = (runId: string) => post("/t3/workflows/cancel", { runId });

export const postWorkflowStart = (workflow: string, input: object, key: string) =>
  post<WorkflowStartOk>("/t3/workflows/start", { workflow, input, key });

/** `value` null deletes the key. */
export const postSetting = (key: string, value: string | number | boolean | null) =>
  post("/t3/workflows/settings", { key, value });

/** The saved views, or null when the request fails. */
export async function fetchViews(): Promise<SavedView[] | null> {
  try {
    const r = await fetch("/views");
    return r.ok ? ((await r.json()) as { views: SavedView[] }).views : null;
  } catch {
    return null;
  }
}

/** Replaces the whole saved list. */
export const postViews = (views: SavedView[]) => post("/views", { views });
