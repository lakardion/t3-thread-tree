<p align="center"><img src="assets/icon.svg" alt="T3 thread tree app icon" width="128" height="128"></p>

# T3 thread tree

A live map of your [T3 Code](https://github.com/pingdotgg/t3code) threads.

T3 Code shows threads as a flat list. When agents launch threads, review PRs and work through PR stacks, a flat list does not show how the work fits together. This app shows the active threads as one tree, **Project › issue key › thread**, with a status and PR marks on each row. Click a thread to open it in T3 Code.

Use it as a Mac app or in a browser. The Mac app adds a Dock badge, notifications, a menu-bar entry and a small Up next window.

![The thread tree: projects, issue keys and threads, with status, PR marks and a PR stack](docs/hero.png)

## What you get

### See all your work in one tree

- **One tree for all projects.** Threads group by project, then by the first issue key in the title. Review threads go in a Reviews group. A thread with no group sits directly in its project. You can drag every group, the Reviews group and every loose thread, and "Last updated" sorts them together.
- **Status at a glance.** Each row starts with a status icon. Rows that wait for you show the wait time and a phrase, such as "Approval" or "Your turn".
- **PR marks and stacks.** Each row shows its PRs with checks, review, conflicts and merge marks. An open PR shows in blue. A draft PR shows in grey with a dashed border. Threads in one PR stack sit in one block, with numbered stops from the base branch to the top PR. A thread with a merged PR stays at its place in the stack, with a purple dot that has no number. A stack keeps its block while it has merged PRs, also when only one PR stays open. Click the merged count to fold the merged PRs into stacked purple dots with a caption, for example "3 merged". Close the stack block to keep only the threads of its two bottom open PRs. The other PRs show as stacked dots with a caption, for example "2 more". Click a pile to open it. Click a dot on the stack line to fold its part of the stack. In a long stack the stops overlap. They spread out when you point at them or move focus to them. The block shows the GitHub stack number at the far right. Click it to copy the number.
- **Workflow runs.** An active T3 workflow run shows as a row with step pills. A rail under it lists each step with its thread.
- **Lineage groups.** Threads that an agent launched sit in one group under the thread that started them. A folded group shows a count of its threads. Fold the group to hide them. A group that works on one Wayfinder map has an amber rail and the map name. When the first thread is settled, a header keeps its place.
- **PR graph.** The branch button in the top bar, the key `G`, Find, or PR graph in the Row menu of a group head opens a graph of PRs from the root branch, such as `main` or `master`. A scope menu picks what the graph shows. "All projects" shows each project in its own band, with its repo, root branch and counts. One project shows only that band. One map also shows its lanes. A sort menu orders the bands by title, by open PRs or by tree order. On the head of a group, the key `g` opens the PR graph of that group. Every Lineage group that has a live PR has this item, and the scope menu lists it under "Groups". The graph of a Lineage group has one band for each project of its threads. The graph shows gh stacks and marks for problems such as conflicts. Each PR links to GitHub and to its thread. A PR that only a review thread links shows a "review" mark. The merged PRs of a stack stay in the stack as a pile, which opens when you hover on it. When you hover on a PR, the other lanes dim. With no lanes, as at All or project scope, the other chains from the root branch dim. The list of problems and threads with no PR is folded under the graph. Open it when you need it. The keyboard moves through the graph: `j` and `k` go to the next and previous PR, `h` and `l` to its base and child, `a` and `A` to the next and previous PR with a problem, Enter opens the thread, `p` the PR, `s` the scope menu, and `r` refreshes.
- **One time on each row.** The age on a row is its Last run. "Last updated" sorts by the same time. A parent or a group takes the Last run of its newest thread that counts. Settled threads count only when all threads of the block are settled. Snoozed threads count only while "Show snoozed threads" is on. Point at the age to see which thread gives the time. A header shows no age, but its hover shows the same time. The row Details also show the status and the full time, so you can read them from the keyboard.
- **Choose how threads group.** Settings › Grouping lists the placement rules. Switch each rule on or off. Drag Reviews, PR stack and Issue key to reorder them. A line under the list tells what changes from the default placement. Changes apply at once.
- **Pins.** Pin a thread, group, PR stack, Reviews or project, so that it stays at the top of its list in every sort. Use Pin in the row menu (`⋯`), or press `p` on the focused row. A pinned row shows a rose pin; click it to unpin. A drag works inside the pinned part or inside the unpinned part. Unpin an item and it goes back to its old place. The browser saves the pins.
- **Live.** Changes arrive as T3 streams them. No polling, no reload.
- **Row menu.** Each row with an action has a `⋯` button. This includes thread, group, project, PR stack, Lineage and run rows. A row with no action has no `⋯` button. Click it, or press `m` on the row, to open a menu. Pin (or Unpin) is the first item. A thread row also has Settle, Send message and Start workflow. A group row or a project header that holds groups also has Collapse all (or Expand all). A key group row or a project header with a Linear link also has Open in Linear. The head of a group also has PR graph. A PR stack also has Start workflow. The key of an item shows at the right when it has one. The Open link stays on the row: the title of a thread or run row, or a link icon right after the name of a header row.
- **Narrow windows.** In a narrow window each row stays on one line. The title shortens, and its full text shows when you point at it. Less important parts hide first: the status phrase and extra PR chips, then the age. Below 480 px the title goes to its own line. Nested groups take less indent, and a long PR stack shows its first and last PR with a `+N` count between them. On a touch screen, buttons get a 44 px target at every width.
- **Stream recovery.** When live updates stop, a banner tells you that the rows can be out of date and shows the time of the last update. The page reconnects by itself. Click **Reconnect now** to try at once.

### Know what needs you

![The Needs you filter in dark mode, with Catch-up lines under the waiting rows](docs/needs-you.png)

- **Catch-up line.** Under each waiting or failed row, a model writes what the thread did and what it asks, with the answer options as chips.
- **Last message preview.** Put the pointer over a Catch-up line to see the end of the last message with Markdown formatting.
- **Needs you.** One filter keeps only the threads that wait for you: needs input, plan ready and your turn. The browser tab title, the Dock badge and the menu-bar list show the count. A your-turn thread counts, but it sends no notification.
- **Empty list.** When a filter hides every thread, the list says why and gives a button to show them again.
- **Open next.** The key `n` opens the thread that has waited longest.
- **Run questions and Paused runs.** A question from a T3 workflow, and a run that a failed step paused, also count as Needs you.
- **Triage mode.** The key `t` shows one card at a time for the waiting threads and runs. Reply, pick a chip, settle or snooze, each with one key. Answer a Run question, or resume or cancel a Paused run, from the same card. In a window below 720 px wide, the card is a drawer at the bottom of the window. Swipe it down to fold it to one line.

![Triage mode in dark mode, with a question and two answer chips](docs/triage.png)

- **Set up the Local model with an agent.** In Settings › Local model, the button "Set up with an agent" starts a T3 thread that installs Ollama and the model for you, and saves the config.

### Also

- **Narrow windows:** the top bar stays one row from 480 px up. Below 840 px, sort, layout and group go into one "Sort and layout" menu, and Triage and look-done show only the icon and the count.
- **Mac app:** Dock badge, notifications, a menu-bar entry and an Up next window (⌥⌘U) that stays on top.
- **Up next keys:** ⌥⌘U shows the Up next window and puts focus on the next thread, from any app. Press it again to hide the window. In the window, `j`/`k` move, Enter opens, `n` opens next and Esc hides.
- **App menu keys:** ⌘, opens Settings, and ⌘W closes the main window.
- **Review-pr workflow:** `bun run workflows:install` adds it. Start it from the Workflow menu of a row with a PR, or from Find. One agent reviews the PR in a worktree. It checks the PR against the docs of the repo and the issues of the PR. Then it asks you once. If you choose Post, it posts one review as a comment, with inline comments. It never approves and never requests changes. The `checks` setting adds rules: text, a file path or a skill name. A linked environment cannot read a local path.
- **Workflow settings:** Settings › Workflows has one fold for each workflow that reads settings from the T3 store. Edit text, numbers and switches, then click Save. "Use default" clears a value. The extra prompt adds one last agent step to each run.
- **Morning catch-up workflow:** at 09:00 on weekdays, one Run question lists the threads that look done, the threads that wait and the paused runs. Your answer settles or snoozes them.
- **Start a workflow:** type `>` in Cmd+K, or use Start workflow in the Row menu of a row or a PR stack, or the button of the Looks done list.
- **Wrap-up workflow:** `bun run workflows:install` adds it. Start it from the Looks done list. It settles the checked threads. Then it asks you once and removes the worktree and local branch of each thread whose PR merged. A thread with uncommitted changes, an open or closed PR, or new commits keeps its worktree and branch.
- **Suggested replies:** the send dialog offers reply chips, such as `commit push`, from the last agent message.
- **Looks done:** finds threads that look finished and settles them in one step, with undo. The eye button on a row shows the last message of the thread in the same dialog, with Markdown formatting, so you can examine the thread before you settle it.
- **Views:** Tree or Flat, group by T3 project, Linear project or status, and drag rows into your own order. "Collapse all" and "Expand all" fold every group in the tree, and every Lineage group and Linear section in the flat view.
- **Find and keys:** Cmd+K searches all threads. A Settings switch makes Enter show the thread in the tree, and Cmd+Enter open it in T3 Code. The row keys act on the row under the mouse, or on the focused row when you moved focus last. Press `e` on a row to settle it, and Cmd+Z or Undo to bring it back to its place in the tree. `,` opens Settings, and `d` opens Looks done. Hold Alt/Option to see the keys next to the controls, and a bar with the other keys. When you close a dialog, Triage or Settings, focus goes back to where you were.
- **Key list:** press `?` to see every key, grouped by place. The place you are in comes first: the page, a row, a header, Triage, Find or the PR graph. Settings › Keys opens the same list.

[SPEC.md](SPEC.md) gives the full rules for each feature.

## Getting started

### 1. Check what you need

- A Mac with Apple Silicon.
- [T3 Code](https://github.com/pingdotgg/t3code), installed and running on the same Mac. The app reads `~/.t3/userdata` and sends messages with the `t3` CLI in `~/.t3/bin/t3`.

### 2. Install the app

Download the `.dmg` of the latest release from the [Releases page](https://github.com/lakardion/t3-thread-tree/releases/latest). Open it and drag **T3 Thread Tree** to `/Applications`.

### 3. Open the app the first time

The app is not notarized by Apple. It has an ad-hoc signature, not a Developer ID signature. Thus macOS blocks it at the first open and says that it cannot check the app. To open it:

1. Open the app one time, and close the warning.
2. Open System Settings › Privacy & Security.
3. Scroll to "T3 Thread Tree was blocked" and click **Open Anyway**. Confirm with your password or Touch ID.

Or remove the quarantine mark in Terminal, then open the app as usual:

```sh
xattr -dr com.apple.quarantine "/Applications/T3 Thread Tree.app"
```

Do this step again only when you install a new `.dmg` by hand. The app can also update itself in place (see [Updates](#updates)). An update from the app does not need this step again.

### 4. Connect the app to T3

The app needs a T3 token. Run this command in Terminal. It copies a new token to the clipboard:

```sh
~/.t3/bin/t3 auth session issue --scope orchestration:read --scope orchestration:operate --scope filesystem:read --label thread-tree --ttl 52w --token-only | pbcopy
```

In the app, click the cog to open Settings. Open the **T3 token** fold, paste the token and save. The tree shows at once.

The scopes:

- `orchestration:read` shows the tree.
- `orchestration:operate` lets you settle and snooze threads.
- `filesystem:read` lets the app fill the fields when you start a workflow, and find the workflow settings. Without it, the rest of the app works.

The token is valid for 52 weeks. When it expires, the app shows a banner. Issue a new token and paste it again.

### 5. Turn on the Catch-up (optional)

The Catch-up writes a short line under each waiting thread. A model writes it. Choose one:

- **Claude or Codex:** install the `claude` or `codex` CLI and log in. The app finds it.
- **A local model**, such as Ollama. See [Local model setup](docs/local-model.md).
- **The Apple model**, on macOS 26.4 or later. See [Apple model setup](docs/apple-model.md).

Then open Settings › **Catch-up**, turn on the switch and pick the model. The Apple model and a local model keep thread text on your Mac. Claude and Codex send it to their provider.

### 6. Link Linear (optional)

Issue keys can link to Linear, and the tree can group by Linear project and milestone. See [Linear setup](docs/linear.md).

### 7. Install the repo workflows (optional)

The repo holds general T3 Code workflows. To install them, you need a clone of the repo and [Bun](https://bun.sh). See [Workflows setup](docs/workflows.md).

- **land-stack** lands a PR stack from the bottom, one PR at a time, with squash merges. It asks you only when a PR needs you. It needs the [`gh stack`](https://github.com/github/gh-stack) extension.
- **morning-catch-up** runs at 09:00 on weekdays, T3 server time. A private wrapper changes the time (see [Workflows setup](docs/workflows.md)). Its agent steps need the repo checkout to be a T3 project.
- **pr-comments** checks each open review comment of a PR with a critic agent, fixes the valid ones in a new worktree, and asks you before it pushes. It writes reply drafts and posts nothing.

### Updates

The app checks GitHub Releases. When a new version exists, the app menu, the menu-bar menu and Settings show **Update and restart**.

### Use it in a browser

The browser version runs from source and needs [Bun](https://bun.sh). See [Contributing](#contributing).

## Custom steps

Two ways let you add steps to a workflow of this repo. This is optional. The `t3` CLI must be installed.

**Way 1: the extra prompt.** A workflow that has an `extra-prompt` setting shows it in Settings › Workflows. Write text there. The workflow runs one last agent step with that text in each run. Click "Use default" to remove it.

**Way 2: a private workflow file.** Put your own file in `~/.t3/workflows/`. The file imports the repo workflow, invokes it, and adds steps after it.

1. Link the `workflows/` folder of this repo as a subfolder of `~/.t3/workflows/`, for example `~/.t3/workflows/t3-thread-tree/`. T3 does not load a subfolder on its own.
2. For a repo workflow that you use as it is, add a top-level file that has one line: `export { default } from "./t3-thread-tree/land-stack.ts";`
3. For a repo workflow that you extend, write a private file instead of that line. Do not keep both. T3 holds back a workflow that two files define.

```ts
import landStack from "./t3-thread-tree/land-stack.ts";
const { workflow, invoke, step, stop } = T3;

const withWiki = workflow(
  "land-stack-wiki",
  { version: 1, payload: landStack.payload },
  Effect.fn(function* (payload) {
    const ended = yield* invoke("land", landStack, payload);
    if (ended.outcome !== "completed") return yield* stop(`land-stack ${ended.outcome}`);
    yield* step("wiki-log", { returns: Schema.Void }, writeWikiLog(ended.value));
  }),
);

/* Export the repo definition too: a reload of this file does not run the cached import again. */
export default [landStack, withWiki];
```

`writeWikiLog` is your own helper. The child run shows under the parent run. When you edit the repo file, restart T3 Code.

## Contributing

### Requirements

- [Bun](https://bun.sh) 1.3 or later.
- T3 Code running on the same machine.
- For the desktop app: macOS on Apple Silicon.
- To build the Apple model helper: Command Line Tools with the macOS 26.4 SDK or later.
- To run `bun run screenshots`: Google Chrome.

### Set up

```sh
bun install
```

Start the app with `bun start`, and paste a T3 token in Settings › T3 token, as in [Getting started](#4-connect-the-app-to-t3). The server keeps the token in `~/.config/t3-thread-tree/token`. The desktop app keeps its data in `~/Library/Application Support/T3 Thread Tree/`.

A `.env` file in the repo gives fallback values. A value saved in Settings wins.

| Variable                                             | Use                                                            |
| ---------------------------------------------------- | -------------------------------------------------------------- |
| `T3_TOKEN`                                           | The T3 token, when no token is saved.                          |
| `T3_BIN`                                             | The path of the `t3` CLI. The default is `~/.t3/bin/t3`.       |
| `LINEAR_WORKSPACE`, `LINEAR_TEAMS`, `LINEAR_API_KEY` | Linear links and grouping. See [Linear setup](docs/linear.md). |
| `PORT`                                               | The server port. The default is `4773`.                        |

### Run

```sh
bun start
```

Open <http://127.0.0.1:4773>. The app starts even when T3 is not running. Until T3 is back, the page shows the last tree, greyed.

- `bun run desktop` opens the desktop window from source.
- `bun run demo` serves made-up data at <http://127.0.0.1:4774>, with no T3. Set `CLIS=0` to offer no CLI model, `PUSH=1` to fake a live change every 3 seconds, `SEND=failed` to make a send fail, `SETTLE=failed` to make a settle fail, and `T3CLI=0` to show the `t3` CLI as missing. Set `GRAPH=fail` to make one PR key query of a map scope fail, and `GRAPH=down` to make the PR graph answer that T3 is down for every scope.
- `bun run desktop:demo` shows the demo in the desktop window.

### Commands

```sh
bun test                 # unit tests
bun run typecheck        # types
bun run lint             # oxlint
bun run fmt              # oxfmt, writes fixes
bun run check            # all of the above, as CI runs it
bun run build:sidecar    # compiles the server (macOS arm64)
bun run build:apple-helper  # compiles the Apple model helper (macOS 26.4 SDK)
bun run desktop:install  # builds and installs the app in /Applications
bun run desktop:dmg      # builds the .dmg in release/
bun run release          # builds the .dmg and .zip and creates the GitHub release
bun run workflows:install  # installs the repo workflows in ~/.t3/workflows/
bun run screenshots      # writes the framed README screenshots in docs/ from the demo data (needs Google Chrome)
```

`bun run desktop:install` replaces the app in `/Applications`. Quit the app first.

CI runs `bun run check` and `bun run build:sidecar` on every pull request. A pull request merges only when it passes.

### Rules for a change

- [SPEC.md](SPEC.md) defines the behavior, [DESIGN-SPEC.md](DESIGN-SPEC.md) the visual design, and [GLOSSARY.md](GLOSSARY.md) the terms. Update them with the code.
- When a change adds or changes a feature that the user sees, update this README in the same change. Write in ASD-STE100 Simplified Technical English.
- When the UI changes, run `bun run screenshots` to make the screenshots again.

### How it works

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
