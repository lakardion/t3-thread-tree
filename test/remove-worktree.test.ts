import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { type Exec, removeWorktree } from "../workflows/lib/remove-worktree.ts";

const WIN = process.platform === "win32";
const LIB = pathToFileURL(join(import.meta.dir, "../workflows/lib/remove-worktree.ts")).href;
const IDENTITY = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
const roots: string[] = [];

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
});

const temp = () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "remove worktree-")));
  roots.push(root);
  return root;
};

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", [...IDENTITY, "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8" });

/** Runs `removeWorktree` with real git in a fresh process of the given runtime. */
const RUNNER = `
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";
const { removeWorktree } = await import(${JSON.stringify(LIB)});
if (process.argv[3] === "node" && process.versions.bun !== undefined) throw new Error("not node");
const run = promisify(execFile);
const input = JSON.parse(process.argv[2]);
const exec = (cmd, args, cwd) => {
  if (args.includes("remove") && existsSync(input.link)) throw new Error("the link is still there");
  return run(cmd, args, { cwd }).then(
    (r) => ({ ok: true, stdout: String(r.stdout), stderr: String(r.stderr) }),
    (e) => ({ ok: false, stdout: String(e.stdout ?? ""), stderr: String(e.stderr || e.message) }),
  );
};
console.log(await removeWorktree(input, exec, true));
`;

/** A real repo with a worktree, and a target outside it with a file and a link of its own. */
const fixture = (ignore: string) => {
  const root = temp();
  const repo = join(root, "repo");
  const worktree = join(root, "wt");
  const target = join(root, "target");
  const behind = join(root, "behind");
  for (const d of [repo, target, behind]) mkdirSync(d);
  writeFileSync(join(target, "keep.txt"), "x");
  writeFileSync(join(behind, "keep.txt"), "y");
  symlinkSync(behind, join(target, "inner"), "junction");
  git(repo, "init", "-b", "main");
  writeFileSync(join(repo, ".gitignore"), `${ignore}\n`);
  git(repo, "add", ".gitignore");
  git(repo, "commit", "-m", "init");
  git(repo, "worktree", "add", worktree, "-b", "feat");
  return { root, repo, worktree, target, behind, gitDir: join(repo, ".git") };
};

const assertTargetSurvives = (f: ReturnType<typeof fixture>) => {
  expect(existsSync(f.worktree)).toBe(false);
  expect(existsSync(join(f.target, "keep.txt"))).toBe(true);
  expect(lstatSync(join(f.target, "inner")).isSymbolicLink()).toBe(true);
  expect(existsSync(join(f.behind, "keep.txt"))).toBe(true);
};

const runners = [
  ["bun", process.execPath],
  ["node", Bun.which("node")],
] as const;

describe.each(runners)("removeWorktree with a real repo under %s", (name, exe) => {
  const cases = [
    ["the ignored path is the link", "linked", (f: ReturnType<typeof fixture>) => join(f.worktree, "linked")],
    [
      "a link is below an ignored folder",
      "nested",
      (f: ReturnType<typeof fixture>) => {
        mkdirSync(join(f.worktree, "nested", "deep"), { recursive: true });
        return join(f.worktree, "nested", "deep", "linked");
      },
    ],
  ] as const;

  test.each(cases)(
    "%s",
    (_label, ignore, place) => {
      expect(exe).toBeTruthy();
      const f = fixture(ignore);
      const link = place(f);
      symlinkSync(f.target, link, "junction");
      if (WIN)
        expect(execFileSync("cmd", ["/c", "dir", "/AL", join(link, "..")], { encoding: "utf8" })).toContain(
          "<JUNCTION>",
        );
      writeFileSync(join(f.root, "run.mjs"), RUNNER);
      const out = execFileSync(
        exe!,
        [join(f.root, "run.mjs"), JSON.stringify({ worktreePath: f.worktree, gitDir: f.gitDir, link }), name],
        { encoding: "utf8" },
      );
      expect(out.trim()).toBe("removed");
      assertTargetSurvives(f);
    },
    30_000,
  );
});

describe("removeWorktree with a fake exec", () => {
  const OK = { ok: true, stdout: "", stderr: "" };

  /** A worktree folder with a link to a target that holds `a.log` and `b.log`. */
  const tree = () => {
    const root = temp();
    const worktree = join(root, "wt");
    const target = join(root, "target");
    mkdirSync(worktree);
    mkdirSync(target);
    for (const n of ["a.log", "b.log"]) writeFileSync(join(target, n), "x");
    symlinkSync(target, join(worktree, "link"), "junction");
    return { worktree, target };
  };

  /** Lists `ignored`, then answers git `remove` with `remove`. `calls` keeps the git subcommands. */
  const fake = (ignored: string[], remove: Partial<typeof OK> = {}, listed = OK.ok) => {
    const calls: string[] = [];
    const exec: Exec = async (_cmd, args) => {
      calls.push(args.includes("ls-files") ? "ls-files" : "remove");
      if (args.includes("ls-files")) return { ...OK, ok: listed, stdout: ignored.join("\0"), stderr: "bad repo\nmore" };
      return { ...OK, ...remove };
    };
    return { exec, calls };
  };

  test("keeps the worktree and runs no git remove when the list fails", async () => {
    const { worktree } = tree();
    const { exec, calls } = fake([], {}, false);
    expect(await removeWorktree({ worktreePath: worktree, gitDir: "g" }, exec, true)).toBe(
      "kept: cannot list the ignored files: bad repo",
    );
    expect(calls).toEqual(["ls-files"]);
  });

  test("keeps the worktree and runs no git remove when a listed path is gone", async () => {
    const { worktree } = tree();
    const { exec, calls } = fake(["missing/"]);
    expect(await removeWorktree({ worktreePath: worktree, gitDir: "g" }, exec, true)).toStartWith(
      "kept: cannot remove a link:",
    );
    expect(calls).toEqual(["ls-files"]);
  });

  test("deletes a link below a listed folder and leaves the target", async () => {
    const { worktree, target } = tree();
    mkdirSync(join(worktree, "dir", "deep"), { recursive: true });
    symlinkSync(target, join(worktree, "dir", "deep", "link"), "junction");
    const { exec } = fake(["dir/"]);
    await removeWorktree({ worktreePath: worktree, gitDir: "g" }, exec, true);
    expect(existsSync(join(worktree, "dir", "deep", "link"))).toBe(false);
    expect(existsSync(join(target, "a.log"))).toBe(true);
  });

  test("deletes a link above the listed paths and leaves the target", async () => {
    const { worktree, target } = tree();
    const { exec } = fake(["link/a.log", "link/b.log"]);
    await removeWorktree({ worktreePath: worktree, gitDir: "g" }, exec, true);
    expect(existsSync(join(worktree, "link"))).toBe(false);
    expect(existsSync(join(target, "a.log"))).toBe(true);
    expect(existsSync(join(target, "b.log"))).toBe(true);
  });

  test.each([
    ["git exits 0", {}, "git left the folder"],
    ["git says it is not a working tree", { ok: false, stderr: "x is not a working tree" }, "x is not a working tree"],
  ])("keeps the worktree when the folder stays and %s", async (_label, remove, reason) => {
    const { worktree } = tree();
    const { exec } = fake([], remove);
    expect(await removeWorktree({ worktreePath: worktree, gitDir: "g" }, exec, true)).toBe(`kept: ${reason}`);
  });

  test("does not list or touch links when it is not Windows", async () => {
    const { worktree } = tree();
    const { exec, calls } = fake(["link"]);
    expect(await removeWorktree({ worktreePath: worktree, gitDir: "g" }, exec, false)).toBe("removed");
    expect(calls).toEqual(["remove"]);
    expect(lstatSync(join(worktree, "link")).isSymbolicLink()).toBe(true);
  });
});
