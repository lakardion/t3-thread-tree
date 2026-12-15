import { type Dirent, existsSync } from "node:fs";
import { readdir, unlink } from "node:fs/promises";
import { join } from "node:path";

export type Result = { ok: boolean; stdout: string; stderr: string };
export type Exec = (cmd: string, args: string[], cwd?: string) => Promise<Result>;

export const firstLine = (text: string) => text.trim().split("\n")[0];

/**
 * Deletes each link in the ignored paths of `root` and nothing else. It never reads through a link. A `Dirent`
 * classifies each part, not `lstat`: `lstat` reports a volume mount point as a plain folder.
 */
const removeLinks = async (root: string, ignored: string[]) => {
  const listed = new Map<string, Map<string, Dirent>>();
  const gone = new Set<string>();
  const entryOf = async (dir: string, name: string) => {
    if (!listed.has(dir)) {
      listed.set(dir, new Map((await readdir(dir, { withFileTypes: true })).map((e) => [e.name, e])));
    }
    const e = listed.get(dir)!.get(name);
    if (!e) throw new Error(`${join(dir, name)} is missing`);
    return e;
  };
  const walk = async (dir: string) => {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      if (e.isSymbolicLink()) await unlink(path);
      else if (e.isDirectory()) await walk(path);
    }
  };
  for (const entry of ignored) {
    let dir = root;
    const parts = entry.split("/").filter(Boolean);
    for (const [i, part] of parts.entries()) {
      const path = join(dir, part);
      if (gone.has(path)) break;
      const e = await entryOf(dir, part);
      if (e.isSymbolicLink()) {
        await unlink(path);
        gone.add(path);
        break;
      }
      if (i === parts.length - 1 && e.isDirectory()) await walk(path);
      dir = path;
    }
  }
};

/**
 * Removes one worktree with `git worktree remove`. It never rejects: a refusal is `kept: <reason>`.
 * On Windows, git can delete the files behind a junction, so the links in the ignored paths go first.
 * Git can also leave the folder and exit 0, so the folder must be gone.
 */
export const removeWorktree = async (
  { worktreePath, gitDir }: { worktreePath: string; gitDir: string },
  exec: Exec,
  win = process.platform === "win32",
): Promise<string> => {
  if (win) {
    const list = await exec(
      "git",
      ["ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory"],
      worktreePath,
    );
    if (!list.ok) return `kept: cannot list the ignored files: ${firstLine(list.stderr)}`;
    try {
      await removeLinks(worktreePath, list.stdout.split("\0").filter(Boolean));
    } catch (e) {
      return `kept: cannot remove a link: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  const out = await exec("git", ["--git-dir", gitDir, "worktree", "remove", worktreePath]);
  const notTree = /is not a working tree/i.test(out.stderr);
  if (win && existsSync(worktreePath)) return `kept: ${firstLine(out.stderr) || "git left the folder"}`;
  if (out.ok || notTree) return "removed";
  return `kept: ${firstLine(out.stderr)}`;
};
