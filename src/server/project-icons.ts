/**
 * The icon image of each T3 project: an SVG drawn from its custom icon, else the favicon file that T3 finds in the
 * project folder. A project with neither has no image, and the page draws the name monogram.
 */
/** The Lucide version of T3, which still has the brand icons. */
import * as lucide from "lucide-t3";

import { PROJECT_HEX } from "../shared/project-colors.ts";
import type { IconImage, Project, ProjectIcon } from "./t3.ts";

const lucideExports: Record<string, unknown> = lucide;
type Node = [string, Record<string, string | number>];

const esc = Bun.escapeHTML;
const FONT = "ui-monospace, 'SF Mono', Menlo, monospace";
/** T3 keeps a found favicon this long, so the refresh is no faster. */
const EVERY = 600_000;
const RETRY = 60_000;

const svg = (box: number, body: string, attrs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 ${box} ${box}"${attrs}>${body}</svg>`;
const text = (s: string, attrs: string) => `<text ${attrs} text-anchor="middle">${esc(s)}</text>`;
const node = ([tag, a]: Node) =>
  `<${esc(tag)}${Object.entries(a)
    .map(([k, val]) => ` ${esc(k)}="${esc(String(val))}"`)
    .join("")}/>`;

/** An SVG document of a custom icon. An unknown Lucide name draws a folder. */
export function drawIcon(icon: ProjectIcon): string {
  if (icon.kind === "emoji")
    return svg(16, text(icon.emoji, 'x="8" y="8" dominant-baseline="central" font-size="12.8"'));
  if (icon.kind === "monogram") {
    const hex = PROJECT_HEX[icon.color];
    const long = [...new Intl.Segmenter().segment(icon.text)].length > 1;
    const attrs = `x="8" y="10.8" fill="${hex}" font-family="${esc(FONT)}" font-size="8.25" font-weight="700"`;
    return svg(
      16,
      `<rect width="16" height="16" rx="4" fill="${hex}" fill-opacity=".14"/>` +
        text(icon.text, `${attrs} textLength="${long ? 12 : 6}" lengthAdjust="spacingAndGlyphs"`),
    );
  }
  const pascal = icon.name
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
  const found = lucideExports[pascal];
  const nodes = (Array.isArray(found) ? found : lucide.FolderCode) as Node[];
  const stroke = `stroke="${PROJECT_HEX[icon.color]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
  return svg(24, nodes.map(node).join(""), ` fill="none" ${stroke}`);
}

type Entry = { key: string; at: number; image: IconImage | null; v: string };

const version = (image: IconImage | null) => (image ? Bun.hash(image.bytes).toString(36) : "");

/** Holds one image per project. `fetch` reads a favicon by project folder; `onChange` runs when an image changed. */
export function projectIcons(o: {
  fetch: (cwd: string) => Promise<IconImage | null>;
  onChange: () => void;
  now?: () => number;
}) {
  const now = o.now ?? Date.now;
  const held = new Map<string, Entry>();

  const refresh = (id: string, entry: Entry, cwd: string) => {
    entry.at = now();
    o.fetch(cwd).then(
      (image) => {
        if (held.get(id) !== entry) return;
        const v = version(image);
        if (v === entry.v) return;
        Object.assign(entry, { image, v });
        o.onChange();
      },
      () => {
        entry.at = now() - EVERY + RETRY;
      },
    );
  };

  return {
    /** Follows the project list: drops removed projects, draws custom icons, and refreshes favicons that are due. */
    sync(projects: Map<string, Project>) {
      for (const id of held.keys()) if (!projects.has(id)) held.delete(id);
      for (const [id, p] of projects) {
        const key = JSON.stringify([p.icon, p.faviconPath, p.path]);
        let entry = held.get(id);
        if (entry?.key !== key) {
          const image = p.icon ? { bytes: new TextEncoder().encode(drawIcon(p.icon)), type: "image/svg+xml" } : null;
          held.set(id, (entry = { key, at: -Infinity, image, v: version(image) }));
        }
        if (!p.icon && p.path && now() - entry.at >= EVERY) refresh(id, entry, p.path);
      }
    },
    /** Project id to image URL. The `v` part changes with the bytes, so the browser may cache each URL for good. */
    urls: (): Record<string, string> =>
      Object.fromEntries(
        [...held].flatMap(([id, e]) => (e.image ? [[id, `/project-icon?id=${encodeURIComponent(id)}&v=${e.v}`]] : [])),
      ),
    routes: {
      "/project-icon": {
        GET(req: Request) {
          const id = new URL(req.url).searchParams.get("id");
          if (!id) return new Response("missing id", { status: 400 });
          const entry = held.get(id);
          const image = entry?.image;
          if (!image) return new Response("no icon", { status: 404 });
          return new Response(image.bytes, {
            headers: {
              "Content-Type": image.type,
              "Cache-Control":
                new URL(req.url).searchParams.get("v") === entry.v
                  ? "private, max-age=31536000, immutable"
                  : "no-store",
              "X-Content-Type-Options": "nosniff",
              /** The SVG comes from a repository: opened as a page, it must run no script on this origin. */
              "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
            },
          });
        },
      },
    },
  };
}
