import { describe, expect, test } from "bun:test";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { install, installRoutes, type InstallResult, readInstall, startRefresh } from "../src/server/install.ts";

const WIN = process.platform === "win32";
const CHECKOUT = resolve("/repos/t3-thread-tree/workflows");
const OLD_BUNDLE = WIN
  ? "C:\\gone\\T3 Thread Tree\\Resources\\workflows"
  : "/gone/Old.app/Contents/Resources/workflows";

function setup() {
  const root = mkdtempSync(join(tmpdir(), "install-state-"));
  const resources = WIN ? join(root, "T3 Thread Tree", "resources") : join(root, "X.app", "Contents", "Resources");
  mkdirSync(join(resources, "workflows"), { recursive: true });
  for (const f of ["land.ts", "review.ts"]) writeFileSync(join(resources, "workflows", f), "export default 1;\n");
  const dir = join(root, "t3");
  mkdirSync(dir);
  return { root, resources, dir, link: join(dir, "t3-thread-tree"), versionFile: join(root, "version") };
}

describe("readInstall", () => {
  test("no link is none", () => {
    const { resources, dir } = setup();
    expect(readInstall(resources, dir)).toEqual({ kind: "none" });
  });

  test("a link into a bundle counts the loaded workflows", () => {
    const { resources, dir } = setup();
    install(resources, dir);
    expect(readInstall(resources, dir)).toEqual({ kind: "bundle", count: 2, kept: [], updated: null });
  });

  test("a link into an old bundle path is a bundle that counts 0", () => {
    const { resources, dir, link } = setup();
    symlinkSync(OLD_BUNDLE, link, "junction");
    expect(readInstall(resources, dir)).toEqual({ kind: "bundle", count: 0, kept: [], updated: null });
  });

  test("any other link is a checkout", () => {
    const { resources, dir, link } = setup();
    symlinkSync(CHECKOUT, link, "junction");
    expect(readInstall(resources, dir)).toEqual({ kind: "checkout", path: CHECKOUT });
  });

  test("a real folder at the link is none", () => {
    const { resources, dir, link } = setup();
    mkdirSync(link);
    expect(readInstall(resources, dir)).toEqual({ kind: "none" });
  });

  test("a workflows folder that is a file is none", () => {
    const { root, resources } = setup();
    writeFileSync(join(root, "file"), "");
    expect(readInstall(resources, join(root, "file"))).toEqual({ kind: "none" });
  });

  test("no workflows folder in resources is unavailable", () => {
    const { root, dir } = setup();
    expect(readInstall(root, dir)).toEqual({ kind: "unavailable", reason: "not-packaged" });
  });

  test("a translocated app is unavailable, and on Windows the folder name means nothing", () => {
    const { root, dir } = setup();
    const resources = join(root, "AppTranslocation", "id", "X.app", "Contents", "Resources");
    mkdirSync(join(resources, "workflows"), { recursive: true });
    expect(readInstall(resources, dir)).toEqual(
      WIN ? { kind: "none" } : { kind: "unavailable", reason: "translocated" },
    );
  });
});

describe("install", () => {
  test("installs from nothing and lists the written entries", () => {
    const { resources, dir, link } = setup();
    const r = install(resources, dir);
    expect(r).toEqual({ written: ["land.ts", "review.ts"], kept: [] });
    expect(readlinkSync(link)).toBe(join(resources, "workflows"));
  });

  test("a checkout link gets the 409 text and stays", () => {
    const { resources, dir, link } = setup();
    symlinkSync(CHECKOUT, link, "junction");
    expect(install(resources, dir)).toEqual({
      error: `Installed from ${CHECKOUT}. Run \`bun run workflows:install\` to change it.`,
    });
    expect(resolve(readlinkSync(link))).toBe(CHECKOUT);
  });

  test("not packaged gives its sentence", () => {
    const { root, dir } = setup();
    expect(install(root, dir)).toEqual({ error: "Install works only in the desktop app." });
  });

  test("a translocated app gives its sentence, and on Windows it installs", () => {
    const { root, dir } = setup();
    const resources = join(root, "AppTranslocation", "X.app", "Contents", "Resources");
    mkdirSync(join(resources, "workflows"), { recursive: true });
    const r = install(resources, dir);
    if (WIN) expect(r).toEqual({ written: [], kept: [] });
    else expect(r).toEqual({ error: "Move T3 Thread Tree to Applications, then open it again." });
  });

  test.skipIf(!WIN)("installs a directory junction and a second install changes nothing", () => {
    const { resources, dir, link } = setup();
    install(resources, dir);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(resolve(readlinkSync(link))).toBe(join(resources, "workflows"));
    const listing = Bun.spawnSync(["cmd", "/c", "dir", "/AL", dir]).stdout.toString();
    expect(listing).toContain("<JUNCTION>");
    expect(listing).not.toContain("<SYMLINKD>");
    expect(readFileSync(join(link, "land.ts"), "utf8")).toBe("export default 1;\n");
    expect(readInstall(resources, dir)).toEqual({ kind: "bundle", count: 2, kept: [], updated: null });
    const before = [link, join(dir, "land.ts")].map((p) => lstatSync(p));
    expect(install(resources, dir)).toEqual({ written: [], kept: [] });
    const after = [link, join(dir, "land.ts")].map((p) => lstatSync(p));
    expect(after.map((s) => [s.ino, s.mtimeMs])).toEqual(before.map((s) => [s.ino, s.mtimeMs]));
  });

  test("a link that is not a symlink gives the installWorkflows message", () => {
    const { resources, dir, link } = setup();
    mkdirSync(link);
    expect(install(resources, dir)).toEqual({ error: `${link} is not a symlink. Move it, then run again.` });
  });

  test("a user file shows in kept", () => {
    const { resources, dir } = setup();
    writeFileSync(join(dir, "land.ts"), "mine");
    const r = install(resources, dir);
    expect(r).toEqual({ written: ["review.ts"], kept: ["kept your file: land.ts"] });
    expect(readFileSync(join(dir, "land.ts"), "utf8")).toBe("mine");
  });
});

describe("startRefresh", () => {
  test("no install changes nothing", () => {
    const { resources, dir, link, versionFile } = setup();
    expect(startRefresh({ resources, dir, versionFile, version: "2" })).toEqual({ updated: null, kept: [] });
    expect(readInstall(resources, dir)).toEqual({ kind: "none" });
    expect(() => readlinkSync(link)).toThrow();
    expect(() => readFileSync(versionFile)).toThrow();
  });

  test("a checkout link is not touched", () => {
    const { resources, dir, link, versionFile } = setup();
    symlinkSync(CHECKOUT, link, "junction");
    expect(startRefresh({ resources, dir, versionFile, version: "2" }).updated).toBeNull();
    expect(resolve(readlinkSync(link))).toBe(CHECKOUT);
  });

  test("a current install gives an empty kept, and a user file still shows", () => {
    const { resources, dir, versionFile } = setup();
    install(resources, dir);
    expect(startRefresh({ resources, dir, versionFile, version: "1" }).kept).toEqual([]);
    writeFileSync(join(dir, "land.ts"), "mine");
    expect(startRefresh({ resources, dir, versionFile, version: "1" }).kept).toEqual(["kept your file: land.ts"]);
  });

  test("the same stored version gives no update", () => {
    const { resources, dir, versionFile } = setup();
    install(resources, dir);
    writeFileSync(versionFile, "1");
    expect(startRefresh({ resources, dir, versionFile, version: "1" }).updated).toBeNull();
  });

  test("another stored version gives the new one and stores it", () => {
    const { resources, dir, versionFile } = setup();
    install(resources, dir);
    writeFileSync(versionFile, "1");
    expect(startRefresh({ resources, dir, versionFile, version: "2" }).updated).toBe("2");
    expect(readFileSync(versionFile, "utf8")).toBe("2");
  });

  test("an old bundle path is re-pointed", () => {
    const { resources, dir, link, versionFile } = setup();
    symlinkSync(OLD_BUNDLE, link, "junction");
    startRefresh({ resources, dir, versionFile, version: "2" });
    expect(readlinkSync(link)).toBe(join(resources, "workflows"));
    expect(readInstall(resources, dir)).toMatchObject({ kind: "bundle", count: 2 });
  });
});

describe("installRoutes", () => {
  const route = (run: () => InstallResult = () => ({ written: [], kept: [] }), versionFile?: string) =>
    installRoutes({ run, versionFile, version: "2", log: () => {} })["/workflows/install"].POST;
  const post = (type?: string) =>
    new Request("http://x/workflows/install", {
      method: "POST",
      headers: type ? { "Content-Type": type } : {},
      body: "{}",
    });

  test("a content type that is not JSON gets 415 and installs nothing", () => {
    let ran = false;
    const r = route(() => ((ran = true), { written: [], kept: [] }))(post("application/x-www-form-urlencoded"));
    expect(r.status).toBe(415);
    expect(ran).toBe(false);
  });

  test("JSON gets 200, and a failed version store still gets 200", async () => {
    const { root } = setup();
    const r = route(undefined, join(root, "no", "such", "dir", "version"))(post("application/json"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ written: [], kept: [] });
  });

  test("an install error gets 409", () => {
    expect(route(() => ({ error: "no" }))(post("application/json")).status).toBe(409);
  });
});
