/** The texts that the Chip menus copy. */
import type { PrNode } from "../shared/tree.ts";

type Pr = Pick<PrNode, "n" | "title" | "url">;

export const mdLink = (text: string, url: string): string => `[${text.replace(/[\\[\]]/g, "\\$&")}](${url})`;

/** A Markdown link with the PR title, or `#n` with no title. */
export const prMarkdown = (p: Pr): string => mdLink(p.title || `#${p.n}`, p.url);

/** A Markdown list of the open PRs, in the given order. Empty with none. */
export const prList = (prs: (Pr & Pick<PrNode, "state">)[]): string =>
  prs
    .filter((p) => p.state === "open")
    .map((p) => `- ${prMarkdown(p)}`)
    .join("\n");
