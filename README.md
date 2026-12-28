<p align="center"><img src="assets/icon.svg" alt="T3 thread tree app icon" width="128" height="128"></p>

# T3 thread tree

A live map of your [T3 Code](https://github.com/pingdotgg/t3code) threads.

T3 Code shows threads as a flat list. When agents launch threads, review PRs and work through PR stacks, a flat list does not show how the work fits together. This app shows the active threads as one tree, **Project › group › thread**, with a status and PR marks on each row. Click a thread to open it in T3 Code.

Use it as a Mac app, a Windows app or in a browser. The apps add a Dock or taskbar badge, notifications, a menu-bar or tray entry and a small Up next window.

![The thread tree: projects, groups and threads, with status, PR marks and a PR stack](docs/hero.png)

## Features

- **One live tree.** Threads group by project, review and PR stack. Changes arrive as T3 streams them, with no reload.
- **Status and PR marks.** Each row shows its status, its wait time, and its PRs with checks, review and conflict marks.
- **PR stacks and the PR graph.** Threads of one PR stack sit in one block. The PR graph (`G`) shows all PRs from the root branch, with the problems marked.
- **Lineage and workflow runs.** Threads that an agent launched sit under the thread that started them. A thread started by hand in a T3 group sits under the first thread of that group. A workflow run shows its steps.
- **Needs you.** The "Needs you" view keeps only the threads that wait for you. The Dock or taskbar badge and the tab title show the count. `n` opens the thread that waited longest.
- **Catch-up line.** A model writes one line under each waiting thread: what it did and what it asks.
- **Triage mode.** `t` shows one card at a time. Reply, pick an answer, settle or snooze with one key.
- **Looks done.** Find the threads that look finished and settle them in one step, with undo.
- **Your own order.** Pin rows, drag rows, and pick the grouping rules in Settings.
- **Right-click menus.** Right-click a PR, an issue key or a stack number to copy its link, number or Markdown. Right-click a row for its actions.
- **Keyboard first.** Cmd+K (Ctrl+K on Windows) finds any thread. Press `?` to see every key.
- **Workflows (experimental).** Land a PR stack, review a PR, address PR comments and run a morning catch-up. Settings tells what each workflow does and what it needs. See [Workflows setup](docs/workflows.md).

![The Needs you filter in dark mode, with Catch-up lines under the waiting rows](docs/needs-you.png)

![Triage mode in dark mode, with a question and two answer chips](docs/triage.png)

[SPEC.md](SPEC.md) gives the full rules for each feature.

## Install

### Mac

You need a Mac with Apple Silicon, and [T3 Code](https://github.com/pingdotgg/t3code) installed and running on the same Mac.

1. Download the `.dmg` from the [latest release](https://github.com/lakardion/t3-thread-tree/releases/latest). Drag **T3 Thread Tree** to `/Applications`.
2. Remove the quarantine mark:

   ```sh
   xattr -dr com.apple.quarantine "/Applications/T3 Thread Tree.app"
   ```

> [!WARNING]
> The app is not notarized. Without step 2, macOS blocks the first open. You can also click **Open Anyway** in System Settings › Privacy & Security. Updates from the app menu do not need this step again.

### Windows

You need Windows x64, and T3 Code installed and running on the same PC.

1. Download `T3 Thread Tree Setup <version>.exe` from the [latest release](https://github.com/lakardion/t3-thread-tree/releases/latest) and run it.
2. If SmartScreen blocks it, click **More info**, then **Run anyway**. The installer is not signed.

The app has the same features as on a Mac, without the Apple model. The close button hides the window to the tray. To quit, right-click the tray icon and click **Quit**.

## Connect to T3

Copy a new T3 token to the clipboard:

```sh
~/.t3/bin/t3 auth session issue --scope orchestration:read --scope orchestration:operate --scope filesystem:read --label thread-tree --ttl 52w --token-only | pbcopy
```

On Windows, run this in PowerShell:

```powershell
~/.t3/bin/t3.cmd auth session issue --scope orchestration:read --scope orchestration:operate --scope filesystem:read --label thread-tree --ttl 52w --token-only | clip
```

In the app, open Settings (the cog), open **T3 token**, paste the token and save. The tree shows at once. The token is valid for 52 weeks.

## Optional setup

- **Catch-up:** log in to the `claude` or `codex` CLI, or set up a [local model](docs/local-model.md) or the [Apple model](docs/apple-model.md) (Mac only). Then turn it on in Settings › Catch-up.
- **Linear:** link issue keys and group by Linear project. See [Linear setup](docs/linear.md).
- **Workflows:** install the repo workflows from the app and add your own steps. See [Workflows setup](docs/workflows.md).

> [!NOTE]
> The Apple model and a local model keep thread text on your machine. Claude and Codex send it to their provider.

## Run from source

Use the browser version or work on the app. See [CONTRIBUTING.md](CONTRIBUTING.md).
