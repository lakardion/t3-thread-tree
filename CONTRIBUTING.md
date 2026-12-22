# Contributing

## Requirements

- [Bun](https://bun.sh) 1.3 or later.
- [Node](https://nodejs.org) 22.18 or later: two test files run the workflow helpers under `node`.
- T3 Code running on the same machine.
- For the desktop app: macOS on Apple Silicon, or Windows x64.
- To build the Apple model helper: Command Line Tools with the macOS 26.4 SDK or later.
- To run `bun run screenshots`: Google Chrome.

## Set up

```sh
bun install
```

Start the app with `bun start`, and paste a T3 token in Settings › T3 token, as in [Connect to T3](README.md#connect-to-t3). The server keeps the token in `~/.config/t3-thread-tree/token`. The desktop app keeps its data in `~/Library/Application Support/T3 Thread Tree/`, or `%APPDATA%\T3 Thread Tree\` on Windows.

A `.env` file in the repo gives fallback values. A value saved in Settings wins.

| Variable                                             | Use                                                                                                                                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `T3_TOKEN`                                           | The T3 token, when no token is saved.                                                                                              |
| `T3_BIN`                                             | The path of the `t3` CLI. The default is `~/.t3/bin/t3`. On Windows, it must name an `.exe`; the default reads `~/.t3/bin/t3.cmd`. |
| `LINEAR_WORKSPACE`, `LINEAR_TEAMS`, `LINEAR_API_KEY` | Linear links and grouping. See [Linear setup](docs/linear.md).                                                                     |
| `PORT`                                               | The server port. The default is `4773`.                                                                                            |

## Run

```sh
bun start
```

Open <http://127.0.0.1:4773>. The app starts even when T3 is not running. Until T3 is back, the page shows the last tree, greyed.

- `bun run desktop` opens the desktop window from source.
- `bun run demo` serves made-up data at <http://127.0.0.1:4774>, with no T3. Set `CLIS=0` to offer no CLI model, `PUSH=1` to fake a live change every 3 seconds, `SEND=failed` to make a send fail, `SEND=answered` to make a send answer a question, `SETTLE=failed` to make a settle fail, and `T3CLI=0` to show the `t3` CLI as missing. Set `GRAPH=fail` to make one PR key query of a map scope fail, and `GRAPH=down` to make the PR graph answer that T3 is down for every scope.
- `bun run desktop:demo` shows the demo in the desktop window.

## Stress and bench

Set `STRESS_LIVE` to run the demo on seeded synthetic threads: `STRESS_LIVE=50 STRESS_SETTLED=1300 STRESS_STACKS=0.16 bun run demo`. The other knobs:

- `STRESS_SETTLED`: the settled threads in memory.
- `STRESS_STACKS`: the share of threads in PR stacks, 0 to 1.
- `STRESS_PUSH_MS`: the time between pushes. Each push changes one thread. The default is `1000`.
- `STRESS_CHURN=1`: a push adds a thread or settles one.
- `STRESS_SEED`: the seed. The default is `1`.

`bun run scripts/bench.ts A B C --seconds 30 --out bench.json` measures the scenarios A (50 live, 1,300 settled), B (200, 3,000) and C (500, 5,000). `S` (200, 600) puts every thread in a stack, to load the stack topology. It starts the real server on a stub T3, the demo and Chrome, and prints one JSON object per scenario and a table. `--churn` makes every push add or settle a thread, as `STRESS_CHURN=1` does. `--motion` runs Chrome without reduced motion, so pushes run View Transitions, and the table then shows transitions per push. `L` (1,000, 5,000) is the large case. `--layout tree|flat` and `--group none|status|linear` set the page layout and grouping before the load. The table also shows the first open commit, the longest task, the mounted rows, the DOM nodes, and the Collapse all and Expand all task times (with `--group status`, a round toggles every section). `T` is a tiny scenario for a quick check. One run at a time: a lock folder in the temp folder holds other runs back. The data is synthetic. The child processes get a temp folder as `HOME`.

## Commands

```sh
bun test                 # unit tests
bun run typecheck        # types
bun run lint             # oxlint
bun run fmt              # oxfmt, writes fixes
bun run check            # all of the above, as CI runs it
bun run build:sidecar    # compiles the server (macOS arm64); add "windows" for Windows x64
bun run build:apple-helper  # compiles the Apple model helper (macOS 26.4 SDK)
bun run desktop:install  # builds and installs the app in /Applications
bun run desktop:dmg      # builds the .dmg in release/
bun run desktop:win      # builds the Windows installer in release/
bun run release          # builds the .dmg and .zip and creates the GitHub release
bun run workflows:install  # installs the repo workflows in ~/.t3/workflows/
bun run screenshots      # writes the framed README screenshots in docs/ from the demo data (needs Google Chrome)
```

`bun run desktop:install` replaces the app in `/Applications`. Quit the app first.

CI runs `bun run check`, `bun run build:sidecar` and `bun run build:sidecar windows` on every pull request. A second job runs `bun run check` on Windows. A pull request merges only when both pass.

## Rules for a change

- [SPEC.md](SPEC.md) defines the behavior, [DESIGN-SPEC.md](DESIGN-SPEC.md) the visual design, and [GLOSSARY.md](GLOSSARY.md) the terms. Update them with the code.
- Write docs in ASD-STE100 Simplified Technical English.
- When the UI changes, run `bun run screenshots` to make the screenshots again.

## How it works

```
T3 Code ──WebSocket (orchestration.subscribeShell)──▶ Bun server ──SSE (/events)──▶ React page
statev2.sqlite (read-only) ──launch lineage──────────▶
```

- `src/server/t3.ts` holds the T3 stream: a small Effect RPC client and a lenient decoder. T3's protocol is internal, so all protocol code stays in this one module.
- `src/server/lineage.ts` reads `statev2.sqlite`, read-only, for launch lineage and the last message of each thread.
- `src/server/model.ts` runs every model call, such as the Catch-up.
- `src/server/build-tree.ts` applies the tree rules. It is a pure function, and `bun test` covers it.
- `src/server.ts` builds the tree again on each change and pushes it over Server-Sent Events.
- `src/page/` is a React, Tailwind and shadcn page, bundled by Bun's HTML imports. There is no Vite and no build step.
- `src/shared/` holds the types and logic that the server and the page share.

The app writes to T3 in two ways. A send or a workflow start runs the `t3` CLI. Settle, unsettle and snooze go over the stream, with the `orchestration:operate` scope of the token.

The desktop app is Electron. `src/desktop/main.ts` starts the compiled server as a child process and loads the page in the window. electron-builder packages and signs the app ad-hoc.
