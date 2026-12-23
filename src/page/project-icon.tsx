import { Ghost } from "lucide-react";
import { createContext, useContext, useState } from "react";

import { PROJECT_HEX, PROJECT_ICON_COLORS, type ProjectColor } from "../shared/project-colors.ts";
import { NO_PROJECT, type Tree } from "../shared/tree.ts";

/** The project monogram and color rule of T3 Code, so a project has the same icon here as in T3. */
const normalize = (projectName: string) => projectName.normalize("NFKC").trim();

function projectMonogram(projectName: string): string {
  const words = normalize(projectName).match(/[\p{L}\p{N}]+/gu) ?? [];
  const firstWord = words[0];
  if (!firstWord) return "PR";
  const glyphs = Array.from(firstWord);
  const first = glyphs[0] ?? "P";
  const second =
    glyphs.slice(1).find((glyph) => /\p{N}/u.test(glyph)) ??
    (words.length > 1 ? Array.from(words.at(-1) ?? "")[0] : glyphs.at(-1)) ??
    first;
  return Array.from(`${first}${second}`.toUpperCase()).slice(0, 2).join("");
}

function projectColor(projectName: string): ProjectColor {
  const seed = normalize(projectName).toLocaleLowerCase("en-US") || "project";
  let index = 0;
  for (const glyph of seed) {
    index = (index * 31 + (glyph.codePointAt(0) ?? 0)) % PROJECT_ICON_COLORS.length;
  }
  return PROJECT_ICON_COLORS[index] ?? "blue";
}

/** T3 project id to icon URL, from the tree. */
export const ProjectIcons = createContext<Tree["projectIcons"]>({});

/** The icon image of a project, else its name monogram. `src` wins over the image of `id`. */
export function ProjectIcon({ name, id, src }: { name: string; id?: string; src?: string }) {
  const icons = useContext(ProjectIcons);
  const [failed, setFailed] = useState<string>();
  if (name === NO_PROJECT) return <Ghost aria-hidden className="size-4 shrink-0 text-muted-foreground" />;
  const url = src ?? (id === undefined ? undefined : icons[id]);
  if (url && url !== failed)
    return (
      <img
        src={url}
        alt=""
        draggable={false}
        className="size-4 shrink-0 rounded-[25%] object-contain"
        onError={() => setFailed(url)}
      />
    );
  const text = projectMonogram(name);
  return (
    <span aria-hidden className="inline-flex size-4 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 16 16"
        className="size-full overflow-hidden rounded-[25%] font-mono select-none"
        style={{
          color: PROJECT_HEX[projectColor(name)],
          backgroundColor: "color-mix(in srgb, currentColor 14%, transparent)",
        }}
      >
        <text
          x="8"
          y="10.8"
          textAnchor="middle"
          fill="currentColor"
          fontSize="8.25"
          fontWeight="700"
          textLength={Array.from(text).length === 1 ? 6 : 12}
          lengthAdjust="spacingAndGlyphs"
          textRendering="geometricPrecision"
        >
          {text}
        </text>
      </svg>
    </span>
  );
}

export const projectHex = (projectName: string) => PROJECT_HEX[projectColor(projectName)];
