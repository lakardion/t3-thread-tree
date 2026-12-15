import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join, relative } from "node:path";

import { cliPath, type Command, modelCommand, t3Cli, t3Command } from "../src/server/cli.ts";
import { createModels, stdinFor } from "../src/server/model.ts";
import { runCli, sendService } from "../src/server/send.ts";

const WIN = process.platform === "win32";
const dir = mkdtempSync(join(tmpdir(), "cli-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Every cmd.exe metacharacter, a variable and a line break. */
const HOSTILE = 'a" % & | < > ^ %PATH% "& echo x\nsecond line';

let counter = 0;
const fresh = () => join(dir, String(counter++));
const touch = (path: string, text = "") => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
};

const cmdText = (value: string) => value.replaceAll("%", "%%");
const cmdWord = (value: string) => `"${cmdText(value)}"`;
const runLine = (exe: string, entry: string) => `${cmdWord(exe)} ${cmdWord(entry)} %*`;

/** The text that the desktop app writes for `t3.cmd`. */
const shim = (exe: string, entry: string, shimPath: string, home: string, utf8 = false) => {
  const restore = utf8 ? ["chcp %t3_codepage% >nul"] : [];
  return [
    "@echo off",
    "rem Written by T3 Code: runs the desktop app's bundled t3 CLI.",
    "setlocal EnableExtensions DisableDelayedExpansion",
    ...(utf8 ? [`for /f "tokens=2 delims=:." %%c in ('chcp') do set "t3_codepage=%%c"`, "chcp 65001 >nul"] : []),
    `set "T3CODE_CLI_PATH=${cmdText(shimPath)}"`,
    `if not defined T3CODE_HOME set "T3CODE_HOME=${cmdText(home)}"`,
    'set "ELECTRON_RUN_AS_NODE=1"',
    'set "T3CODE_DESKTOP_CLI_LAUNCHER=1"',
    `if exist ${cmdWord(exe)} goto run`,
    ...restore,
    "echo T3 Code has moved or been removed. Open the app once to update this command. 1>&2",
    "exit /b 127",
    ":run",
    runLine(exe, entry),
    'set "t3_exit=%ERRORLEVEL%"',
    ...restore,
    "exit /b %t3_exit%",
    "",
  ].join("\r\n");
};

/** A fresh `<home>\bin\t3.cmd` with this text, and the paths of its pieces. */
const install = (exeName = "t3.exe", text?: (exe: string, entry: string, shimPath: string, home: string) => string) => {
  const home = fresh();
  const shimPath = join(home, "bin", "t3.cmd");
  const exe = touch(join(home, "Program Files (x86)", "100% T3 %%", exeName));
  const entry = join(home, "app.asar", "bin.mjs");
  touch(shimPath, (text ?? shim)(exe, entry, shimPath, home));
  return { home, shimPath, exe, entry };
};

describe("cliPath", () => {
  test("T3_BIN wins, else the default of the OS", () => {
    expect(cliPath({ T3_BIN: " /opt/t3 " }, false)).toBe("/opt/t3");
    expect(cliPath({}, false)).toBe(join(homedir(), ".t3", "bin", "t3"));
    expect(cliPath({}, true)).toBe(join(homedir(), ".t3", "bin", "t3.cmd"));
  });
});

describe("t3Command on Windows: the t3.cmd read", () => {
  test("reads the exe and the entry, with the env of t3.cmd", async () => {
    const { shimPath, exe, entry, home } = install();
    expect(await t3Command(shimPath, {}, true)).toEqual({
      argv: [exe, entry],
      env: {
        ELECTRON_RUN_AS_NODE: "1",
        T3CODE_CLI_PATH: shimPath,
        T3CODE_DESKTOP_CLI_LAUNCHER: "1",
        T3CODE_HOME: home,
      },
    });
  });

  test("the UTF-8 form with chcp lines", async () => {
    const { shimPath, exe, entry } = install("t3é.exe", (e, n, s, h) => shim(e, n, s, h, true));
    expect(await t3Command(shimPath, {}, true)).toMatchObject({ argv: [exe, entry] });
  });

  test("T3CODE_HOME stays out of the env when the env of the server has one", async () => {
    const { shimPath } = install();
    const command = await t3Command(shimPath, { T3CODE_HOME: "/elsewhere" }, true);
    expect(command?.env).not.toHaveProperty("T3CODE_HOME");
    expect(command?.env).toHaveProperty("ELECTRON_RUN_AS_NODE", "1");
  });

  const closed = (name: string, text: (exe: string, entry: string) => string, exeName?: string) =>
    test(`fails closed: ${name}`, async () => {
      const { shimPath } = install(exeName, (exe, entry) => text(exe, entry));
      expect(await t3Command(shimPath, {}, true)).toBeNull();
    });

  test("fails closed: no file", async () => {
    expect(await t3Command(join(fresh(), "t3.cmd"), {}, true)).toBeNull();
  });
  closed("no :run", () => "@echo off\r\nexit /b 0\r\n");
  closed(":run is the last line", () => "@echo off\r\n:run");
  closed("the `t3 install` form", (exe) => `:run\r\n"${exe}" %*\r\n`);
  closed("a lone %", (exe) => `:run\r\n"${exe}" "C:\\x\\%PATH%\\e.js" %*\r\n`);
  closed("text after %*", (exe, entry) => `:run\r\n${runLine(exe, entry)} & calc\r\n`);
  closed("an exe that is a .cmd", (exe, entry) => `:run\r\n${runLine(exe, entry)}\r\n`, "t3.cmd");
  closed("a bad line after the first :run, a good one after the second", (exe, entry) =>
    [":run", "echo hi", ":run", runLine(exe, entry), ""].join("\r\n"),
  );

  test("fails closed: an exe path that is not absolute, for a file that exists", async () => {
    const local = mkdtempSync(join(process.cwd(), ".cli-test-"));
    try {
      const exe = touch(join(local, "t3.exe"));
      const { shimPath } = install(
        "t3.exe",
        (_e, entry) => `:run\r\n${runLine(relative(process.cwd(), exe), entry)}\r\n`,
      );
      expect(await t3Command(shimPath, {}, true)).toBeNull();
    } finally {
      rmSync(local, { recursive: true, force: true });
    }
  });

  test("fails closed: an exe that does not exist", async () => {
    const { shimPath, exe } = install();
    rmSync(exe);
    expect(await t3Command(shimPath, {}, true)).toBeNull();
  });
});

describe("t3Command with T3_BIN on Windows", () => {
  test("an .exe gives argv only, with no env", async () => {
    const exe = touch(join(fresh(), "t3.EXE"));
    expect(await t3Command(exe, { T3_BIN: exe }, true)).toEqual({ argv: [exe] });
  });

  test("anything else, or a missing .exe, is not available", async () => {
    const missing = join(fresh(), "t3.exe");
    expect(await t3Command(missing, { T3_BIN: missing }, true)).toBeNull();
    for (const name of ["t3.cmd", "t3.bat", "t3.ps1", "t3"]) {
      const path = touch(join(fresh(), name));
      expect(await t3Command(path, { T3_BIN: path }, true)).toBeNull();
    }
  });
});

describe("t3Command off Windows", () => {
  test("an executable file gives argv only", async () => {
    const path = touch(join(fresh(), "t3"));
    if (!WIN) await Bun.$`chmod 755 ${path}`;
    expect(await t3Command(path, {}, false)).toEqual({ argv: [path] });
  });
  test.skipIf(WIN)("a file that is not executable is not available", async () => {
    expect(await t3Command(touch(join(fresh(), "t3")), {}, false)).toBeNull();
  });
});

describe("modelCommand", () => {
  const found = (map: Record<string, string>) => (name: string) => map[name] ?? null;
  const npm = () => {
    const root = fresh();
    return { root, cmd: touch(join(root, "x.cmd")) };
  };
  const claudeExe = (root: string) => join(root, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
  const codexJs = (root: string) => join(root, "node_modules", "@openai", "codex", "bin", "codex.js");

  test("not Windows: the bare name", () => {
    expect(modelCommand("claude", false)).toEqual(["claude"]);
    expect(modelCommand("codex", false)).toEqual(["codex"]);
  });

  test("an .exe from PATH", () => {
    expect(modelCommand("claude", true, found({ claude: "C:\\bin\\claude.exe" }))).toEqual(["C:\\bin\\claude.exe"]);
    expect(modelCommand("codex", true, found({ codex: "C:\\bin\\codex.EXE" }))).toEqual(["C:\\bin\\codex.EXE"]);
  });

  test("claude.cmd: the claude.exe beside it, also for an upper case .CMD", () => {
    const { root, cmd } = npm();
    const exe = touch(claudeExe(root));
    expect(modelCommand("claude", true, found({ claude: cmd }))).toEqual([exe]);
    expect(modelCommand("claude", true, found({ claude: cmd.replace(".cmd", ".CMD") }))).toEqual([exe]);
  });

  test("claude.cmd with no file beside it is not available", () => {
    expect(modelCommand("claude", true, found({ claude: npm().cmd }))).toBeNull();
  });

  test("codex.cmd: node.exe from PATH and codex.js beside it", () => {
    const { root, cmd } = npm();
    const script = touch(codexJs(root));
    expect(modelCommand("codex", true, found({ codex: cmd, node: "C:\\node\\node.exe" }))).toEqual([
      "C:\\node\\node.exe",
      script,
    ]);
  });

  test("codex.cmd with no codex.js, or with a node that is not an .exe, is not available", () => {
    const { root, cmd } = npm();
    expect(modelCommand("codex", true, found({ codex: cmd, node: "C:\\node\\node.exe" }))).toBeNull();
    touch(codexJs(root));
    for (const node of ["C:\\node\\node.cmd", "C:\\node\\node.ps1", "C:\\node\\node.bat"])
      expect(modelCommand("codex", true, found({ codex: cmd, node }))).toBeNull();
    expect(modelCommand("codex", true, found({ codex: cmd }))).toBeNull();
  });

  test("a .ps1, a .bat or nothing found is not available", () => {
    expect(modelCommand("claude", true, found({ claude: "C:\\bin\\claude.ps1" }))).toBeNull();
    expect(modelCommand("claude", true, found({ claude: "C:\\bin\\claude.bat" }))).toBeNull();
    expect(modelCommand("codex", true, found({}))).toBeNull();
  });
});

describe("no resolver gives a command that starts with a script file", () => {
  const NAMES = ["x.cmd", "x.CMD", "x.bat", "x.cmd.", "x.cmd ", "x.ps1", "x.com", "x"];

  test("every result is null or starts with an .exe", async () => {
    const results: (Command | null)[] = [];
    for (const name of NAMES) {
      const root = fresh();
      const path = touch(join(root, name));
      results.push(await t3Command(path, { T3_BIN: path }, true));
      const exe = touch(join(root, "dir", name));
      const shimPath = join(root, "bin", "t3.cmd");
      touch(shimPath, shim(exe, "entry", shimPath, root));
      results.push(await t3Command(shimPath, {}, true));
      touch(join(root, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"));
      touch(join(root, "node_modules", "@openai", "codex", "bin", "codex.js"));
      const which = () => path;
      for (const pick of ["claude", "codex"] as const) {
        const argv = modelCommand(pick, true, which);
        results.push(argv && { argv });
      }
    }
    for (const r of results) if (r) expect(r.argv[0]).toMatch(/\.exe$/i);
  });
});

describe("t3Cli", () => {
  test("Windows resolves at each call, so a file that appears later is found", async () => {
    const path = join(fresh(), "later.exe");
    const cli = t3Cli({ T3_BIN: path }, true);
    expect((await cli()).command).toBeNull();
    touch(path);
    expect(await cli()).toEqual({ path, command: { argv: [path] } });
  });

  test("elsewhere the first answer holds", async () => {
    const path = join(fresh(), "t3");
    const cli = t3Cli({ T3_BIN: path }, false);
    expect((await cli()).command).toBeNull();
    touch(path);
    await Bun.$`chmod 755 ${path}`.quiet().nothrow();
    expect((await cli()).command).toBeNull();
  });
});

const READ_STDIN = `
let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => { stdin += d; });
process.stdin.on("end", () => {`;

/** A CommonJS script that answers like the CLI, with its argv and stdin as the answer. */
const fake = (answer: string) => `
const argv = process.argv.slice(2);
if (argv[1] === "status") process.exit(0);${READ_STDIN}
  const out = { argv, stdin };
  process.stdout.write(${answer});
});
`;

const CLAUDE = fake('JSON.stringify({ type: "result", is_error: false, structured_output: out })');
const CODEX = fake(
  'JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: JSON.stringify(out) } })',
);

const job = { guide: HOSTILE, input: HOSTILE, schema: { type: "object" } };

describe("the spawn gives the text byte for byte", () => {
  test("claude: the guide is one argv item", async () => {
    const script = touch(join(fresh(), "claude.cjs"), CLAUDE);
    const models = createModels({
      localConfig: () => null,
      appleHelper: null,
      command: (pick) => (pick === "claude" ? [process.execPath, script] : null),
    });
    const done = await models.run("claude", job).done;
    expect(done).toEqual({
      answer: {
        argv: [
          "-p",
          "--model",
          "haiku",
          "--effort",
          "medium",
          "--tools",
          "",
          "--system-prompt",
          HOSTILE,
          "--output-format",
          "json",
          "--json-schema",
          '{"type":"object"}',
          "--no-session-persistence",
          "--strict-mcp-config",
          "--setting-sources",
          "",
          "--disable-slash-commands",
        ],
        stdin: HOSTILE,
      },
    });
  });

  test.skipIf(!WIN)(
    "t3 on Windows: t3.cmd runs its exe, with the title in argv and the message on stdin",
    async () => {
      const root = fresh();
      const entry = touch(
        join(root, "entry.cjs"),
        `${READ_STDIN}
  const out = { argv: process.argv.slice(2), stdin, electron: process.env.ELECTRON_RUN_AS_NODE };
  process.stdout.write(JSON.stringify({ threadId: JSON.stringify(out) }));
});
`,
      );
      const shimPath = join(root, "bin", "t3.cmd");
      touch(shimPath, shim(process.execPath, entry, shimPath, root));
      const svc = sendService({
        cli: async () => ({ path: shimPath, command: await t3Command(shimPath, {}, true) }),
        hasThread: () => true,
        hasProject: () => true,
        run: runCli,
      });
      const res = await svc.routes["/t3/start"].POST(
        new Request("http://x/t3/start", {
          method: "POST",
          body: JSON.stringify({ projectId: "P", title: HOSTILE, message: HOSTILE }),
        }),
      );
      expect(res.status).toBe(200);
      const { threadId } = (await res.json()) as { threadId: string };
      expect(JSON.parse(threadId)).toEqual({
        argv: ["thread", "start", "--json", `--title=${HOSTILE}`, "P", "-"],
        stdin: HOSTILE,
        electron: "1",
      });
    },
    30_000,
  );

  test.skipIf(!WIN)(
    "codex on Windows: codex.cmd is never run, node.exe runs codex.js",
    async () => {
      const root = fresh();
      const marker = join(root, "marker");
      touch(join(root, "codex.cmd"), `@echo off\r\necho ran> "${marker}"\r\n`);
      touch(join(root, "node_modules", "@openai", "codex", "bin", "codex.js"), CODEX);
      const PATH = `${root}${delimiter}${process.env.PATH}`;
      const models = createModels({
        localConfig: () => null,
        appleHelper: null,
        command: (pick) => modelCommand(pick, true, (name) => Bun.which(name, { PATH })),
      });
      const done = await models.run("codex", job).done;
      expect(done).toMatchObject({ answer: { stdin: stdinFor("codex", HOSTILE, HOSTILE) } });
      const { argv } = (done as { answer: { argv: string[] } }).answer;
      expect([argv[0], argv.at(-1)]).toEqual(["exec", "-"]);
      expect(existsSync(marker)).toBe(false);
    },
    30_000,
  );
});
