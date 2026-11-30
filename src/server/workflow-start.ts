/** The pure parts of Start workflow: the field scan, the list for the page and the CLI error check. */
import { posix } from "node:path";

import {
  type Description,
  type Field,
  FIELDS,
  type Setting,
  type SettingType,
  type Workflow,
} from "../shared/workflow-start.ts";

/**
 * A file of `workflows.getDefinition`. `name` is its path in the T3 workflows folder. `imports` holds the source of
 * the local files it imports, for the settings scan.
 */
export type DefinitionFile = { name?: string; source: string; workflows: string[]; imports?: string };

const ENTRY_FILE = /^\/\*\*[^]*?\*\/\nexport \{ default \} from "\.\/t3-thread-tree\/([\w.-]+)";\n?$/;

/**
 * Replaces the source of an installed entry file (a one-line re-export of a repo workflow) with the source of the file
 * it names, so the scans see the real workflow. `read` takes a path in the workflows folder and gives null for a file
 * it cannot read: the entry file stays.
 */
export function resolveEntries(files: DefinitionFile[], read: (path: string) => string | null): DefinitionFile[] {
  return files.map((f) => {
    const target = ENTRY_FILE.exec(f.source)?.[1];
    const name = target === undefined ? null : `t3-thread-tree/${target}`;
    const source = name === null ? null : read(name);
    return source === null || name === null ? f : { ...f, name, source };
  });
}

const LOCAL_IMPORT = /\bfrom\s+["'](\.\.?\/[^"'\n]+)["']/g;

/** Adds the source of the local files that each named file imports, one level deep, as `imports`. */
export const addImports = (files: DefinitionFile[], read: (path: string) => string | null): DefinitionFile[] =>
  files.map((f) => {
    const name = f.name;
    if (name === undefined) return f;
    const found = [...f.source.matchAll(LOCAL_IMPORT)].flatMap(
      (m) => read(posix.join(posix.dirname(name), m[1])) ?? [],
    );
    return found.length ? { ...f, imports: found.join("\n") } : f;
  });

const DOC = /\/\*\*((?:(?!\*\/)[^])*)\*\/\s*export default workflow\(/;

/** The description in the `/** *\/` block that sits right above `export default workflow(`, or null. */
export function parseDescription(source: string): Description | null {
  const body = DOC.exec(source)?.[1];
  if (body === undefined) return null;
  const lines = body.split("\n").map((l) => l.replace(/^\s*\* ?/, "").trim());
  const at = lines.indexOf("Needs:");
  const what = (at < 0 ? lines : lines.slice(0, at))
    .join("\n")
    .split(/\n\n+/)
    .map((p) => p.split("\n").filter(Boolean).join(" "))
    .filter(Boolean);
  const needs: string[] = [];
  for (const l of at < 0 ? [] : lines.slice(at + 1)) {
    if (l.startsWith("- ")) needs.push(l.slice(2));
    else if (l && needs.length) needs[needs.length - 1] += ` ${l}`;
  }
  if (!what.length && !needs.length) return null;
  return { what, needs: needs.length ? needs : null };
}

export type About = { description: Description | null; file: string | null };

/** The description and file path of each workflow. `directory` is the T3 workflows folder. Keys are workflow names. */
export function scanAbout(files: DefinitionFile[], directory: string | null): Map<string, About> {
  const out = new Map<string, About>();
  for (const f of files) {
    const about = {
      description: parseDescription(f.source),
      file: f.name === undefined ? null : directory === null ? f.name : posix.join(directory, f.name),
    };
    for (const w of f.workflows) out.set(w.replace(/@[^@]*$/, ""), about);
  }
  return out;
}

/** The fields that each file names as `<name>:`, for each workflow of the file. Keys are workflow names. */
export function scanFields(files: DefinitionFile[]): Map<string, Field[]> {
  const out = new Map<string, Field[]>();
  for (const f of files) {
    const fields = FIELDS.filter((name) => new RegExp(`(?<![\\w$.])${name}\\s*\\??\\s*:`).test(f.source));
    for (const w of f.workflows) out.set(w.replace(/@[^@]*$/, ""), fields);
  }
  return out;
}

const ENTRY = /store\.entry\(\s*(?:"([^"\\\n]*)"|'([^'\\\n]*)'|`([^`\\$]*)`)\s*,\s*Schema\.(\w+)/g;

/**
 * The settings of each workflow: `store.entry("settings/<workflow>/<field>", Schema.<Type>)` with a literal key, in a
 * file of that workflow or in its `imports`. Any type but String, Number and Boolean is `other`. Keys are workflow names.
 */
export function scanSettings(files: DefinitionFile[]): Map<string, Setting[]> {
  const out = new Map<string, Setting[]>();
  for (const f of files) {
    const entries = [...`${f.source}\n${f.imports ?? ""}`.matchAll(ENTRY)].map((m) => ({
      key: m[1] ?? m[2] ?? m[3],
      type: m[4].toLowerCase(),
    }));
    for (const w of f.workflows) {
      const name = w.replace(/@[^@]*$/, "");
      const prefix = `settings/${name}/`;
      const found = new Map<string, Setting>();
      for (const e of entries) {
        if (!e.key.startsWith(prefix) || e.key.length === prefix.length) continue;
        const type: SettingType = e.type === "string" || e.type === "number" || e.type === "boolean" ? e.type : "other";
        if (!found.has(e.key)) found.set(e.key, { key: e.key, field: e.key.slice(prefix.length), type });
      }
      out.set(name, [...found.values()]);
    }
  }
  return out;
}

/** The type of a scanned key, or null when the key is not in the scan. */
export const settingType = (scan: Map<string, Setting[]> | null, key: string): SettingType | null => {
  for (const list of scan?.values() ?? []) for (const s of list) if (s.key === key) return s.type;
  return null;
};

/** `fields` and `settings` are null for a workflow that the scan does not cover, or when there is no scan. */
export const launchList = (
  summaries: { name: string; version: number; triggers: string[] }[],
  scan: Map<string, Field[]> | null,
  settingScan: Map<string, Setting[]> | null = null,
  aboutScan: Map<string, About> | null = null,
): Workflow[] =>
  summaries.map((w) => ({
    ...w,
    fields: scan?.get(w.name) ?? null,
    settings: settingScan?.get(w.name) ?? null,
    description: aboutScan?.get(w.name)?.description ?? null,
    file: aboutScan?.get(w.name)?.file ?? null,
    webhookOnly: w.triggers.length > 0 && w.triggers.every((t) => t.startsWith("webhook")),
  }));

/** The CLI does not know the `workflow` command. */
export const oldCli = (stderr: string) => /unknown (sub)?command\W+workflow/i.test(stderr);
