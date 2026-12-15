import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

import { installWorkflows, SUB, WORKFLOW_FILE } from "../../scripts/install-workflows.ts";
import type { InstallState } from "../shared/workflows-install.ts";

export type InstallResult = { written: string[]; kept: string[] } | { error: string };

/** The T3 workflows folder: `T3CODE_WORKFLOWS`, as in `bun run workflows:install`, else `~/.t3/workflows`. */
export const workflowsDir = (env: Record<string, string | undefined>): string =>
  env.T3CODE_WORKFLOWS ?? join(homedir(), ".t3", "workflows");

const BUNDLE_LINK =
  process.platform === "win32" ? /\\resources\\workflows$/i : /\.app\/Contents\/Resources\/workflows$/;

/** The workflow files at the top of `dir`, by name. Empty when `dir` cannot be read. */
function topFiles(dir: string): Map<string, string> {
  const files = new Map<string, string>();
  try {
    for (const f of readdirSync(dir).toSorted()) {
      const path = join(dir, f);
      if (WORKFLOW_FILE.test(f) && lstatSync(path).isFile()) files.set(f, readFileSync(path, "utf8"));
    }
  } catch {
    /** An unreadable folder has no files. */
  }
  return files;
}

/** The repo workflows in `target` that a top-level file of `dir` loads. A dead link counts 0. */
function loaded(target: string, dir: string): number {
  const texts = [...topFiles(dir).values()];
  try {
    return readdirSync(target).filter((n) => WORKFLOW_FILE.test(n) && texts.some((t) => t.includes(`./${SUB}/${n}`)))
      .length;
  } catch {
    return 0;
  }
}

/**
 * Reads the install of `dir`. `resources` is the folder of the packaged server, which holds `workflows/`.
 * It reads the link text and never follows it: the link of an old bundle is often dead.
 */
export function readInstall(resources: string, dir: string): InstallState {
  if (!existsSync(join(resources, "workflows"))) return { kind: "unavailable", reason: "not-packaged" };
  if (resources.includes("/AppTranslocation/")) return { kind: "unavailable", reason: "translocated" };
  let target: string;
  try {
    const link = join(dir, SUB);
    if (!lstatSync(link).isSymbolicLink()) return { kind: "none" };
    target = resolve(dir, readlinkSync(link));
  } catch {
    return { kind: "none" };
  }
  return BUNDLE_LINK.test(target)
    ? { kind: "bundle", count: loaded(target, dir), kept: [], updated: null }
    : { kind: "checkout", path: target };
}

/** The 409 sentence for a state that blocks the install, else null. */
export function refusal(state: InstallState): string | null {
  if (state.kind === "checkout") return `Installed from ${state.path}. Run \`bun run workflows:install\` to change it.`;
  if (state.kind !== "unavailable") return null;
  return state.reason === "translocated"
    ? "Move T3 Thread Tree to Applications, then open it again."
    : "Install works only in the desktop app.";
}

/**
 * Installs the bundled workflows. `kept` holds the user's own files and the importer lines: the `up to date:` lines
 * are dropped. `written` names the entry files that did not exist before.
 */
export function install(resources: string, dir: string): InstallResult {
  const refused = refusal(readInstall(resources, dir));
  if (refused) return { error: refused };
  const before = topFiles(dir);
  try {
    const kept = installWorkflows(resources, dir).filter((l) => !l.startsWith("up to date: "));
    return { written: [...topFiles(dir).keys()].filter((f) => !before.has(f)), kept };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * The refresh at a server start. It runs only for a `bundle` install, and stores `version`.
 * `updated` is `version` when the stored version was another one, else null. Throws the install error.
 */
export function startRefresh(o: { resources: string; dir: string; versionFile: string; version: string }) {
  if (readInstall(o.resources, o.dir).kind !== "bundle") return { updated: null, kept: [] };
  const done = install(o.resources, o.dir);
  if ("error" in done) throw new Error(done.error);
  let stored: string | null = null;
  try {
    stored = readFileSync(o.versionFile, "utf8").trim();
  } catch {
    /** No stored version: the install counts as updated. */
  }
  storeVersion(o.versionFile, o.version);
  return { updated: stored === o.version ? null : o.version, kept: done.kept };
}

/** Stores the app version of the last install. */
const storeVersion = (file: string, version: string) => writeFileSync(file, version);

/**
 * `POST /workflows/install`: `run` installs. 200 `{ written, kept }`, or 409 `{ error }`.
 * JSON only, like the other POST routes. A success stores `version` in `versionFile`; a failed store is logged.
 */
export function installRoutes(o: {
  run: () => InstallResult;
  versionFile?: string;
  version?: string;
  log: (message: string) => void;
}) {
  return {
    "/workflows/install": {
      POST: (req: Request) => {
        if (!req.headers.get("content-type")?.startsWith("application/json"))
          return new Response(null, { status: 415 });
        const r = o.run();
        if ("error" in r) return Response.json({ error: r.error }, { status: 409 });
        if (o.versionFile && o.version) {
          try {
            storeVersion(o.versionFile, o.version);
          } catch (e) {
            o.log(`could not store the workflows version: ${e instanceof Error ? e.message : String(e)}`);
          }
        }
        return Response.json(r);
      },
    },
  };
}
