# Workflows setup

Workflows are experimental. They can change or break between releases.

The repo holds general T3 Code workflows in `workflows/`. They need only T3, git and `gh`.

## The workflows

- **land-stack** lands a PR stack from the bottom, one PR at a time, with squash merges. It asks you only when a PR needs you. It needs the [`gh stack`](https://github.com/github/gh-stack) extension.
- **review-pr** reviews a PR in a worktree, against the docs of the repo and the issues of the PR. Then it asks you once. If you choose Post, it posts one review as a comment, with inline comments. It never approves and never requests changes. The `checks` setting adds rules: text, a file path or a skill name. A linked environment cannot read a local path.
- **pr-comments** checks each open review comment of a PR with a critic agent, fixes the valid ones in a new worktree, and asks you before it pushes. It writes reply drafts and posts nothing.
- **morning-catch-up** runs at 09:00 on weekdays, T3 server time. One Run question lists the threads that look done, the threads that wait and the paused runs. Your answer settles or snoozes them. Its agent steps need the repo checkout to be a T3 project. To turn off the schedule, switch on "Pause schedule" in Settings › Workflows. A start by hand still runs.
- **wrap-up** works on the threads that you check in the Looks done list. It asks you once, then removes the worktree and local branch of each thread whose PR merged, and settles all the threads. A thread with uncommitted changes, an open or closed PR, or new commits keeps its worktree and branch.

Start a workflow from the Row menu of a row or a PR stack, from the Looks done list, or type `>` in Cmd+K (Ctrl+K on Windows).

Settings › Workflows lists every workflow. Click the eye of a workflow to see what it does, its start input, its trigger, its settings and what it needs. A workflow that reads settings from the T3 store also has a fold. Edit the values, then click Save. "Use default" clears a value.

To describe your own workflow, put a `/** */` comment directly above `export default workflow(` in its top-level file. Write what it does first. Then write a line `Needs:` and one `- ` line for each thing it needs:

```ts
/**
 * Posts a digest of the threads that changed since the last run.
 *
 * Needs:
 * - gh with access to the repo
 */
export default workflow("digest", options, body);
```

## Install in the app

1. In T3 Code, turn on Settings › Labs › Workflows.
2. In T3 Thread Tree, open Settings › Workflows and click Install. You can also click Install in Cmd+K (Ctrl+K on Windows), after you type `>`, when no workflow shows.

The app links its own copy of the workflows into `~/.t3/workflows/` (or `T3CODE_WORKFLOWS`). T3 lists them in a moment.

The app never changes a link to a checkout. Settings shows the path of that checkout. To switch to the app copy, remove the link `t3-thread-tree` yourself, then click Install.

On Windows the link is a directory junction. Remove it in PowerShell with `cmd /c rmdir "$env:USERPROFILE\.t3\workflows\t3-thread-tree"`. This removes the link, not the checkout. If `T3CODE_WORKFLOWS` is set, use that folder in place of `$env:USERPROFILE\.t3\workflows`.

After an app update, the app updates the install at its start. Restart T3 Code to load the updated workflows.

## Install from a checkout

Use this to work on the workflows. It changes what the app shows only when you install from the checkout.

1. In T3 Code, turn on Settings › Labs › Workflows.
2. Clone the repo and run `bun install`.
3. In the main checkout, not in a worktree, run this command:

   ```sh
   bun run workflows:install
   ```

The command links `workflows/` as the subfolder `t3-thread-tree` of `~/.t3/workflows/` (or of `T3CODE_WORKFLOWS`). Then it writes one small top-level file per repo workflow, which T3 loads. It does not change your own files.

## Update a checkout

After a pull, run `bun run workflows:install` again. It adds new workflows and removes the files of deleted ones. Then restart the T3 server: T3 reloads only the top-level files, not the subfolder. This holds for `t3-thread-tree/lib/` too.

## Add your own steps

Two ways let you add steps to a repo workflow.

**The extra prompt.** A workflow that has an `extra-prompt` setting shows it in Settings › Workflows. Write text there. The workflow runs one last agent step with that text in each run. Click "Use default" to remove it.

**A private workflow file.** Replace the top-level file of the repo workflow with your own file. Import the repo workflow from `./t3-thread-tree/<name>.ts`, `invoke` it, and export both definitions. The command then writes no file for that workflow. Do not keep both files: T3 holds back a workflow that two files define.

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

## Change the time of a workflow

The morning catch-up workflow runs at 09:00 on weekdays. To stop the runs without a change of time, switch on "Pause schedule" in Settings › Workflows. A start by hand still runs. To change the time, write your own top-level file `morning-catch-up.ts`. Import the options and the body from `./t3-thread-tree/lib/morning-catch-up.ts` and set your own trigger:

```ts
import { body, options } from "./t3-thread-tree/lib/morning-catch-up.ts";

const { workflow, daily } = T3;

export default workflow(
  "morning-catch-up",
  { ...options, triggers: [daily("07:30", { weekdays: [1, 2, 3, 4, 5] })] },
  body,
);
```

The install command then keeps your file and writes no entry for this workflow. Restart the T3 server after you edit it.
