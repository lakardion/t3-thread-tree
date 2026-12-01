/** The saved views: the named filters of the view bar, kept in one file. */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import * as v from "valibot";

import { SavedViewSchema, type SavedView } from "../shared/views.ts";

const unique = (keys: string[]) => new Set(keys).size === keys.length;

/** The views when the body is valid, else `null`. */
export function parseViews(raw: unknown): SavedView[] | null {
  const r = v.safeParse(v.object({ views: v.array(SavedViewSchema) }), raw);
  if (!r.success) return null;
  const { views } = r.output;
  return unique(views.map((x) => x.id)) && unique(views.map((x) => x.name.toLowerCase())) ? views : null;
}

/** A missing or bad file gives no views. */
export function readViews(file: string): SavedView[] {
  try {
    return parseViews(JSON.parse(readFileSync(file, "utf8"))) ?? [];
  } catch {
    return [];
  }
}

/** The rename keeps a crash from leaving half a file. */
export function writeViews(file: string, views: SavedView[]): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify({ views }));
  renameSync(`${file}.tmp`, file);
}

/** The `/views` routes: `GET` gives the saved views, `POST` replaces them. JSON only, like `/local-model`. */
export function viewsRoutes(file: string) {
  return {
    "/views": {
      GET: () => Response.json({ views: readViews(file) }),
      POST: async (req: Request) => {
        if (!req.headers.get("content-type")?.startsWith("application/json"))
          return new Response(null, { status: 415 });
        const views = parseViews(await req.json().catch(() => null));
        if (!views) return new Response("Not valid views", { status: 400 });
        writeViews(file, views);
        return new Response(null, { status: 204 });
      },
    },
  };
}
