/**
 * A stub T3 for the real server: the `userdata` folder files, and a WebSocket server that speaks the shell stream
 * with seeded stress data. It answers `orchestration.subscribeShell` with a snapshot, then one `thread.updated`
 * item per `stressStep` every `pushMs`. A `pushMs` of 0 sends the snapshot only.
 */
import { Database } from "bun:sqlite";
import { join } from "node:path";

import { type StressConfig, stressData, stressStep } from "./stress.ts";

const TOKEN = "stress-token";

const SCHEMA = `
  CREATE TABLE orchestration_v2_projection_turn_items (
    thread_id TEXT, type TEXT, status TEXT, payload_json TEXT);
  CREATE TABLE orchestration_v2_projection_messages (
    thread_id TEXT, message_id TEXT, role TEXT, streaming INTEGER, created_at TEXT, payload_json TEXT);
  CREATE TABLE orchestration_v2_projection_threads (
    thread_id TEXT, title TEXT, project_id TEXT, created_at TEXT)`;

/** Per socket: the chunks wait here while the client has not acknowledged the previous one. */
type Link = { inflight: boolean; queued: unknown[] };

const frame = (requestId: string, values: unknown[]) => JSON.stringify({ _tag: "Chunk", requestId, values });

export async function startStubT3({ cfg, dir }: { cfg: StressConfig; dir: string }) {
  const state = stressData(cfg, Date.now());
  /** Step number to the time that step was made, in `performance.now()` ms. */
  const sentAt = new Map<number, number>();
  const links = new Set<Bun.ServerWebSocket<Link>>();
  let step = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const deliver = (ws: Bun.ServerWebSocket<Link>, items: unknown[]) => {
    const link = ws.data;
    if (link.inflight) link.queued.push(...items);
    else {
      link.inflight = true;
      ws.send(frame("1", items));
    }
  };

  const server = Bun.serve<Link>({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req, srv) {
      if (new URL(req.url).pathname !== "/ws") return new Response(null, { status: 404 });
      if (req.headers.get("authorization") !== `Bearer ${TOKEN}`) return new Response(null, { status: 401 });
      if (srv.upgrade(req, { data: { inflight: false, queued: [] } })) return undefined;
      return new Response("ok");
    },
    websocket: {
      open: (ws) => void links.add(ws),
      close: (ws) => void links.delete(ws),
      message(ws, raw) {
        const m: { _tag?: string; id?: string; tag?: string; requestId?: string } = JSON.parse(String(raw));
        if (m._tag === "Ack" && m.requestId === "1") {
          ws.data.inflight = false;
          const queued = ws.data.queued.splice(0);
          if (queued.length) deliver(ws, queued);
        } else if (m._tag === "Request" && m.tag === "orchestration.subscribeShell") {
          deliver(ws, [{ kind: "snapshot", snapshot: { threads: state.threads, projects: state.projects } }]);
          if (cfg.pushMs > 0) {
            timer ??= setInterval(() => {
              step++;
              sentAt.set(step, performance.now());
              const items = stressStep(state, step).map((thread) => ({
                kind: "thread.updated",
                thread: structuredClone(thread),
              }));
              for (const link of links) deliver(link, items);
            }, cfg.pushMs);
          }
        } else if (m._tag === "Request" && m.tag === "workflows.subscribe") {
          ws.send(frame("w", [{ runs: [], questions: [], workflows: [], definition: { revision: 1 } }]));
        } else if (m._tag === "Request") {
          ws.send(
            JSON.stringify({
              _tag: "Exit",
              requestId: m.id,
              exit: { _tag: "Failure", cause: [{ error: { message: "The stub does not answer this call." } }] },
            }),
          );
        }
      },
    },
  });

  const origin = `http://127.0.0.1:${server.port}`;
  await Bun.write(join(dir, "server-runtime.json"), JSON.stringify({ origin }));
  await Bun.write(join(dir, "environment-id"), "stress-environment\n");
  const db = new Database(join(dir, "statev2.sqlite"), { create: true });
  db.run(SCHEMA);
  db.close();

  return {
    origin,
    token: TOKEN,
    sentAt,
    stop() {
      clearInterval(timer);
      void server.stop(true);
    },
  };
}
