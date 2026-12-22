/** Response types of the `/t3/*` send routes. */
export type CliStatus = { available: boolean; path: string };

export const DELIVERIES = ["started", "queued", "steered", "restarted", "answered"] as const;

export type Delivery = (typeof DELIVERIES)[number];

export type SendOk = { delivery: Delivery };

/** `href` opens the thread in T3 Code. */
export type StartOk = { threadId: string; href?: string };

/** One project of `GET /t3/projects`. `own` marks the project of this app. */
export type ProjectChoice = { id: string; label: string; own: boolean };

export type WorkflowStartOk = { runId: string };

export type SendError = { error: string; exitCode: number | null; stderrTail: string };

/** One stored value of `GET /t3/workflows/settings`. */
export type StoreValue = { key: string; value: unknown };
