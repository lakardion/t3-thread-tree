# T3 thread tree: build spec

A local webapp, also packaged as a macOS desktop app and as a Windows desktop app. It shows the active T3 Code threads as one live tree: Project › group › thread. Each node shows its status and its PR stack. A click on a node opens the thread in T3 Code. The app writes to T3 only through a send or a start that the user confirms.

Terms are defined in [GLOSSARY.md](GLOSSARY.md). Each section links the ticket that holds the full decision and its reasons. When this spec and a ticket do not agree, this spec wins: it includes the later changes.

## Scope

- In scope: the threads of the local T3 environment (`~/.t3/userdata`), live updates, "open in T3", and a send of a message to one thread and a start of a thread in a project, through the `t3` CLI.
- In scope, desktop: a macOS (Apple Silicon) app with its own window, a Dock badge, notifications and a menu-bar entry. Also a Windows x64 app at parity with macOS: its own window, a taskbar badge, notifications and a tray icon (see "Desktop app" › Windows differences).
- Out of scope: settle, snooze, interrupt, approve or deny a request, archive; a send to several threads at once; threads from linked T3 environments on other machines; any change to T3 Code itself; launch at login; Linux, Windows arm64 and Intel Mac builds; T3 Code inside WSL; Developer ID signing, notarization and Windows code signing.
- `~` is the home folder on each OS: `%USERPROFILE%` on Windows. The default paths in this spec are the same on both.

## Runtime and stack

Source: [How does the standalone app run, and on which stack?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/tickets/006-runtime-and-stack.md), research on branch `research/frontend-framework`.

- **Start:** one command, `bun start`, in the repo. It serves the page and the API on `http://127.0.0.1:4773`. The page uses relative URLs. The app stops when the terminal closes.
- **Backend:** Bun 1.3 and TypeScript, with no framework.
  - `Bun.serve` serves the page (HTML import) and `GET /events` (SSE).
  - The Bun WebSocket client holds the T3 shell stream.
  - `bun:sqlite` reads `statev2.sqlite` in read-only mode for the launched-thread lineage.
- **Frontend:** React 19, Tailwind v4 (`bun-plugin-tailwind` through `bunfig.toml`) and shadcn components (Radix), built by Bun HTML imports. No Vite. `tsc --strict` checks the types.
- **Shared type:** one `Tree` type in a shared module. The backend and the page both import it.

## Data source

Source: [How can a local process read T3 thread data live?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/tickets/001-data-source-for-local-reader.md), research on branch `research/data-source`.

1. Read `~/.t3/userdata/server-runtime.json` to get `origin` (the port can change at each T3 start). Read `~/.t3/userdata/environment-id` to get the environment id for the deep links.
   - The folder is `T3_USERDATA`, else `~/.t3/userdata`.
2. Open `ws://127.0.0.1:<port>/ws?orchestrationProtocol=2` with the header `Authorization: Bearer <token>`.
3. Call `orchestration.subscribeShell` with `omitIdleSubagents` and `omitOlderSettled` off. The protocol is Effect RPC with JSON frames. Write the small frame handler by hand; the T3 packages are private.
4. Stream items:
   - `snapshot` holds `projects`, `threads` and `archivedThreads`. Only the first `snapshot` of a connection is the full state. Later `snapshot` items (with `resolvedRepositoryIdentityRoots`) carry project metadata and empty thread lists; merge their projects and do not clear the thread map.
   - `thread.updated` holds the full thread, not a patch.
   - `thread.removed`, `project.updated` and `project.removed` also arrive.
5. Ignore archived threads (`archivedThreads`, and items with `location: "archive"`). The app never shows them.
6. Decode leniently: the protocol is internal to T3, and many fields are optional. Keep the stream code in one module, so a protocol change breaks only that module.

### Token

- The user issues the token once with `~/.t3/bin/t3 auth session issue --scope orchestration:read --scope orchestration:operate --scope filesystem:read --label thread-tree --ttl 52w --token-only | pbcopy`. `pbcopy` puts the token on the macOS clipboard. On Windows, the user runs the same command in PowerShell with `~/.t3/bin/t3.cmd` and `clip` in place of `~/.t3/bin/t3` and `pbcopy`. `~` does not expand in cmd.exe.
- The user pastes it in the "T3 token" password field of the Settings panel. The page sends `POST /token` with `{"token": "…"}` (JSON only, so a cross-site form cannot send it). The server checks it (one line, at most 4096 bytes), writes it to the token file (mode `0600` on macOS), drops the open socket and connects again. The user can replace it at any time.
- **Token file:** `T3_TOKEN_FILE`, else `~/.config/t3-thread-tree/token`. When the file holds no token, `T3_TOKEN` from the env is the fallback.
- **File modes.** Each `0600` in this spec applies on macOS only. Windows has no such mode. The access list of the user profile folder protects the secret files there, as in T3 Code. The app sets no access list and does not encrypt.
- With no token, the tree `conn` is `no-token`. If T3 rejects the token (HTTP 401), it is `unauthorized`. Both banners link to the token field.

### T3 not running, or restarted

- The backend starts even when T3 is not running.
- Every 3 s, it reads `server-runtime.json` again and tries to connect.
- While T3 is down, the page keeps the last tree, greyed, with the banner "T3 not running: last update HH:MM".
- Each new connection takes a fresh snapshot, and its first `snapshot` item replaces the whole thread map. Do not use `afterSequence`.

### Project icons

- A project shows one icon: its custom icon (`projectIcon` of the T3 project), else its favicon file, else the name monogram. "No project" always shows the ghost.
- The server draws a custom icon as a 16 px SVG (Lucide name from the Lucide version of T3, which still has the brand icons, emoji or monogram text; an unknown Lucide name draws a folder). For a project with no custom icon and a folder, it sends `assets.createUrl` with `{ resource: { _tag: "project-favicon", cwd } }` and reads the signed URL on the T3 origin with no token. A 404 or a body that is not an image means no favicon.
- The server refreshes each favicon every 10 minutes, as long as T3 holds a found one. A failed call keeps the held image and tries again after 60 s.
- The tree has `projectIcons`: T3 project id to image URL. The route `/project-icon?id=<id>&v=<hash>` serves the image with `Cache-Control: private, max-age=31536000, immutable` when `v` is the held hash, else `no-store`, `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:`. It answers 400 with no `id` and 404 with no image.
- The page shows the image where it shows a project icon. With no entry, or when the image fails to load, it draws the name monogram. A Linear project header has no T3 project id and keeps the name monogram. The left edge keeps the name color.

## Run questions

A **Run question** and a **Paused run** wait for the user, as threads do (see GLOSSARY.md). The app shows them with the threads that need the user. They add no row to the tree. A run that has a step thread has its own row (see "Runs in the tree").

### Data

- The client sends a second request on the socket: `workflows.subscribe`, request id `"w"`, payload `{}`. Each chunk of it holds full `WorkflowRunsSnapshot` values. The newest one replaces the state. No merge.
- The client sends each chunk's `Ack` with the chunk's own `requestId`. The shell stream keeps id `"1"`. An `Exit` for `"w"` (an old T3 with no workflows) is logged and keeps the socket open. The runs list then stays empty. Only an `Exit` of `"1"` closes the socket.
- `runItems` makes the items. Each entry of `questions` gives a **Run question**. A run with `status` `paused` and `resumesAt` null gives a **Paused run**. Other runs, `skipped` runs and ended runs give nothing.
- A **Run question** has the id `q:<runId>:<name>`, the question title, the choices, its Wait from `askedAt`, and `threadHref` (`t3code://threads/<environmentId>/<threadId>` of the run's latest agent thread, or null). A null `environmentId` means this environment. The workflow name and run title come from the run in the same snapshot; with no run they are the run id.
- A **Paused run** has the id `p:<runId>`, the run title, `detail`, `retired`, and its Wait from `updatedAt`.
- The **Catch-up line** is the question title, or the first line of `detail`. No model call.
- The tree has `runs`: the list of items, or null until the first workflows snapshot. The page sets its notification baseline from the first list that is not null.
- **Open in T3.** The link is `<T3 origin>/workflows?run=<runId>`. The T3 desktop app opens only `t3code://new` and `t3code://threads/…`, so a `t3code://workflows` link would do nothing. The page opens it in a new window; the desktop app hands it to the system browser.

### Routes

All three take JSON only (415 for another content type, 400 for a bad body) and answer 204. A failure answers 502 with the T3 message; a missing scope names the fix, as for settle.

- `POST /t3/workflows/answer` with `{ runId, name, choice, reason? }` calls `workflows.answer`. The server sends `reason` only when it is not blank.
- `POST /t3/workflows/resume` with `{ runId }` calls `workflows.resume`.
- `POST /t3/workflows/cancel` with `{ runId }` calls `workflows.cancel`. T3 can take 30 s to cancel. A call that times out answers 202: the next snapshot settles it.

### Where they show

- **Needs you.** Each item counts in the Needs-you badge, the tab title, the Dock badge and the menu-bar list. The "Needs you" view and the tree do not change.
- **Open next queue.** Items and threads mix, oldest Wait first. The skip memory keys an item by `id` and `since`: `runId` + `name` + `askedAt` for a question, `runId` + `updatedAt` for a paused run. Open next opens the run page.
- **Triage card, Run question.** It has the layout of the thread card. The header has the `Workflow` icon and "Run question" in the plan color, "· <workflow>", the Wait, the count and Close. Then the question title and, in muted text, the run title. The choices show as numbered chips. A click or the keys `1` to `9` select one; it does not answer. The field "Reason (optional)…" is the reason. "Answer" and Cmd/Ctrl+Enter send the choice and the reason, and stay off until a choice is selected. On success, the card goes to the next one. On a failure, the card shows the error and stays. With no choices, a box says that T3 takes only a choice and offers "Open run in T3". The footer has "Talk it through" (only when `threadHref` is set; it opens that thread), "Open run in T3" (`o`) and Skip (`j`).
- **Triage card, Paused run.** The header has the `CirclePause` icon and "Paused run" in the failed color. Under the run title, a muted line says "Waits for you", or "Its workflow version is gone. It cannot resume." for a retired run. The `detail` shows clamped to 3 lines; "Show detail" (`space`) shows all. "Resume" is hidden for a retired run. "Cancel" shows the confirm "Cancel run <title>?" with "Cancel run" and "Keep"; while the call runs, the card says "Cancelling…". "Open run in T3" is there too.
- **No other actions.** A run card has no Settle, Snooze or Send. The end counts add "answered", "resumed" and "cancelled" when they are not 0.

## Runs in the tree

A **Run** with a **Step thread** shows in the tree as a **run row**. The step threads and the child runs of the run sit under it. A folded run row shows fold marks for its step threads, before its phrase (see "Row actions" › Fold marks).

### Data

- A step thread is a shell thread with `workflowRun { runId, workflow, step }`.
- The runs come from `workflows.subscribe`. `parentRunId`, `parentStep` and `startedAt` of each run are read too.
- The steps of a run come from `workflows.get` with `{ runId }`. The result has `steps` in start order, each with `name`, `status` (`running`, `completed`, `failed`) and `threadId`. T3 lists only steps that started.
- The server calls `workflows.get` for each run that shows, and again when the `updatedAt` of the run changes. A failed call is logged once. The old steps stay.

### Rules

- **Step threads.** A step thread is never a top-level thread, and never a member of a **Lineage group** (see "Lineage groups"). It is not in the tree, the flat list or the Settled list. It shows only under its run. A subagent or side chat with `workflowRun` stays hidden.
- **Which runs show.** A run shows when it has at least one step thread, and its status is `running`, `waiting` or `paused`, or one of its step threads is `working`, `starting`, `needs-input` or `plan-ready`. A run that is not in the snapshot counts as ended. Its title is the `workflow` of its first step thread. A run with no step thread is not in the tree. Its question or pause still shows in Needs you, Triage and Up next.
- **Placement.** A root run has no `parentRunId`, or its parent run does not show. It enters the pool like a top-level thread (see "Placement rules"), in the project of its first step thread (the oldest `createdAt`). Its issue key is the first key in the run title, else the key of its first step thread. Only the Reviews rule (a title that starts with `Review #`) claims a run. Lineage group and PR stack skip it. A run that no rule claims is a **Loose thread**, which the Linear layout places by its issue key.
- **Children.** Under a run: all its step threads (from any project, settled or not) and its child runs, to any depth. A child run nests under its parent run and is never placed by itself. A step thread from another project than its run shows a muted project chip. A step thread in a PR stack stays under its run and keeps its stack badge. Its keyless stack mates still go to the stack group. The snooze rules apply to step threads as to threads. Subagents stay hidden (Tree rule 2).
- **Order.** Children sort by `createdAt` (a child run by `startedAt`), oldest first. A tie goes to the id. A run row drags like a top-level thread in its group. With "Last updated", a run sorts by the newest of its `updatedAt` and the **Last run** of its step threads. The row shows that same time (see "Row time").
- **Row data.** The status and phrase of the run:
  - An open **Run question**: needs input, "asks you · <step>", with the **Wait** from `askedAt`.
  - A paused run: needs input, "paused · <step>", with the **Wait** from `updatedAt`.
  - A run that is `running` or `waiting`: working, "running · <step>".
  - Any other run: done, "done · N steps".
  - `<step>` is the last step that is running or failed, else the question name. With neither, the phrase is only the word.
  - The `detail` of the run is the tooltip of the phrase. A run row has no PR chips.
- **Steps.** One line for each step from `workflows.get`: `running` is current, `completed` is done, `failed` is failed. A line shows the step thread whose id is the `threadId` of the step. Else it shows the child run whose `parentStep` is the step name. A child that no line took follows, as a line named by its step. Without fetched steps, the lines are the children in order. There is no pending line, because T3 lists only steps that started.
- **Flat list.** A run with its children is one unit. It shows in each section that fits the run row or one of its step threads (see "Views and grouping"). A run does not count as a thread in a section header.
- **Find.** Find matches a run by its title. Enter opens the run page in a new window. A step thread result shows "in <run title>".
- **Keys.** A run row is a stop. Enter opens the run page. `o`, `l` and `h` fold and unfold its rail. `s` does nothing.
- **Left out.** A run is not a thread. It never joins Needs you, Open next, Triage or Looks done. Its step threads count as threads. A run row has no Settle and no Send.

### Look

- **Run row:** a box with a thin purple border and a light purple tint (`border-status-plan/30 bg-status-plan/5`), at the height and text size of a thread row. From left to right: the run icon, the title (semibold, truncates, opens the run page), the step strip, the phrase with its **Wait**, the workflow name (mono, muted), the age of its sort time (tooltip "Last activity <date>") and the Row menu. The fold chevron sits at the row start (see "Row actions" › Fold).
- **Run icon and phrase:** running is `LoaderCircle` in the working color. An open question is `Workflow` in the plan color. A paused run is `CirclePause` in the failed color. A done run is `Check` in the done color.
- **Step strip:** one short pill for each step, in step order: done green, current blue, failed red, pending muted. The tooltip lists each step name and state.
- **Step rail:** under the run row, a 2 px purple rail. Each step is one line in a grid. The left column (6.5 rem) has a colored dot on the rail and the step name in mono. The right column has the step content: the thread row of the step thread (no drag handle), a child run row with its own rail, or a muted state word ("not started" for a pending step).
- **Fold:** the chevron folds the rail. The run row stays. The fold state is not stored.
- **Link:** the run title and the Find result open `<T3 origin>/workflows?run=<runId>` in a new window (see "Run questions").
- **Theme:** only theme tokens, so light and dark both work.

## Lineage groups

Source: wayfinder map `lineage-groups` in the wiki (`t3-thread-tree/issues/lineage-groups/`). Research 01 reads how T3 records a skill call, research 02 measures the spawn trees of real data. Ticket 03 fixes the rank and the members, ticket 04 the map label, ticket 05 the look, ticket 06 the PR graph scope, ticket 07 the migration. The map key parser and the Map rail come from the earlier map `map-groups`.

Every spawn tree shows as one **Lineage group** under its **Lineage root**. Only T3 records place it: the spawner chain of "Launched-thread lineage", and the T3 group of a thread that no thread launched. So every user gets the same groups, with no setup. A wayfinder map is an optional **Map label** on a part of a group. The Lineage group placement rule places the groups (see "Placement rules"). It is on by default, and the user can switch it off in Settings › Grouping. With it off, no Lineage group shows, no thread nests under its spawner, and each thread places by the other rules. The feature shows no map progress. Only the PR graph reads `map.md` (see "PR graph").

### Members

- **Edges.** Launch and delegate edges only: the spawner of "Launched-thread lineage" (`t3_thread_launch`, `create_threads`, `delegate_task`, `senderThreadId`). A subagent keeps its native parent and is not in the tree. A **Step thread** stays under its run. It is never a member and never a root. **T3 group:** a Lineage root whose T3 group (`group.id`) holds an older Lineage root joins the oldest root of the members of that group. That root can be settled, archived or outside the T3 group. A root outside the T3 group gets no edge. A subagent, a side chat, a gone thread and a step thread never join. The spawner chain wins: a launched thread keeps its spawner, and a root with its own members takes them with it, so two Lineage groups of one T3 group become one. A joined thread counts as launched by the root that it joins, but its details do not say "Launched by". The app does not read `threadGroupsEnabled`. An archived joined thread is not in the PR graph. A thread is an **ancestor** of another when it is on that thread's spawner chain, or is the root that it joins.
- **Lineage root.** The top of a spawner chain: a top-level thread with no spawner. When a spawner id is not in the thread table (archived and deleted rows stay in it), the topmost known thread of the chain is the root. A thread that the user started by hand is its own root, whatever its first message says, unless it joins the root of its T3 group (see Edges).
- **Member.** Each top-level thread with the root on its spawner chain, live or settled. A member stays in the group also when it has an **Issue key**, a `Review #…` title or another project.
- **Stack mates.** A thread with no Issue key and no spawner, that spawned no thread, joins the group of a member in its PR stack, in stack order. A thread with an Issue key places by the later rules, in its PR stack group. In a stack with members of two groups, each member stays in its own group, and these stack mates go to the group of the lowest member. A virtual stack thread counts as in the PR stack of its stack unit (see "Virtual stacks").
- **When a group shows.** When the root has one or more visible members. A root with no visible member is a plain row and places by the later rules, also when it has a **Map key**.
- **No split.** A group never splits: not at another Issue key, another project or a sub-map. Research 02 finds no root that spawns unrelated work. A group can hold several maps.

### Map label

- **First message.** The server reads the first user message of each top-level thread from `orchestration_v2_projection_messages`, in the SQLite module of "Launched-thread lineage". For an id with `mcp:` (also `mcp:launch:`), the row has `message_id = thread_id`: a primary-key lookup. For other ids (`thread:mcp:…:N`, `<uuid>`, `import:claudeAgent:<uuid>`), use `WHERE thread_id = ? AND role = 'user' ORDER BY created_at, message_id LIMIT 1` (index `orchestration_v2_projection_messages_thread_created_idx`). Read it for each visible thread and each thread on its spawner chain. Cache the key by thread id in memory. All 2578 threads take about 0.26 s.
- **Skill call.** The parser accepts four forms, with the skill `wayfinder` or `wayfinder-implement`. No T3 record names a map in another way (research 01), so this text is the only source of the label. A failed parse costs the label, never the group.
  - `/wayfinder …` as the first characters;
  - `$wayfinder …` as the first characters;
  - `Invoke the wayfinder skill with arguments: …`;
  - the imported XML form `<command-message>…</command-message>`, `<command-name>/wayfinder</command-name>`, `<command-args>…</command-args>`.
- **Map key.** Take the first whitespace-separated token after the skill name (after `with arguments:`, inside `<command-args>`). The token can come after a newline. Strip a trailing `</command-args>`.
  - An `http(s)` URL: the key is the URL with no query and no fragment. This covers GitHub and Linear issue URLs.
  - A token that ends in `map.md`: replace a leading `~` with the home folder, keep an absolute path, join `.wayfinder/…` to the `workspace_root` of the thread's project, and join any other relative path to `~/repos/wiki`. Normalize the path. The key is the folder that holds `map.md`.
  - A path key uses `/` on every OS. Change each `\` to `/` in the token, the home folder and the `workspace_root`, then apply POSIX rules. A path is absolute when it starts with `/`, a drive letter (`C:/` or `C:\`) or a UNC prefix (`\\server\share`). The drive letter is upper case, so `c:\…` and `C:\…` give one key. The code that reads the map file takes a drive key or a UNC key as a path.
  - Any other token gives no key, so `$wayfinder-implement <folder>` gives a plain Lineage group with no label. There is no rule for a bare issue key such as `ENG-5432`.
  - The key is internal and never shows. A moved map with two path spellings gives two keys and two maps.
- **Map thread.** In one Lineage group, for each key, the topmost keyed threads are the members with that key and no ancestor with the same key. The spawner of the earliest of them (by `createdAt`) is the **Map thread**. It is usually the charting thread, and it gets the `/t3-handoff` callbacks. It is always in the same group, because it is a spawner. It is not always the root: a program root that charts several maps, a sub-map and a relay chain each put it lower.
  - A keyed root has no spawner. Its own label anchors at the root, and the map has no map thread in that group.
  - One thread can be the map thread of several maps.
  - A map thread can be a **Map member** of another map: a sub-map charted in a ticket thread of a parent map.
- **Map member.** One map for each thread. The first match wins: its own key, else the key of its nearest ancestor that has a key. A map thread joins a map only this way. A member with no keyed ancestor and no own key (a helper that the map thread launched) is in the Lineage group, but in no map. A step thread is never a map member.
- **No key edges.** A keyed thread with no spawner stays in its own lineage. It does not join the group of its map thread. Only a T3 group joins it to another root, and then the joined root is its map thread, as for a launched thread. The same key can then label parts of two groups, each with its own anchor and the same name.
- **Display name.** The title of the map thread with the word "Wayfinder" removed, case ignored. This also removes a prefix or suffix such as "Wayfinder:". When the map thread anchors several maps, or the map has no map thread in the group, the name is the folder name of the key, made readable: `workflow-runs-tree` gives "Workflow runs tree". When two visible maps have the same folder name, add the parent folder: `TIB-3860/wayfinder`. A URL key uses its last path part, for example `#33`.

### Placement

- **First rule.** The Lineage group rule is always first in the rule chain. It claims each member, and the stack mates of "Members", under the head of the group, before Reviews and PR stack can claim them. A member never places by itself.
- **The head.** The root is a normal row and places by the later rules in its own project. The group comes with it. The PR stack rule can claim the root, because the root is not a member. The root then sits in its stack group, and its group comes with it. A snoozed root stays as a muted row.
- **Lineage header.** When the root is settled, archived or deleted, a **Lineage header** takes the place that the root would have by the later rules. Its id is the root id. It shows also over one visible member, so the id, the fold, the pin and the PR graph button stay the same when a second member comes. The header follows `settledAt` of the root and nothing else. A callback to a settled root brings back the row only when T3 unsettles the thread.
- **Map header.** A **Map header** heads a **Map label** whose anchor row does not show:
  - a settled map thread that is not the root: the Map header takes its place on the group rail, with the map thread id;
  - a root that anchors several maps: under the root row (or its Lineage header), each map gets one Map header with its own rail, oldest map first (by its oldest member), with the id `map:<key>`.
- **Other projects.** A member from another project than the head shows in the group, with the muted project chip, as a step thread does.
- **Inside a group.** Members nest by spawner chain. A settled member is hidden, except a held row on a stack rail (see "Virtual stacks" › Stack hold), and its visible children move up to the next visible ancestor. Each list sorts by `createdAt`, oldest first, and a tie goes to the id. Members in one PR stack sit together in stack order, in a small stack rail, at the place of the topmost mate, at any depth. Stack mates that spawned each other do not nest. When the root is in the stack, it stays the head, and its member mates nest under it in stack order.
- **Nested labels.** A map label nests on the group rail at its map thread, to any depth. A sub-map label nests in the label of the parent map.

### Order and drag

- Only the head is in a stored order list: `thread-tree:order`, `thread-tree:order-linear`, and the list `flat` in each. The head id is the root id, also while the Lineage header shows.
- The group drags as one block with its head. Members keep the base order and do not drag.
- "Last updated" sorts the group by its block time: the newest **Last run** of its counted threads, the head included (see "Row time").
- The user pins the group with its head. A group with the map look (see "Look") uses the pin id `map:<key>`. Any other group uses the root id (see "Pins").

### Look

Every group uses one **group rail**. The color and the icon tell a plain lineage from a map. Use theme tokens, so light and dark both work.

- **Plain lineage.** A neutral rail (`muted-foreground`), a node ring in `border`, the lucide `Network` icon. The name is the root title.
- **Map label.** The amber Map rail: `amber-500` for the rail, `amber-600` (light) and `amber-400` (dark) for the icon, the lucide `Map` icon, the map display name. Amber means a map, and nothing else.
- **Map look for the whole group.** When the root is the map thread of exactly one map, or a keyed root anchors its own label, the whole group takes the map look: one amber rail, `Map` icon, map name. A keyless helper of the root sits on that rail too. There is no second rail.
- **Program root.** A root that anchors several maps keeps the neutral rail. Each map gets a Map header with its own amber rail. The keyless children of the root sit directly on the neutral rail.
- **Node.** A round node with the icon in its ring, left of the head.
- **Rail.** The rail drops from the node. Members hang on it, nested like subthreads. It is one continuous line and ends in a rounded elbow into the last member. A member with children gets the same neutral line, from under its status icon, with an elbow into its last child. A map label nests on the rail with its own amber node and rail.
- **Root row.** The normal thread row with no details fold. The group fold sits at the row start, PR graph is in the Row menu, and the member count takes the end slot (see "Row actions"). A map thread row inside a group looks the same, with the count of its label.
- **Lineage header.** The node with the group icon, the fold, the name, "Open root thread in T3" (`t3code://threads/<environmentId>/<threadId>`), then at the row end the Row menu and the member count (see "Row actions" › Row layout). It shows no age. Its hover shows "Last run <date> · <title>" for its block time. It has no status, no Settle and no Send. It is not a thread: no count, Needs you, Open next, Triage, Looks done or Find takes it. With the map look, its node has the `Map` icon in amber, and it shows the map name.
- **Map header.** As the Lineage header, with the map look, the map name and, only when a map thread exists, "Open map thread in T3".
- **PR stack inside.** The stack mates sit together in a small stack rail inside the group: the PR stack rail of today, a dashed box with a line of PR stops and numbered PR nodes on the rows. Main rail rows show no `1/2` badges. Branch rail rows show their `⑂` or `⧉` chip (see "Virtual stacks" › Look). The rail folds the same way as the stack rail: see "PR stack rail folds".
- **Count.** See "Row actions" › Member count: it shows only while the group or label is folded, and counts all its member threads, settled ones included.
- **Fold marks.** See "Row actions" › Fold marks: "N needs input" and "N working" beside the count while the group or label is folded.
- **Fold.** The group fold hides the rail and the members. The head stays. The closed state is saved in `thread-tree:closed` under the root id, also while the Lineage header shows. A nested map label folds under its map thread id. A Map header under a root of several maps uses `map:<key>`.
- **Keys.** The group fold and each header fold are stops. On a root row and a map thread row, `o`, `l` and `h` act on the fold. On a header, Enter folds and unfolds, and `s` does nothing. `g` works on a head that has a graph scope (see "Row actions" › Keys).

### Flat list

- **One unit.** The head and all members, nested by spawner chain, never split over sections, in every Group by choice. A header shows at the head of the unit, as a run row does. It does not count as a thread in a section header. Rails and nested map labels show as in the tree.
- **Closed section.** A closed header shows fold marks after its count (see "Row actions" › Fold marks), not under Group by status.
- **Sections.** The unit shows in each section that one of its members fits, the root included (see "Views and grouping"). The other members are context rows. As in a PR stack, a row folds when it and all its subthreads are context rows, and a "+N other threads" button shows them. In the waiting sections, the unit sorts by the oldest Wait of its members.
- **Group by None.** The unit sits at its place in the flat order.

### Linear tree

- The root places by the Linear placement rules: its key gives the project and milestone. A root with no Issue key takes the Linear project that all its members with a project share, and their milestone when they all share one, else "No milestone". With no shared project, it is a loose thread. The whole group follows it.
- A member whose key is in another Linear project stays in the group (the Lineage group rule is first).
- A settled root puts the Lineage header at the place the root would have.

### Migration

The update changes saved state in these ways. The other migrations are in "Views and grouping" › Migration.

- **Rules.** `thread-tree:rules` with a `map` id: the page reads it as `lineage`, at the same place. The Lineage group rule is on when the saved `map` or `nest` was on, because both grouped spawn trees. The page drops a saved `nest`. It no longer reads `thread-tree:nest`. The server ignores `map` and `nest` as unknown ids.
- **Order.** A head id that changes drops out by `prune`, and the group goes to its base order. This is the case for a map with no map thread (`map:<key>`) and for a map thread that is not the root. A map thread that is the root keeps its place.
- **Folds.** The root id, the map thread id and the `map:<key>` of a Map header keep their folds. The fold of a map with no map thread (`map:<key>`) no longer matches, so that group shows open.
- **Pins.** A pin of a map whose map thread is the root keeps its `map:<key>` id. A pin of a map that now nests in a larger group sleeps, because that group pins by its root id.
- **Hand marks.** The server no longer reads `~/.config/t3-thread-tree/map-threads` and leaves the file on disk. `MAP_THREADS_FILE` and `POST /map-threads` go, and the "Mark as map thread" button goes. A thread that the user marked shows as the root of a plain Lineage group when it launched threads.

### Left out

- Map progress (tickets closed, frontier count). The app reads no ticket file. Only the PR graph reads `map.md` (see "PR graph").
- Map marks in Find and on Triage cards.
- A group joined by first-message text alone, such as a hand-started thread with a map key.
- Any change to T3 Code or to the `t3-handoff`, `wayfinder` and `wayfinder-implement` skills.

## PR graph

Source: two wayfinder maps in the wiki (`t3-thread-tree/issues/`). `map-pr-graph` picks T3 as the only PR source, the map PR set, the lanes from `map.md`, the anomalies, the look and the updates. `user-pr-graph` adds the **Graph scopes**: research in `research/01-map-coupling.md`, the look in ticket 02 (prototype branch `prototype/user-pr-graph-02-all-scope-look`, variant A), the data in ticket 03, this section in ticket 04. `lineage-groups` ticket 06 adds the lineage scope.

The **PR graph** shows PRs as a left-to-right graph from a root branch. Each PR is one node, with an edge to its base. A node links to the PR on GitHub and to its thread in T3. The graph shows the gh stacks and the **Anomalies**. One modal shows it. Its **Graph scope** picks the PR set:

- **All** (scope id `all`): the PRs of every project, each project in its own **Band**. This is the default.
- **Project** (`project:<project id>`): the PRs of one T3 project, in one band. The "No project" band has the id `project:none`.
- **Map** (`map:<map key>`): the PRs of one map, in one band. It adds the **Lanes** of `map.md`, the key rows, the settled members and the map-only anomalies. A path key and a URL key each have a map scope. A map with no `map.md` has no lanes and no lane anomalies. The scope spans every Lineage group that has the key.
- **Lineage** (`lineage:<root thread id>`): the PRs of one **Lineage group**, its root and its members, live and settled, with no lanes. It has one band for each project of the group. The id stays when the root settles, because the Lineage header has the root id.

The app does not run `gh`.

### Data

- **Stream.** `decodeThread` decodes `snapshot.headBranch` and `snapshot.baseBranch` of each PR link. Each `PrNode` has `repository` (`owner/name`), `head` and `base` (string or null) and `stack`: `{ number, pos, total }` from the thread's `stack.layers`, or null when the PR is in no stack.
- **PR id.** `<owner/name>#<number>`. Every key in the model, in the route answer and on the page is the PR id: nodes, edges, anomalies, `behind`, `mates`, `data-pr` and focus. Two repos with the same PR number or the same branch name never merge into one node. A card shows `#<number>`.
- **Review flag.** `build-tree.ts` sets `review: boolean` on each `ThreadNode`. It is true when the title starts with "Review #", the **Review thread** rule.
- **Graph members.** At All and project scope, a graph member is a live thread that is not settled, is not a **Step thread**, and links a PR. Subthreads and side chats count. A project scope filters by the T3 `projectId`, never by a view group. Threads with no project are in the "No project" band. The server and the page use the same rule. At map scope, the graph members are the **Map members** of the key in every Lineage group, settled ones too. A sub-map member is a member of the sub-map only. A helper with no key is not a map member. At lineage scope, the graph members are the root and every member of the Lineage group (stack mates included), settled ones too. Step threads and subthreads are never graph members at map and lineage scope.
- **Route.** `GET /pr-graph?scope=<scope id>` answers the parts that the tree does not hold. `&refresh=1` skips the cache. A missing or bad scope, an unknown project or an unknown map key gives `404`. A lineage id gives `404` when it is not a thread, has a spawner, or has no member, live or settled. T3 down gives `503`.

  ```ts
  type GraphPr = PrNode & { threadId: string | null; threadHref: string | null };
  type PrGraphData = {
    at: string; // ISO time of the slow calls
    roots: Record<string, string>; // project id ("none" for No project) → root branch; no entry when git gave none
    mates: GraphPr[]; // outside stack mates
    behind: Record<string, number>; // PR id → behindBy, only for answers that came
    group: {
      lanes: { n: number; label: string; keys: { key: string; base: string }[]; explicit: boolean }[] | null; // null at lineage scope
      stacks: { prs: number[] }[] | null; // `## Stacks` chains, bottom first; null with no such section, and at lineage scope
      settled: {
        id: string;
        title: string;
        status: string;
        createdAt: string | null;
        href: string;
        prs: PrNode[];
        projectId: string;
      }[]; // settled members
      rows: (GraphPr & { projectId: string })[]; // key query rows that passed the filter
      errors: { key: string; text: string }[]; // key queries that failed
    } | null; // only at map and lineage scope
  };
  ```

  `projectId` on `settled` and `rows` is the T3 project of the thread or of the key query. At lineage scope, the page puts each item in the band of its project.

- **Root.** For each project of the scope, the server runs `git symbolic-ref --short refs/remotes/origin/HEAD` in the project `workspaceRoot` and drops the `origin/` prefix. It is local, with no network call. When git fails, or the project has no path, `roots` has no entry for that project. The map scope reads the project of the map head: the map thread of the Lineage group with the earliest topmost keyed thread (by `createdAt`), else the oldest member. The lineage scope reads each project of the group, one band and one `roots` entry each.
- **Band root on the page.** The root of a band is its `roots` entry. With no entry, or before the first answer, it is `main` when a band PR has the base `main`, else `master` when a band PR has the base `master`, else the most common base of the band that is no graph head, else `main`.
- **map.md.** Map scope only. For a path key, the server reads `<key>/map.md` on each call that is not cached. A missing file gives `lanes: null` and `stacks: null`. The parse (`src/server/map-md.ts`, pure, tested) follows the minimum parse of the `map-pr-graph` research 03:
  - `## Route` up to the next `## `. A `### ` heading that starts with `Lane` opens a lane, and the rest of the heading is its label. Any other `### ` heading also opens a lane. Lines before the first lane heading, or a route with no lane heading, form one implicit lane (`explicit: false`).
  - A numbered line (`^\d+\. `, from `0.`) gives a key: a Linear key `[A-Z]+-\d+` at the start (also `KEY:`), else a link to `tickets/NN-<slug>.md`, which gives the key `<map folder>-<NN>`.
  - `` stack on `<branch>` `` (with or without `virtual`) sets the base of that key. Else the first key of a lane has the base `main`, and each later key has the key before it.
  - `## Stacks` up to the next `## ` or the end of the file. Each `(#N)` after a branch name is a PR of the chain, and `←` joins two PRs. Any other `#N` is not a PR. The model matches these numbers to the PRs of the band.
- **Key query.** Map and lineage scope. At map scope, the keys are the Linear keys of the lanes plus the **Issue keys** in the titles of the **Map members**. At lineage scope, the keys are the Issue keys in the titles of the root and the members. A markdown key gives no query, because GitHub search does not match branch names. For each key, the server calls `pullRequests.list` with `state: all` and `query: <key>`: at map scope in the project of the map head, at lineage scope in the project of the oldest graph member whose title has the key. It keeps a row only when its head branch or its title has a queried key: a Linear key `ABC-12` matches a branch that starts with `abc-12-` or equals `abc-12`. `threadId` is the live or settled thread that links the PR, else null.
- **Behind base.** All scopes. For each open PR with a stack, from the stream and the rows, the server calls `pullRequests.detail` with `allowStale: false` and keeps `behindBy`. The call runs in the project of the graph member that links the PR. A key row uses the project of its key query.
- **Stack mates.** All scopes. A **graph PR** is the PR of a member link (not a `stack` or `stack-dismissed` link) or of a row. Each slot of the `stack.layers` of a graph PR that is no graph PR is a mate. A `stack` link of a live thread with a synced head gives the mate with no call. Else the server calls `pullRequests.detail` once for the slot, in the project of the member that links the stack's PR, and keeps `behindBy` of an open mate. A failed call adds no mate. A mate has its place in the stack and the T3 thread that links it, if any.
- **Calls.** At most 4 graph calls run at a time, in one queue of their own for all scopes. There is no cap on the count. A failed key query adds one `errors` item and does not stop the others. A failed detail call adds nothing. The route answers when all calls end.
- **Cache.** The server keeps the last answer for each scope id, and runs one build per scope id at a time. A call without `refresh=1` gets the kept answer when it is less than 60 s old. An All answer does not serve a project scope. The server never calls T3 for the graph at other times: no prefetch and no call on a stream change.
- **Settled members.** Map and lineage scope. `group.settled` holds the settled and archived graph members that the tree leaves out, so their PRs and T3 links stay in the graph. At lineage scope, the server finds them on the spawner chain.

### Graph model

`buildPrGraph` in `src/shared/pr-graph.ts` is pure, and `bun test` covers it. It builds one band from the band's graph members, the band root and the last `PrGraphData` (or none). The page makes the member list: the Map members of the key in the live tree at map scope, the root and the members of the Lineage group at lineage scope, the graph member rule at the other scopes. It calls `buildPrGraph` once for each band.

- **PR set.**
  - **Member links:** every PR that a graph member links. At map scope, also when its keys belong to another map.
  - **Key rows:** at map and lineage scope, the `rows` of the key query.
  - **Stack mates:** the `mates`.
  - One node for each PR id. For a PR of a live thread, the stream data wins. For a PR of a settled thread or with no thread, the row wins, because T3 does not sync settled threads.
- **T3 link.** A PR gets the T3 link of the oldest member that links it and is no **Review thread**. When only Review threads link it, it gets the link of the oldest of them, and the node has the "review" mark.
- **Stack mates.** A PR in the same gh stack as a graph PR, with no member link and no key match, is a node with a dashed border. Its mark is "outside the map" at map scope and "stack mate" at the other scopes.
- **Edges.** Each PR has one edge to its base: a graph PR of the same repo, the band root, or a **Foreign base**. A foreign base is a branch that is neither the band root nor the head of a graph PR of the same repo. It is a small branch node hung off the root.
- **Edge kinds.** gh stack (both PRs in one stack), plain base (the base is a graph PR, with no shared stack), base root, and closed or merged (the child is closed or merged).
- **Merged piles.** A merged PR of a gh stack stays in its stack: the model connects it by stack position, not by base, because GitHub moves its base to the root. The merged members of one stack get one column and one row, and the page draws them as one pile. A PR built on a pile member chains on from the pile top.
- **Lanes.** Map scope only. A node of a lane key shows `L<n>`. A node with no lane key takes the lane of the PR it builds on. A node with no lane and a stack mate show "outside the map" when the map has lanes.
- **Layout.** The column of a node is its depth from the band root. Nodes sort by lane, then by stack position, then by PR number. Lines go from the right of the base to the left of the child. The bands stack down one canvas: each band starts at the row after the last row of the band above.
- **Band order.** The graph sort of the modal (see "Modal"). "No project" is always last.
- **Empty project.** A project with no graph PR has no band at All and no entry in the scope picker.
- **Threads with no PR.**
  - Map scope: the live and settled Map members that link no PR, oldest first. Step threads and subagents are not members, so they are not in it.
  - Lineage scope: the root and the members that link no PR, live and settled, oldest first.
  - Project scope: the live threads of the project that the graph member rule takes, except that they link no PR, oldest first.
  - All: no list.

### Anomalies

Each **Anomaly** names its PRs. One severity only. The model finds the anomalies of each band apart. At All, each text starts with the project name and a colon. "Root" is the band root.

| Anomaly              | Scope | Rule                                                                                                                                                                                                               | Text                                                                                                     |
| -------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Fan-out              | All   | A base other than the root with 2 or more open child PRs.                                                                                                                                                          | "<base> has N open children". At map scope, "(planned)" when `map.md` has `stack on` for those children. |
| Closed parent        | All   | A closed PR with open children.                                                                                                                                                                                    | "#N is closed, but #M builds on it"                                                                      |
| Conflicts            | All   | An open PR with mergeability `conflicting`. `unknown` is not an anomaly.                                                                                                                                           | "#N has conflicts"                                                                                       |
| Foreign base         | All   | A foreign base node.                                                                                                                                                                                               | "#N is based on <branch>, which is not <root> or a graph PR"                                             |
| Behind base          | All   | An open stacked PR with `behindBy > 0`. Not shown while the detail call runs or after it fails.                                                                                                                    | "#N is N commits behind its base"                                                                        |
| No thread            | All   | An open PR with no thread. Not for outside stack mates. Outside a map or lineage scope every other PR has a thread, so it shows only at map and lineage scope.                                                     | "#N has no thread"                                                                                       |
| Stopped thread       | All   | An open PR whose thread is `failed`, `interrupted` or cancelled. A settled thread is normal.                                                                                                                       | "#N: its thread stopped"                                                                                 |
| Key with several PRs | All   | A key with 2 or more PRs that are not closed. The keys are the lane keys and the Issue keys of the member titles at map scope, and the Issue keys of the member titles at the other scopes.                        | "<key> has N PRs: #A, #B" (and "closed: #C")                                                             |
| Off the lane chain   | Map   | An open PR of a key whose base is not the lane base. Only with explicit lanes. The base also passes when it is the root and the previous key has no open PR, or when it is the head of another PR of the same key. | "#N is based on <branch>; the lane says <base>"                                                          |
| Stack across lanes   | Map   | One gh stack with PRs of two or more lanes. Only with explicit lanes.                                                                                                                                              | "Stack #S spans lanes L1, L2"                                                                            |
| Missing from Stacks  | Map   | An open stacked PR that `## Stacks` does not list. Only when the map has that section.                                                                                                                             | "#N is in a stack, but not in Stacks"                                                                    |

The `t3-map-pr-graph` skill's "keyed thread with no PR" is not an anomaly: the "Threads with no PR" list shows it.

### Updates

- **Open.** The modal calls `/pr-graph` once for its scope. While it waits, the graph shows at once from the tree, with no lanes and no key rows, and a muted line "Loading PRs from GitHub…" under the subtitle.
- **Scope change.** A new scope calls `/pr-graph` once for that scope. The server cache answers when its answer is less than 60 s old. The graph of the new scope shows at once from the tree.
- **Live.** While the modal is open, each `/events` push builds the graph again with the new tree and the last `PrGraphData` of the scope, at any age. A push never calls `/pr-graph`.
- **Refresh.** A "Refresh" button in the header calls `/pr-graph` with `refresh=1`. It shows a spinner while the call runs.
- **Errors.** At map and lineage scope, each `errors` item shows a line "Could not read PRs for <key>: <text>" with a "Retry" link, which does a refresh. A `503` or a network error shows one line "Could not read PRs from T3" with "Retry". The graph from the tree stays.

### Where it opens

- **Top bar button.** A ghost icon button with the lucide `GitBranch` icon in the page header, before the Settings button. The tooltip is "PR graph (G)". It opens the modal at All.
- **Key `G`.** Shift with `g` (`shiftKey` and `key.toLowerCase() === "g"`, so Caps Lock with no Shift does not count), with no other modifier. It opens the modal at All, with or without a focused stop. The page key guards of "UI" › Page keys apply.
- **Find.** Find has an "Actions" group with one item "PR graph": the `GitBranch` icon, the name, and `G` as a `Kbd` at the end. A pick closes Find and opens the modal at All.
  - With an empty input, the group shows after "Recent", or after the empty icon state when there is no Recent thread.
  - With a query, the group shows after the thread results when every query word is a substring of "pr graph" (case-insensitive). The "No thread matches" state then shows above it.
  - In the `>` mode, the group does not show.
- **Group head item.** The "PR graph" item in the head's Row menu (see "Row actions"). It shows no count: the count needs the slow calls.
  - A head (root row or **Lineage header**) that anchors exactly one map label opens that map scope.
  - A head that anchors no map label, or several, opens the lineage scope. A program root with sub-maps thus opens the whole program.
  - Each map label anchor below the head (a map thread row or a **Map header**) opens its own map scope.
  - A head with a map scope always has the item. A head with a lineage scope has it only when the root or a live member links a PR, because most groups are small and link no PR.
- **Key `g`.** On a focused head stop that has the item, `g` opens the modal at the scope of that item, with the menu closed. It is a row key (see "UI" › Row keys). The key hint `g Graph` shows on the focused head.
- The modal does not store a scope. Each open starts at the scope of its entry.
- **Open focus.** Opening focuses the first card in reading order (see "Modal" › Keys). From a group head (its button or `g`), it focuses the card whose thread is the head's thread, when there is one.

### Modal

The look is in [DESIGN-SPEC.md](DESIGN-SPEC.md) › PR graph.

- **Header.** The title "PR graph", then the scope picker, then the graph sort menu at All only, then the Refresh button at the right end. The subtitle is "N projects · M PRs · K open" at All and "M PRs · K open" at project, map and lineage scope.
- **Scope picker.** A searchable list with "All projects" first. Typing filters the projects and groups by name. Then a "Projects" group: each project with a band, in the graph sort order, with its project icon, its name and its PR count. Then a "Groups" group:
  - each map label of the live tree with a member that links a PR, once for each key, by map name, with the `Map` icon;
  - each **Lineage group** whose head opens the lineage scope and that has a member that links a PR, by its name (the root title), with the `Network` icon.
  - With no such item, the "Groups" group does not show, and the search field reads "Find a project". A pick changes the scope. The item of the open map or lineage scope stays in the list.
- **Graph sort.** A menu with three choices. The page keeps the choice in `localStorage` under `thread-tree:graph-sort` (`"title"`, `"open"`, `"tree"`). It orders the bands at All and the Projects group of the picker. "No project" is always last.
  - **Title** (the default): the project title, A to Z.
  - **Most open PRs:** the count of open PRs in the band, most first, then the title. A push can move a band.
  - **Tree order:** the order of the T3 project groups in the tree with "Manual" sort, pins first: `arrange` over the stored list `projects` of `thread-tree:order`. A project that is not in that list follows, by title. The sort reads this order also while the page shows the Linear tree or the flat view.
- **Band label.** At All, project and lineage scope, each band has a label at its top left that stays in view while the canvas scrolls: the project icon, the name, the repo, and "root <branch> · N PRs · M open · K anomalies". A dashed line divides two bands. A band does not fold. The map scope has no band label.
- **Legend.** One line over the graph with the edge kinds ("base root" for the root edge), then "! anomaly (hover or focus)", then "L lane" at map scope only.
- **Graph box.** Drag on the empty area to pan, by mouse or by touch. A drag that starts on a link or a button, or with Ctrl held, does not pan. A wheel or a trackpad scrolls. No zoom.
- **Node.** Four lines:
  1. The thread status icon and the key, as one link to the T3 thread, then `L<n>`, "outside the map" or "stack mate", then the "review" mark, then the `!` badge.
  2. The `#<n>` link to GitHub, the state and "conflicts".
  3. The head branch.
  4. "stack <pos>/<total>" or "no stack". A node with no thread adds "no thread".
  - The PR title shows on hover. A node with no thread has no T3 link. The key is the first Issue key of the head branch, else of the title, else the branch.
- **Pile.** A pile shows as stacked cards with the caption "N merged". On hover, or with a card of the pile in focus, its cards fan out in stack order and stay inside the canvas.
- **Focus.** Hover or focus on a card dims the other lanes of its band. With no lanes (every scope but a map with lanes), each chain from the band root acts as a lane.
- **Badge.** The `!` badge shows the texts of the node's anomalies on hover, and while its card has focus. Escape closes it; the next Escape closes the modal.
- **Links.** A PR link opens GitHub in a new tab. A thread link opens the thread in T3 (`t3code://threads/<environmentId>/<threadId>`), and the modal stays open.
- **Lists.** Under the graph, a fold, closed at first, that shows the counts. Open, it has two columns: "Anomalies" and "Threads with no PR". Each anomaly item names its PRs as `#N`. A click on `#N` scrolls the graph to the node and focuses it. Each thread item links to the thread in T3. An empty list says "None". At All, the second column is the line "N threads with no PR. Pick a project to list them."
- **Scope gone.** When the project of a project scope has no band any more, or the map of a map scope or the Lineage group of a lineage scope leaves the live tree, the scope goes back to All.
- **Close.** Escape, the close button or a click outside.
- **Keys.** `graphKey` (`src/page/keys.ts`) maps a key to an action, and `graphNav` and `graphTarget` (`src/page/graph-scope.ts`) find the card it goes to.
  - **Stop.** The cards are one roving Tab stop: the last focused card, else the first, has `tabIndex=0`, the others `-1`. The thread link, the `#N` link and the `!` badge leave the Tab order; a click on them still works. Tab order: header → canvas → Lists fold → Close.
  - **Order.** Reading order: band by band, then by row, then by column, a pile in stack order. The base card of a node is the card at the other end of its base edge. A node on the band root or on a foreign base has none. The child card is the top-most card whose base edge starts at the node.
  - **Move.** `j`/`k` focus the next or previous card. `h` focuses the base card, `l` the child card. ↓/↑/←/→ do what `j`/`k`/`h`/`l` do, only with a card in focus, so the canvas scrolls otherwise. With no card in focus, `j` focuses the first card and `k` the last. No move wraps.
  - **Act.** Enter on a card opens its thread in T3, else its PR on GitHub. `p` opens the PR on GitHub in a new tab.
  - **Anomalies.** `a` focuses the next card with an anomaly, `A` (Shift+a) the previous one, in reading order, with no wrap. With no card in focus, `a` takes the first and `A` the last.
  - **Header.** `s` opens the scope picker. `r` does Refresh. The graph sort stays Tab only.
  - **Guards.** The keys act anywhere in the modal, not in an input and not while the scope picker, the sort menu or a Chip menu is open. A modifier cancels a key; `A` needs Shift. Only the moves repeat on hold. A key that acts calls `preventDefault`. The page keys stay off while the modal is open, except `?` (see "UI" › Page keys).
  - **Updates.** The modal keeps the focused PR. When a push or a Refresh builds the cards again and the focused card leaves, focus goes to the card of that PR, else to the card at the old index. A scope pick focuses the first card. A focused card scrolls into view only as needed (`block: "nearest"`), with no animation.

### Demo stub

`scripts/demo.ts` answers `/pr-graph` after 1 s with a fixture. At map scope: two explicit lanes, a `## Stacks` chain, one key row of a gone thread, one outside stack mate, one foreign base, one PR behind its base and a stack with merged PRs. At All and project scope: `roots` with `master` for one project and no entry for one project, one stack mate and one PR behind its base. At lineage scope: a group over two projects, with one key row and one settled member. The demo tree has a Review thread that links a PR. `GRAPH=fail` makes one key query of the map scope fail. `GRAPH=down` answers `503` for every scope.

### Left out

- A count of anomalies on a group head or on the top bar button.
- Zoom, and a fold for a band.
- PRs with no T3 thread outside a map or lineage scope: the app runs no author query on GitHub.
- PRs of settled threads outside a map or lineage scope.
- PRs of a gone thread in a markdown-ticket map, or with no Issue key in its title: no key query finds them.
- Local-only gh stacks: T3 knows only the stacks on GitHub.
- A graph button on a project header, and a stored last scope.
- A graph for a group that is not a project, a map or a Lineage group, such as a PR stack.
- Any change to the `t3-map-pr-graph` skill.

## Start workflow

The user can start a **Workflow** from the page. The start opens a dialog, and nothing goes to T3 until the user clicks Start. The server runs `t3 workflow start` like a **Send** runs `t3 thread send`.

### Data

- The `workflows.subscribe` snapshot has `workflows`: `{ name, version, triggers }` for the newest version of each workflow. It also has `definition.revision`. The server reads both. The Exit of `"w"` gives an empty list.
- T3 gives a workflow no title. The name is the title everywhere.
- A project of the shell stream has `workspaceRoot`. The tree has it as `path` on a project branch.
- The tree has `workflows` (null until the first workflows snapshot), `workflowScan` and `t3Origin`.

### Fields scan

- The page fills the payload fields `threadId`, `pr`, `stack`, `threadIds`, `project` and `text`. T3 drops the fields that a payload schema does not name.
- The server calls `workflows.getDefinition` with `{}`. For each file, it looks for each field name as `<name>:` in `source`, not after a word character, `$` or `.`. Each workflow of `files[].workflows` (`name@version`) gets the fields of its file. The result is `fields` of the workflow in the tree.
- `getDefinition` lists only the top-level files of the T3 workflows folder. A file that is an installed entry file (`export { default } from "./t3-thread-tree/<name>";`) gives its fields and settings from the repo file `<directory>/t3-thread-tree/<name>`, where `directory` is the folder in the result. With no readable file, the entry file stays. T3 does not watch the linked subfolder, so after an edit to a repo workflow the scan can stay old until the T3 server restarts.
- The server reads the files again when `definition.revision` changes. A failed read is retried on the next snapshot, and logged once for each error text.
- With no result, `fields` is null. This holds with no read scope, with a failed read, and for a workflow that no file names. A workflow with `fields` null shows in Find only.
- `workflowScan` is the error text of the last failed read, else null. Settings shows it (see "Where it starts").
- A workflow whose triggers are all `webhook …` has `webhookOnly`. Find leaves it out.

### Route

`POST /t3/workflows/start` with `{ workflow, input, key }`. `workflow` and `key` are non-empty strings, `workflow` does not start with `-`, and `input` is a JSON object. A bad body gives `400`.

- The server runs `<bin> workflow start --json --input=<json> --key=<key> <workflow>` with no stdin. It reads `run.runId` from stdout and answers `200 { runId }`.
- The CLI runs through the same path as send. The failures are the same: `503` for a missing CLI, `502` with the last stderr line and the tail for a non-zero exit, a timeout or output with no `run.runId`.
- When stderr says that the `workflow` command is unknown, the error is "Update T3 Code to use workflows".

### Where it starts

Each start point lists only the workflows that fit it.

- **Find.** The footer says "Type `>` to start a workflow". When the query starts with `>`, Find shows only the group "Start a workflow": every workflow that is not `webhookOnly`, filtered by the text after `>`. An item shows the `Workflow` icon, the name in mono, the version and the triggers. With no workflow, the text comes from the T3 Labs flag (see "No-workflows text"). A pick closes Find and opens the dialog with nothing filled.
- **Thread row.** A "Start workflow" item sits in the Row menu (see "Row actions"), after Send message. Its submenu is labelled "Start a workflow". It lists the workflows with `threadId`, and the workflows with `pr` when the row has a PR. It fills `threadId`, `pr` (the newest open PR, else the newest PR) and `project` (the path of the row's project, when it has one).
- **PR.** The same item in the Chip menu of a PR (see "Row actions" › Right-click), for the workflows with `pr`. It fills `pr` and `project`, and no thread.
- **PR stack rail.** The same item in the Row menu of the rail header, for the workflows with `stack`. It fills `stack` with the repo and the PRs of the rail stops, bottom first: the parent gh stack PRs only, never the PRs of a branch rail.
- **Looks done.** A "Start a workflow" button in the dialog footer, for the workflows with `threadIds`. It fills `threadIds` with the checked threads and closes the dialog. It is off when no thread is checked.
- The item is disabled when the `t3` CLI is missing, as the send controls are.
- **Settings.** When `workflowScan` is set, the T3 token fold says "Row menus show no workflows: the app cannot read the workflow files (<error>)." When the error names a scope or an authorization, it adds "Give the token the filesystem:read scope."

### Dialog

A modal like the Send dialog.

- **Header.** The `Workflow` icon and the name. The description is "Starts v<version> on this server." A thread row adds a muted line "For <thread title>".
- **Fields.** One field for each field of the workflow, or all of them when `fields` is null. `text` is a textarea. `pr` is a select of the row's PRs when the row has more than one, else a mono input `owner/name#123`. `stack` is a mono input `owner/name #1 #2`, bottom first. `threadIds` is a mono input, comma separated. A field that the start point filled shows "· from the row" after its label.
- **Payload.** An empty field is left out. `pr` becomes `{ repo, number }`, `stack` becomes `{ repo, prs }` and `threadIds` becomes a list. A value that does not parse shows a line under the field and turns Start off. A workflow with a schedule trigger (`daily at …` or `every …`) also gets `scheduledAt`, the time the dialog opened in ISO form, and `byHand: true`: T3 gives such a workflow the `Tick` payload, so a start without it fails.
- **Advanced.** A fold with a JSON box. While the user has not typed in it, it shows the payload of the fields. After an edit, its text is the payload, and the fields are off. A JSON error or a non-object turns Start off and shows the error.
- **Start.** Button with a key hint, `⌘↵` or `Ctrl+↵`, from any field. While the call runs, the fields are off, the button shows a spinner and "Starting", and the dialog cannot close. A failure shows the error alert above the footer, and the dialog stays open.
- **Key.** `<workflow>/<context>/<ms>`. The context is `pr-<owner>-<repo>-<n>` (the row's newest PR, for a workflow with `pr`), `stack-<owner>-<repo>-<bottom>`, `thread-<id>`, `threads-<count>` or `none`. `<ms>` is the time at which the dialog opened. A second Start in the same dialog sends the same key, and T3 answers with the same run. A new dialog makes a new key.

### After a start

The dialog closes. A toast says "Started <workflow>" with "Show in tree", for 10 s. The button scrolls to the run row and flashes it. A new run has no row until it has a step thread (see "Runs in the tree"). Then the button opens `<T3 origin>/workflows?run=<runId>` in a new window.

### Demo stub

The demo has four fake workflows and a fake file scan: `review-pr` (`pr`, `text`), `land-stack` (`stack`), `digest` (`threadIds`, `text`) and `sentry-hook` (webhook only). The stub CLI answers `workflow start` after 1 s with a new run id. An input that holds "fail" gives a payload error. `WF_OLD=1` gives the unknown command error. `WF_SCAN=off` makes the file scan fail, with a scope error.

## Workflow settings

Settings has a group "Workflows", after the Setup group. It edits the **Workflow settings** that a workflow reads from the T3 store. The server writes them with `t3 workflow store`, like **Start workflow** runs `t3 workflow start`.

### Scan

- In the same pass as the fields scan, the server finds each `store.entry("<key>", Schema.<Type>)` whose key is a string literal that starts with `settings/<workflow>/`, where `<workflow>` is a workflow of that file. A literal is `"…"`, `'…'`, or a backtick string with no `${`. `<field>` is the rest of the key. A key twice in one file counts once.
- The settings scan also reads the local files that a file imports (`from "./…"` or `from "../…"`), one level deep, relative to that file in the T3 workflows folder. The fields scan and the description read only the top-level file.
- `Schema.String`, `Schema.Number` and `Schema.Boolean` give the types `string`, `number` and `boolean`. Any other schema gives `other`, which the page shows read-only.
- Each workflow of the tree has `settings`: a list of `{ key, field, type }`, or null when there is no scan (like `fields`).

### Description

- The **Workflow description** is the `/** */` block directly above `export default workflow(` in the top-level file (the repo file for an entry file). An earlier block does not count. The server strips the leading `*` of each line.
- The lines before a line `Needs:` are "What it does": one paragraph per block of lines, its lines joined with a space. The `- ` lines after `Needs:` are the Needs list. A line that does not start with `- ` continues the item above it.
- Each workflow of the tree has `description`: `{ what, needs }` (`needs` null with no `Needs:` list), or null with no block. It has `file`: the path of the top-level file, or null when T3 gives no name. Both are null when there is no scan.

### Routes

- `GET /t3/workflows/settings` runs `t3 workflow store list --json settings/` and answers its JSON array of `{ key, value }`.
- `POST /t3/workflows/settings` with `{ key, value }`. `key` must start with `settings/`, so it cannot start with `-`. A bad body gives `400`.
- `value` null runs `t3 workflow store delete <key>`. It needs no scan.
- Else the scan must list `key` with the type `string`, `number` or `boolean`, and `value` must fit it (a string, a finite number or a boolean). If not, `400`. The server runs `t3 workflow store set <key> <json>`. A JSON value that starts with `-` gets a leading space, so the CLI does not read it as a flag.
- Both commands print plain text. Success answers `204`. A missing CLI gives `503`. A CLI failure or a timeout gives `502`, like the start route.

### Look

- **Group.** One row of text replaces the rows: the `workflowScan` text with the scope hint of the T3 token fold, or the "No-workflows text" with no workflows.
- **No-workflows text.** On each workflows snapshot, the server reads `workflowsEnabled` from `~/.t3/userdata/settings.json` (T3 takes a missing key as false) and sends it as `workflowsEnabled` in the tree. True gives "Workflows are on in T3, but ~/.t3/workflows has no workflow files." False gives "Workflows are off. Turn them on in T3 Settings → Labs." An unreadable file gives `null` and "Turn on Workflows in T3 Settings → Labs, or add a workflow file."
- **Rows.** One row for each workflow. A workflow with at least one setting is a fold: the label is the workflow name, and the value is "<n> of <m> set" (tone `ok`) or "Defaults" (tone `none`). A workflow with no setting is a plain row with its name and the eye, and no chevron.
- **Eye.** A `quiet` icon button with the lucide `Eye`, labelled "About <name>", at the row end. On a fold it sits in the `Fold` action slot, before the chevron, and a click on it does not fold. On a plain row it sits in the same column. It opens the workflow modal.
- **Workflow modal.** A centered dialog, at most 85% of the window high, with the workflow name as its title. Esc closes it and the focus goes back to the eye. It has these sections, each a small muted heading over 13px text, in this order:
  - **What it does:** the paragraphs of the **Workflow description**. With no description, one muted line takes its place: "No description. Add a `/** */` comment above `workflow(...)` in `<file>`."
  - **Start input:** one line "From <place>" for each field, with the field name in muted mono. The places are a thread (`threadId`), a PR (`pr`), a PR stack (`stack`), Looks done (`threadIds`), a project (`project`) and free text (`text`). "None" with no fields, "Unknown" when the fields are not scanned.
  - **Trigger:** one line for each T3 trigger text. `webhook <name>` gives "Webhook: <name>". `every …` and `daily …` give "Schedule: <text>". Any other text shows with a capital first letter. No section when the workflow has no trigger.
  - **Settings:** the name at the left and the value at the right in muted text. `extra-prompt` gives "Optional. Set." or "Optional. Not set.". A boolean gives "On" or "Off". A key with no value gives "Default". No value shows while the stored values are not loaded. No section with no settings.
  - **Needs:** the Needs list of the description, as a disc list. No section with no list.
- **Form.** A small label above each control, the field in sentence case. A string has a text input and a number has a number input, both with the placeholder "Default". A boolean is a switch. `extra-prompt` is a textarea of 3 rows with the placeholder "None" and the hint "Adds one last agent step to each run." An `other` setting is the read-only line `t3 workflow store set <key> '…'`.
- **Use default.** A text button at the right of the label shows when the field has a value. It empties the field.
- **Save.** One Save button for each workflow, enabled only when the form differs from the stored values. It writes each changed key: an empty field deletes its key. Then the page reads the values again. A failed read or write shows its error text under the form.
- **Values.** The page reads the values when the panel opens, and after each Save. It makes no request when the `t3` CLI is missing.
- **No CLI.** The group says "Install the t3 CLI to edit workflow settings." and every control is off.

### Demo stub

`digest` has the settings `time` (String), `limit` (Number), `weekends` (Boolean) and `extra-prompt`, a one-line description and a daily schedule. `review-pr` has `rules`, a `Schema.Struct` (read-only), and a description with a Needs list. `land-stack` has a description and no settings. `sentry-hook` has no description and a webhook trigger. The stub CLI keeps the store in memory, with `time` set. `WF_SCAN=off` gives the scan error row. `WF_LIST=none` gives no workflows. `T3CLI=0` gives the disabled state.

## Repo workflows install

The app installs the **Repo workflows** into the T3 workflows folder. The folder is `$T3CODE_WORKFLOWS` or `~/.t3/workflows`. The link is `<folder>/t3-thread-tree`. The code is in `src/server/install.ts`. It uses `installWorkflows` of `scripts/install-workflows.ts`. `bun run workflows:install` uses it too.

The link is a symlink on macOS and a directory junction on Windows. A junction needs no admin rights and no Developer Mode. Its target is absolute. The rules below call both of them the link.

### State

The tree has `workflowsInstall`, read on each workflows snapshot and after a click. It is null until the server has read it.

- `none`: no link, or a real folder or file at the place of the link, or the workflows folder is a file.
- `bundle` + `count`, `kept`, `updated`: the link points into a path that ends in `.app/Contents/Resources/workflows`, or on Windows in `\resources\workflows` (case ignored). `count` is the number of repo workflows that a top-level file of the folder loads. A dead link of an old bundle counts 0. The server reads the link text. It never follows the link.
- `checkout` + `path`: the link points anywhere else. The app never changes it.
- `unavailable` + `reason`: `not-packaged` when `workflows/` is not next to the server binary (the dev server and the demo), or `translocated` when that path contains `/AppTranslocation/`.

`kept` holds the lines of the last install that name the user's own files and importer lines (`kept your file: …`, `kept … it imports …`). The `up to date:` lines are dropped. So a current install has an empty `kept`. `updated` is the app version that a start updated the install to, else null.

### Install

- `POST /workflows/install`. JSON only: another content type gets `415`. The page sends `{}`. It answers `200 { written, kept }` or `409 { error }`, then pushes a new tree. `written` names the entry files that did not exist before. `kept` is the filtered list above. It holds only the user's own files and importer lines.
- A `409` has one sentence. `unavailable` gives "Install works only in the desktop app." or "Move T3 Thread Tree to Applications, then open it again." (macOS only). A `checkout` link gives "Installed from <path>. Run `bun run workflows:install` to change it.". A real folder or file at the place of the link, or a workflows folder that is a file, gives the message of `installWorkflows`.
- A click may create the first install. It stores the app version. A failed store is logged and the answer stays `200`.

### Start refresh

- The desktop app gives the server `APP_VERSION` and `WORKFLOWS_VERSION_FILE` (`workflows-version` in the user data folder). Without them, nothing runs.
- At each start, the server installs again, but only when the state is `bundle`. It adds new entry files and removes old ones. It points the link at the running bundle. It never creates a first install. It never changes a `checkout` link. A failure is logged and does not stop the server. On Windows, an update writes into the same install folder, so the link stays valid.
- When the stored version differs from `APP_VERSION`, the state has `updated`, and the server stores the new version.

### Look

- **Settings › Workflows.** The first row is "Repo workflows". It is hidden when the state is `unavailable`. `none`: "Not installed" and an Install button. While the call runs, the button is off and says "Installing". A `409` shows its `error` in the destructive color, and the button says "Try again". After a `200` the button is idle again, and the next snapshot sets the row. `bundle`: "Kept <lines>" (each line without its leading "kept ", joined with ", ") or "Installed", and a check with "<count> installed". `checkout`: the path in `code` and a check with "From checkout".
- **Labs off.** When `workflowsEnabled` is false, a second row "Workflows are off" says "Turn on Workflows in T3 Code: Settings → Labs" and has an "Open T3 Code" button. The button is a link to `t3code://`. It brings T3 Code to the front. The "No-workflows text" row does not show then. The app never writes the T3 settings.
- **Find.** The empty state shows when no workflow is found (an empty list, not "No workflow matches"). It keeps the "No-workflows text". It adds the Install button, and "Open T3 Code" when Labs is off. A `409` shows its `error` under the text. After a `200` it shows a check and "Installed <n> workflows. T3 lists them in a moment.", with `n` from `written`. `checkout`, `unavailable` and an unknown state show text only.
- **Restart toast.** When `updated` is set and the user did not dismiss that version, a toast says "Restart T3 Code to load the updated workflows." It has the shape of the settle toast and a ghost "Dismiss" button. It stays until dismissed. The page stores the dismissed version in `localStorage`.

### Demo stub

`WF_INSTALL=none|bundle|checkout|unavailable|updated` sets the state. The default is `bundle`. `updated` also shows the toast. The stub route waits 900 ms, then sets `bundle`. `WF_INSTALL_FAIL=1` makes it answer `409`. `WF_LABS=off` turns Workflows off in Labs. `WF_LIST=none` shows the empty state of Find.

## Wrap-up workflow

`workflows/wrap-up.ts` is the **Wrap-up** workflow. The pure rules are in `workflows/lib/wrap-up.ts`. The payload is `{ threadIds }`, a non-empty list, so the **Looks done** "Start a workflow" button lists it. It has the setting `settings/wrap-up/extra-prompt`.

### Checks

The workflow reads each thread with `t3 thread show` (see "Repo workflows" › "The t3 call"), then reads git and `gh` from inside its worktree. A thread keeps its worktree and branch, with a reason, when any of these fails, in this order:

- A read failed.
- The thread has no worktree (main checkout).
- The thread is not idle: an active run, a pending request or a pending background task.
- HEAD is not on the thread's branch.
- A rebase, merge or bisect is in progress.
- The tree has an uncommitted or untracked file.
- The branch has no PR.
- The PR is not merged.
- The branch tip is not the `headRefOid` of the merged PR.

Threads on one worktree go together. The worktree goes only when every checked thread on it passes. Else all its threads are kept. A worktree is also kept when another unsettled thread of the project uses it, or when the workflow cannot tell. Only unsettled threads that `t3 thread list` shows count. Workflow step threads and settled threads do not count. T3 recreates the worktree of a settled thread on its next message.

### Question

One `ask` of the kind `confirm` with the choices "Wrap up N" (N is the checked thread count) and "Cancel", and no timeout. The title counts the worktrees and branches that go. The data lists each worktree with its branch, threads and ignored files (the first 20 names), and each kept thread with its reason. No answer or "Cancel" ends the run as stopped. Nothing changes and nothing settles.

### Cleanup

Each side effect is one step, named from the plan index. A step never fails for a git error: it returns `kept: <reason>`. A thing that is already gone counts as done, so a second run is a no-op. The order:

1. `remove/<i>`: read the threads, HEAD, tree and branch tip again. If a thread runs, HEAD moved, the tree is dirty or the tip is not the merged head, keep the worktree. Else `git worktree remove` with no `--force`.
   - On Windows, git can delete the files behind a junction. So the workflow first reads the ignored paths again with `git ls-files -z`.
   - It deletes each link in them with `unlink`: the path itself and every link below it. It never enters a link. It tells a link from a folder by the directory entry, because `lstat` reports a volume mount point as a folder.
   - If the read or a delete fails, git does not run and the result is `kept: <reason>`.
   - After git, a folder that still exists gives `kept: <reason>`, also when git exits 0.
2. `branch/<i>`, for a removed worktree: if the tip is not the merged head, keep the branch. Else `git branch -D`.
3. `settle`: one agent with `runtimeMode: "full-access"` calls `t3_thread_organize` with `action: "settle"` for every checked thread. It runs after the cleanup, so no `runOnSettle` script runs in a removed folder.
4. `extra`: when `extra-prompt` is not blank, one more agent step in the thread of `settle`.

The run result is a Markdown summary: worktrees removed, branches deleted, threads settled, and threads kept with the reason.

## Launched-thread lineage

Source: [Can the spawner of a launched thread be recovered?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/tickets/002-recover-launched-lineage.md), [Standalone webapp or a view inside T3 Code?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/tickets/003-standalone-or-in-t3.md), research on branch `research/launched-lineage`.

A thread that an agent starts with `t3_thread_launch`, `create_threads` or `delegate_task` has no native parent. Its **spawner** is found in `statev2.sqlite`:

1. **First:** `senderThreadId` on the thread's first user message in `orchestration_v2_projection_messages` (`message_id = thread_id` for a launch). This is a primary-key lookup. When both sources exist, they agree.
2. **Full scan:** the caller's `dynamic_tool` row in `orchestration_v2_projection_turn_items` with `status = 'completed'`, where `toolName` ends in `t3_thread_launch`, `create_threads` or `delegate_task`. Parse `payload_json.output.content` as JSON. The new id is in `threadId`, `threads[].threadId` or `childThreadId`. The row's `thread_id` is the spawner. Do not match the child id as a substring.

Run the lookup when the backend first sees a top-level thread whose id contains `mcp:` or `mcp%3A` (`t3_thread_launch` gives `mcp:…`, `create_threads` gives `thread:mcp:…`, `delegate_task` gives `thread:delegated-task:command%3Amcp%3A…`), in the snapshot or in `thread.updated`. Cache the result in memory. A thread that arrives before its first message is written gets a short retry. The full scan reads every launch tool call (seconds on a cold disk, no index), so it runs in a Worker, and only when a thread with no sender message is on a requested view: an active thread or its spawner chain, or any thread once the page asks for the settled list. Keep the SQLite code in one module.

## Tree rules

Source: [Tree model rules for the nested tree](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/tickets/004-tree-model-rules.md), changed by [Rough tree UI on a real snapshot](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/tickets/005-rough-tree-ui.md).

A **top-level thread** has no native `parentThreadId`. A **subagent** has `relationshipToParent: subagent`. The backend applies these rules and builds the whole tree.

1. **Visible.** A top-level, non-archived thread is visible when `settledAt` is null, whatever its status. No recency window applies. Settled threads are never in the tree, except the held rows of a stack rail (see "Virtual stacks" › Stack hold). A step thread (a thread with `workflowRun`) is never a top-level thread; it shows only under its run (see "Runs in the tree"). The settled toggle shows them in the Settled list.
2. **Subagents are not shown.** The tree holds top-level threads only. It shows no subagent rows or counts. The one signal is the status: a thread that waits on its subagent after its run ends is `blocked`, with the phrase "Background work".
3. **Snoozed** threads are in the tree. They are shown muted, with their wake time. The "All" view leaves them out; in a matched block they show as Context rows (see "Views and grouping").
4. **Issue key:** the first match of `/\b[A-Z][A-Z0-9]+-\d+\b/` in the title of a top-level thread. `Review #15708 JED-4319` gives `JED-4319`.
5. **Visible spawner:** start at the thread's spawner and go up the spawner chain. Skip threads that are not visible, and stop at the first visible one. If no thread in the chain is visible, the thread has no visible spawner.
6. **Placement.** A thread is always placed in its own `projectId`, except a member of a **Lineage group**, which goes into its group (see "Lineage groups"). The chain of **Placement rules** decides the rest (see "Placement rules").
7. **Launcher threads** get no special rule.
8. **PR stack:** it adds no level to the tree. Each thread in a stack shows a badge with its position, for example `⧉ 3/6`. A Lineage group and the stack group in one project that share a stack sit next to each other, in stack order. A group with no PR of its own in the stack goes after the others.
   - Stack membership: the thread's open PRs with `source` `created`, `stack` or `agent`, and every PR that T3 lists in the stack layers of those PRs, merged ones too. A stack of fewer than 2 such PRs is not a stack. A stack forms only inside one host and repository, because PR numbers are unique only there.
   - Stack order: as computed by `build.py` on branch `prototype/005-tree-ui`.
   - Virtual and joined stacks: a PR based on the head of a stack PR adds to that stack, at any depth (see "Virtual stacks"). Its row shows a `⑂` or `⧉` chip in place of the position badge.
9. **Order:**
   - Projects are sorted by their oldest thread, oldest first.
   - In a project, the groups (Reviews, PR stack groups, Lineage groups) and the **Loose threads** form one list. It is sorted by the oldest thread of each item, oldest first, with stack mates kept together at the slot of the oldest member. No item has a fixed first or last place.
   - Threads and nested threads are sorted by `createdAt`, oldest first. A tie goes to the thread id.
   - A new item goes at the end of its list. A status change, a new PR or a new run does not move a row.
   - The user can reorder project cards, the items of a project list (a stack run moves as one block), review groups and top-level threads by drag. A Lineage group moves as one block with its head (see "Lineage groups"). The page stores the order of each list in `localStorage`. An id that is not in the stored list goes after the stored ones, in base order. Ids that no longer exist drop out. Subthreads keep the base order. No drag crosses lists.
   - A **Pin** puts an item at the top of its own list (see "Pins"). A drag works inside the pinned part or inside the unpinned part of a list.
   - A save keeps only the ids of the current view. Settled threads, held rows included, are never in the stored order.
   - A live push during a drag does not change the dragged list until the drop.
   - A row drags only where its handle shows: "Manual" sort, a list of two or more units, not on a PR stack rail, and not in the waiting sections of the flat list.

## Placement rules

Source: wayfinder map `thread-organization` in the wiki (`t3-thread-tree/issues/thread-organization/`). Ticket 01 audits the placement of today, ticket 03 fixes the rule model, ticket 07 picks the Settings control (prototype on branch `prototype/07-settings-rules-ui`, variant A). The design is in [ADR 0001](docs/adr/0001-placement-rule-chain.md).

The server places every thread with one ordered chain of **Placement rules**. The user can switch each rule on or off and reorder the last two rules. The page owns all order after placement: drag order, drag freeze, filters, sort, sections and pins.

### The chain

- **Pool.** The **Pool** starts as the visible top-level threads (Tree rules 1 to 3) and the root runs (see "Runs in the tree").
- **Claim.** Each rule that is on gets the pool, in chain order. It claims a set of threads, each one `into` a group or `under` a row (a group head). A claimed thread leaves the pool. So the first claim wins, and a thread never has two places. A rule reads facts (stacks, keys, spawner chain, maps, Linear data) and never changes a node. The Lineage group rule can also add Lineage headers, which the later rules place.
- **Loose thread.** A thread that no rule claims is a **Loose thread**. It sits directly under its project (project layout). In the Linear layout, its issue key places it in its Linear project and milestone, else in "No project"; with no key it sits at the top level.
- **Module.** One deep module, `place(input, rules, layout)`, on the server. It holds the facts, the rule list and the two layouts. A developer adds a rule in the rule list only. Rule ids and labels for Settings are in a shared module with no logic.

### Rules

| Rule          | Id        | It claims                                                                                                         | Place in the chain                                                | Default |
| ------------- | --------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------- |
| Lineage group | `lineage` | Each member of a **Lineage group**, and the stack mates of a member, under the group head (see "Lineage groups"). | Always first: it adds the Lineage headers that later rules place. | On      |
| Reviews       | `review`  | A thread whose title starts with `Review #` into Reviews.                                                         | The user can reorder it.                                          | On      |
| PR stack      | `stack`   | The threads of a PR stack (Tree rule 8), with its virtual and joined stacks. A stack outranks the spawner.        | The user can reorder it.                                          | On      |

- **PR stack, project layout.** The stack threads go to `Project › PR stack #<n>`, where `<n>` is the bottom open PR of the stack, or the first PR in the T3 stack layers when no PR is open. All threads of one stack share this group, and it gets the stack rail. For virtual and joined stacks, see "Virtual stacks" › Placement.
- **PR stack rail folds.** Merged rows show by default. The merged fold (`merged:<stack id>` in `thread-tree:closed`) hides them: they become one pile at the place of the first merged row, shown as up to 4 purple dots and the caption "N merged". The same count shows in the header as one button. A closed rail keeps the threads of its two bottom open PRs. Its other rows become one pile with the caption "N more". A click on a pile opens the rail and the merged fold. On the main rail, a click on the dot of a merged row sets the merged fold; a click on the dot of another row closes an open rail. A dot of a Branch rail with two or more rows folds its own chain. A rail in a Lineage group or in the flat list has no chevron. It folds through its dots and piles. "Collapse all" sets the merged fold with the rail fold, and "Expand all" opens them; both also set the branch folds of a rail in a tree, except for a rail in a Lineage group. "Show in tree" sets the merged fold with the rail fold and also opens the branch folds of the unit. A stack unit adds branch rows and branch folds, and piles skip held rows (see "Virtual stacks" › Folds). Each pile shows fold marks (see "Row actions" › Fold marks).
- **PR stack, Linear layout.** The lowest free stack thread that has an issue key and is not a review places the full stack. Each other stack thread uses the key of that thread in the Linear layout. The candidates are the parent gh stack threads in stack order, then the threads of virtual and joined stacks in unit order (see "Virtual stacks"). A stack with no such thread is a set of loose threads.
- **Runs.** A run enters the pool. Lineage group and PR stack skip it, so only Reviews places it.
- **Not rules.** Visibility (Tree rules 1 to 3), runs, loose threads, the Linear project and milestone levels, drag order, sort, sections and pins.

### Layouts

The rule chain is the same for all views. A layout turns the claims into groups.

| Claim        | Project layout                 | Linear layout                                                                                                                                                                                  |
| ------------ | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reviews      | `Project › Reviews`            | Reviews at the top level                                                                                                                                                                       |
| PR stack     | See "PR stack, project layout" | See "PR stack, Linear layout"                                                                                                                                                                  |
| Under a row  | A nested row                   | A nested row                                                                                                                                                                                   |
| Loose thread | Directly under the project     | With an issue key: Linear project › milestone, else "No milestone". With no Linear project, no answer yet, or an issue that Linear does not know: "No project". With no key: at the top level. |

The flat list uses the output of a layout and places nothing.

### Rule order

- The default order is Lineage group, Reviews, PR stack. There are no fixed group places.
- Only one swap changes the tree: Reviews below PR stack. A review thread in a PR stack then shows in its stack, not in Reviews.
- A rule that is off claims nothing. Its threads fall to the next rules. Lineage group off: no Lineage group shows, and no thread nests under its spawner. Reviews off: a review places by the later rules. PR stack off: no stack group or virtual stack shows, and the Linear tree has no stack placer. The stack badge and the stack rail data stay.
- No combination is invalid. Settings shows a hint and blocks nothing.

### Groups

- A `Group` has a `kind` (`review`, `stack`, `no-project`, …). It has no fixed place. The page reads `kind` and never matches a group by its label text.
- Milestone order (target date, no date, then "No milestone") stays a fact of the Linear layout.
- A rule change can give a group a new id. `prune` then drops the saved drag order of that list. This is accepted.

### Settings and stream

- **Storage.** `localStorage` key `thread-tree:rules`: the rule ids in chain order, each with its switch. With no saved value, the page uses the defaults. A saved `map` or `nest` id reads as in "Lineage groups" › Migration.
- **Stream.** The page sends `rules=<ids>` on `/events`: the ids of the rules that are on, in chain order, joined with `,`. An empty value means that all rules are off. It replaces `nest=1`. The value joins the stream cache key, so the server builds one tree for each set.
- **Server check.** With no `rules` parameter, the server uses the default chain. It ignores an unknown or a repeated id. It always puts `lineage` first.
- **Grouping section.** Settings has a **Grouping** section between Appearance and Setup. One list of three rows, in chain order. Each row has the rule name, a one-line hint and a switch at the right.
  - Lineage group shows a lock icon. Its hint ends in "Always first.".
  - Reviews and PR stack have drag handles. The user drags them to reorder them.
  - Hints. Lineage group: "Launched threads and threads of the same T3 group go under the first thread." Reviews: "Review threads go in one Reviews group." PR stack: "Threads with stacked PRs go in their stack."
  - Under the list, one line says "A thread goes to the first rule that fits it, top to bottom." Below it, one plain line for each difference from the default, else "Default placement.":
    - Reviews below PR stack: "A review thread in a PR stack shows in its stack, not in Reviews."
    - One line for each of Lineage group, Reviews and PR stack that is off.
  - A change applies at once. There is no Save button.

## Virtual stacks

Source: wayfinder map `virtual-stacks` in the wiki (`t3-thread-tree/issues/virtual-stacks/`). Research 01 reads the PR base facts of T3 and `gh stack`. Ticket 02 fixes the memory after a merge, ticket 03 the placement, ticket 04 the folds, the counts and the stack hold, ticket 05 the look (prototype on branch `prototype/005-branch-rail`, variant A).

A **Virtual stack** is a chain of PRs whose base is the head branch of a PR in a gh stack, but that are not in that gh stack. It shows as a **Branch rail** that forks from the stop of its parent PR, inside the stack group of the gh stack. The PR stack rule places it (see "Placement rules"). There is no new rule, Settings row or hint.

### Match

- **Facts.** Each PR link of a thread has `headBranch` and `baseBranch`. An unsynced link has `null` for both and matches nothing. A stack layer has a head and no base.
- **Parent PR.** A PR joins when its `(host, repository, baseBranch)` is the `(host, repository, headBranch)` of a PR in a gh stack (Tree rule 8), or of a PR that already joined, at any depth. That PR is its **parent PR**. The thread PRs that count are the same as in Tree rule 8: open PRs with `source` `created`, `stack` or `agent`.
- **Only on a gh stack.** The chain must start at a gh stack. A chain of PRs on a PR that is in no gh stack shows as today.
- **Chain.** The PRs that share one parent PR, each based on the one before, form one virtual stack, bottom first. A virtual stack of one PR is a virtual stack.
- **Joined stack.** A gh stack whose base is the head of a PR in another gh stack, or of a virtual stack PR, is a **Joined stack**. `gh stack init --base` and `gh stack link --base` make one. The default `gh stack link` sets the bottom PR base to the default branch, so that stack does not join.
- **Stack unit.** The **parent gh stack** (the gh stack whose base is not a PR branch), its virtual stacks and its joined stacks, at any depth, form one **Stack unit**. It places, folds, holds and counts as one stack. Its stack id is the stack id of the parent gh stack. A joined stack has no stack id, group or fold of its own.
- **Unit order.** The parent gh stack threads come first, in stack order. Then the branch threads, in branch order: the fork point (the lower stop first), then the depth, then `createdAt`.

### Memory after a merge

GitHub changes the base of a nested PR when the branch of its parent PR is deleted. T3 then sends only the new base, for example `main`. So the server keeps each link it sees.

- **File.** `VIRTUAL_LINKS_FILE`, else `~/.config/t3-thread-tree/virtual-links`. The desktop app sets it to its data folder. It holds JSON entries `(host, repository, nested PR number) → parent PR number`. No stack id is in the key, so an entry stays valid when the bottom PR merges.
- **Write.** Each time the server sees an open PR whose live base matches a parent PR, it writes the entry. It makes no `gh` call and reads no PR timeline.
- **Live base wins.** While the live base of a PR matches a parent PR, that link counts and replaces the stored one. The stored link counts only when the live base matches no PR head.
- **Drop.** The server drops an entry when the nested PR merges or closes, and drops the entries of PRs that the stream no longer sends.
- **Merged stack.** The stack group stays while one virtual stack PR in it is open.
- **Known miss.** A link that the server never saw while the parent PR was open is not kept. That PR shows as today.

### Placement

- **Project layout.** A thread of a virtual or joined stack goes to `PR stack #<n>` of its stack unit.
- **Lineage group.** A virtual stack thread counts as in the PR stack of its unit for the stack mate rule (see "Lineage groups" › Members). A keyless virtual thread with no spawner, that spawned no thread, joins the group of a gh stack member, on a branch rail of the small stack rail. A virtual thread that is a member of another Lineage group stays there as a plain member, with no branch rail.
- **Linear layout.** One placer for the stack unit. The candidates are in unit order, so a keyed gh stack thread always wins over a keyed virtual thread (see "PR stack, Linear layout").
- **Flat list.** The threads of a stack unit are one unit. It never splits. It shows in each section that one of its rows fits (see "Views and grouping").
- **Reviews and runs.** No special case. A `Review #…` thread on a virtual stack PR goes to Reviews by default, and to the stack with Reviews below PR stack. A step thread stays under its run.
- **PR stack off.** No virtual stack shows. Its threads are loose threads, unless an earlier rule claims them.

### Look

- **Branch rail.** A virtual or joined stack shows under the row of its parent PR, 20 px in for each depth. A curved elbow joins it to the parent column. A dotted line marks a virtual link only. A joined stack uses a solid line. A branch on a merged parent PR stays under that row.
- **Chip.** A virtual stack row shows a dashed chip with its place in its chain and its parent PR, for example `⑂ 1/2 on #102`. A joined stack row shows a solid chip, for example `⧉ 1/2 on #104`. The chip shows on every rail, the small stack rail of a Lineage group included. Main rail rows keep the look of today, and their `⧉ n/m` counts only the parent gh stack PRs.
- **Stack number.** The header shows the number of the parent gh stack while it has an open PR. When all its PRs are merged or closed, it shows the number of the lowest joined stack with an open PR (depth, then fork, then first PR), or the parent number when none has. The first shown row of each joined stack shows the same number chip, with the same copy, Chip menu and Auto-merge mark. The row chip is hidden below the `narrow` breakpoint. The chip title of a joined row names its stack, for example "Joined stack 17695 · 2 of 6, on #17649".
- **Tally.** The header stops stay the parent gh stack PRs. A stop with branches adds a tally, for example `⑂3 ⧉2` (virtual and joined stack PRs under the stop, at any depth). The merged pile shows the tally of its merged parent PRs.

### Folds

- **Merged fold.** One fold for the stack unit, `merged:<stack id>`. Each rail (main or branch) gets its own "N merged" pile at its first merged row. The header button counts all merged rows of the unit.
- **Rail fold.** A closed rail keeps the threads of the two bottom open PRs of the parent gh stack. All branch rail rows go into the "N more" pile, also when they fork from a kept stop.
- **Branch fold.** A click on any dot of a branch chain folds the rows of that chain only. The dot has the tooltip "Collapse <Issue key>", or "Collapse branch" when the rows share no key. A `⑂ N more` pile then shows at the fork, with the Issue key when all its rows share one: `⑂ TIB-4727 · 2 more`. Nested chains stay and hang from the pile. A chain with one row does not fold, because its pile would take the same space: its dot is not a button. Branches start open. The fold key is `branch:<stack id>:<first PR of the chain>` in `thread-tree:closed`.
- **Motion.** Every pile (branch, "N more", merged) grows from the first row that it replaces. The leaving rows keep their indent and lines while they collapse. The "N more" pile sits at its first row after the kept rows.
- **Piles.** Each pile shows fold marks beside it (see "Row actions" › Fold marks). A pile does not count held rows. A merged or more pile that holds only held rows does not show. A branch pile always shows.

### Stack hold

The stack hold applies to every gh stack, also to one with no virtual stack.

- **Rule.** While one or more threads of a stack unit are not settled, the rail keeps its settled threads as **Held rows**. When the last thread settles, the whole unit leaves the tree at once. It never leaves in parts.
- **Where.** On every stack rail: the project tree stack group, the stack rail of a Lineage group, the flat list and the Linear layout. It holds rail rows only.
- **Data.** The server gets every settled thread and keeps the settled threads of a unit with live threads before it computes the stacks. A held row has the frozen PR data from when it settled. The rail stops come from the stack layers of the live threads.
- **Held row.** A context row: a muted title, a faded node on the main rail or a dashed hollow ring on a branch rail, and no Settled chip. Its Row menu has Unsettle in place of Settle. The Settled list still lists it.
- **Not counted.** A held row is not visible in the sense of Tree rule 1. It does not count for Needs you, the Dock badge, Triage, Open next, Looks done, member and section counts, block time or piles. It claims no place: a rail of held rows only does not show. It does not make a Lineage group show, and is not a pin target. The merged fold hides it as any merged row. A held row that is not merged stays on the rail.

### Counts, drag, pins and workflows

- **Counts.** A virtual stack thread counts as a member everywhere: the Lineage member count, flat list section counts, "+N other threads" and the block time of the group.
- **Drag and pin.** A branch rail row has no drag handle and no pin. It moves and pins with the stack block. A branch rail does not change the stack id or the pin id. A stack pin is still lost when the bottom PR of the parent gh stack merges.
- **Workflows.** "Start workflow" on the rail header fills `stack` with the parent gh stack PRs only, bottom first. A branch rail has no workflow item of its own.

### Left out

- The PR graph. It already draws plain base edges.
- Chains of PRs with no gh stack under them.

## Row time

Source: ticket 02 of the wayfinder map `thread-organization` in the wiki. Proposals: `research/02-row-time-proposals.md`.

A row shows the same time that it sorts by.

- **Last run.** The time of a thread for sort and age: `lastRun` (the newest of `activityRunStartedAt`, `latestRunStartedAt` and `latestRunCompletedAt`), else `createdAt` when the thread has no run. Never `updatedAt`, which changes about once a second while a thread works.
- **Block time.** A row that heads a block (a parent with subthreads, a group head row) sorts by and shows the newest **Last run** of the counted threads of the block.
- **Counted threads.** The threads that the view shows. Settled threads count only when all threads of the block are settled. A held row never counts (see "Virtual stacks" › Stack hold). Threads that the view leaves out, snoozed threads under "All" included, count only when no thread of the block matches. Folded threads still count, so a fold never moves a row.
- **Headers.** A PR stack rail, a Lineage header, a Map header and Reviews show no age. They sort by the block time of their threads, and their hover shows "Last run <date> · <title>". Linear project and milestone order does not change with the sort.
- **Tooltip of a row age.** "Last run <date>". When another thread of the block gives the time: "Last run <date> · <thread title>". With no run: "Created <date>".
- **Run row.** It sorts by the newest of its `updatedAt` and the Last run of its step threads, shows that time, and its tooltip is "Last activity <date>".
- **Scope.** The same time in both sorts, in the tree and the flat list, and in Find (the Recent list and the row age). Details keeps "Updated" and adds a "Last run" line. Details also shows "Status" (the status icon tooltip text) first, and "Age" (the row age tooltip text) before "Updated". The "Last message" line of Details is the Catch-up source.

## Pins

Source: ticket 04 of the wayfinder map `thread-organization` in the wiki. Proposals: `research/04-pinning-opus.md`, `research/04-pinning-sol.md`.

The user can **Pin** an item, so that it stays at the top of its own list, whatever the sort. A pin is local to the page. It is not T3's own thread pin, and it is not a placement rule: it orders a list that the server already built.

- **What can be pinned.** What the user can drag: a top-level thread (a loose thread or a run row), a Lineage group, a PR stack run, Reviews, No project, a T3 project card and a Linear project. A subthread, a member of a Lineage group, a stack member and a Linear milestone cannot be pinned. Reviews starts unpinned.
- **Ids.** A pin uses the drag id of its item. A Lineage group with the map look pins as `map:<key>`, any other as its root id. Both stay when the root settles.
- **Place.** A pinned item leads its own list, in every view. It never moves to another list, project or section.
  - Status sections: a pinned item leads its own section. In Needs input, Plan ready and Your turn, the pin goes before the Wait order, and Wait order applies inside the pinned part and the unpinned part. The Open next queue and Triage keep pure Wait order.
  - Flat list: thread and stack pins work. A group pin and a project pin do nothing there, because the flat list has no header for them.
- **Order among pins.** The active sort: drag order in "Manual", Last run in "Last updated". No pin order is stored.
- **Drag.** A drag works inside the pinned part or inside the unpinned part. A drag never pins or unpins. Pin and unpin never change the stored drag order, so an unpinned item goes back to its old place. "Reset order" keeps the pins.
- **Sleeping pin.** A pin sleeps while its item is not on the page: settled, left out by the view, nested, or a new group id after a rule change. It wakes when the item comes back. Only Unpin removes a pin. There is no "Clear pins" action, and `prune` of the drag order does not touch pins. A stack pin is lost when the bottom PR of the stack merges, because the stack id changes.
- **Storage.** `localStorage` key `thread-tree:pins`: one set of ids. Not on the server. The Browser version and the Desktop app do not share it.
- **Control.** A "Pin" / "Unpin" item in the Row menu, and a rose pinned mark on a pinned row, which unpins on click (see "Row actions" › Pinned mark). The key `p` pins or unpins the focused stop. The row-details tag for T3's own pin says "Pinned in T3".

## Views and grouping

Source: wayfinder map `filter-views` in the wiki (`t3-thread-tree/issues/filter-views/`). Research 001 lists the filter and the "Group by" of before. Ticket 002 fixes the facets, ticket 003 the match rules, ticket 004 the group by facet, ticket 005 the views, ticket 008 Group by and Subgroup by, ticket 006 the UI (prototype on branch `prototype/006-view-ui`, variant E).

The main list has two controls. A **View** filters it: a named set of conditions on **Facets**. **Group by** and **Subgroup by** give it its shape. A view holds no group-by, and a change to the group-by does not change the view. Both apply to the main list only. Needs you, Open next, Triage, Looks done, the Needs-you badge, the tab title, the Dock badge, the menu-bar list, the Up next window, the PR graph, Find and the Settled list do not change.

### Facets

A facet is a property of a thread with a fixed, ordered set of values, most urgent first. One list of facets drives the filter and the group-by.

| Facet           | Values, in order                                                           | Group by |
| --------------- | -------------------------------------------------------------------------- | -------- |
| Status          | Needs input, Plan ready, Your turn, Failed, Working, Idle, Snoozed, Done   | Yes      |
| Stack           | PR stack, Virtual stack, Joined stack, None                                | Yes      |
| Bottom of stack | Yes, No                                                                    | No       |
| PR state        | Draft, Open, Merged, Closed, No PR                                         | Yes      |
| Checks          | Failing, Pending, Passing, None                                            | Yes      |
| Review          | Changes requested, Review required, Approved, None                         | Yes      |
| Conflicts       | Conflicting, Clean                                                         | Yes      |
| T3 project      | Each project. No "none" value.                                             | Tree     |
| Linear project  | Each Linear project, then No project (also for a thread with no issue key) | Tree     |
| Issue key       | Each key in a thread title, then No key                                    | No       |
| Review thread   | Yes, No                                                                    | Yes      |
| Watched label   | Each **Watched label** in the Settings order, then None                    | Yes      |

- **Status.** The values are the Status sections: Failed is `failed` and `interrupted`; Working is `working`, `starting` and `blocked`. Idle and Snoozed are two values, so the "All" view can leave out snoozed threads only.
- **Stack.** One value for each thread: PR stack when the thread is in a gh stack, else the kind of its **Branch rail** (Virtual stack, Joined stack), else None. Virtual stack and Joined stack show only while the PR stack rule is on.
- **Bottom of stack.** Yes for the lowest open layer: position 1 of the gh stack, or position 1 of a virtual or joined branch. A thread with no position is never the bottom.
- **PR facets.** PR state, Checks, Review, Conflicts and Watched label read the own PRs of the thread, not the PRs of its stack mates. Merged and closed PRs count. A thread can have several values of one PR facet.
- **Run row.** A run row has the Status of its row data, the T3 project and Issue key of its placement, and no PR. Its other facets take their "none" value.
- **Shown facets.** Linear project shows only while the Linear key state is `ok`. A condition on it, an open of the Filter menu (kept for the page load), or the group-by, sends `linear=1`. Watched label shows only while one or more Watched labels are set. Either shows anyway while the view or a tweak holds a condition on it, so that the user can see and edit it.
- **Data.** The page computes every facet from the tree data. The server gets no view and no condition.

### Match

- **Condition.** A condition has a facet, "is" or "is not", and one or more values. "is" passes when the thread has one of the values. "is not" passes when the thread has none of them.
- **Combine.** AND across conditions, OR inside one condition. One facet holds one condition. The test is per thread: one thread must pass every condition. A view with no condition matches every thread.
- **Unit match.** When a row matches, its whole top-level block shows: the stack rail group with its branch rails, the Lineage group from its root, the run row with its step threads, or a loose thread with its subthreads. Rows of the block that do not match show as **Context rows**: muted and not counted. The rail and the tree shape stay whole.
- **Run rows.** A run row matches on its own facets. So "Needs you" shows a Run question or a Paused run, also with no waiting step thread.
- **Never match.** Settled threads, **Held rows**, Lineage headers and Map headers never match. They show only as Context rows in a matched block.
- **Groups.** A project, milestone, Reviews, No project or section with no matched block does not show. A header counts its matched rows only.
- **Folds.** Folds stay. A merged pile, a folded Branch rail and a closed section still fold Context rows.
- **Snoozed.** A snoozed thread is an ordinary row. The "All" view leaves it out by its condition. In a matched block it shows as a muted Context row with its wake time.

### Views

- **Built-in views.** "All" (Status is not Snoozed) and "Needs you" (Status is Needs input, Plan ready or Your turn), always first, with the ids `all` and `needs`. The user cannot rename, delete, move or save over them. The user can change their conditions, then "Save as new" or "Discard".
- **Saved views.** They follow the built-ins in creation order. There is no drag reorder. A name is required, trimmed, unique with case ignored, and at most 40 characters. Rename and delete are on the active pill (see "Header"). Delete acts at once and shows a "Deleted ‹name› · Undo" toast, with the shape and time of the settle toast (see "Looks done" › Undo). Deleting the active view opens "All".
- **View data.** `{ id, name, conditions: { facet, op: "is" | "isNot", values }[] }`. The page makes the id with `crypto.randomUUID()`. A value that no longer exists (a deleted project, a removed Watched label) stays in the condition and matches no thread.
- **Storage.** Saved views live on the server in a JSON file: `VIEWS_FILE`, else `~/.config/t3-thread-tree/views`. The desktop app sets it to its data folder. Every page of one server shares them.
- **Routes.** `GET /views` answers `{ views }`. `POST /views` takes the full list as `{ views }`. It is JSON only: another content type gets `415`. A list that breaks the name rules, or has a repeated id, an unknown facet or a built-in id, gets `400`. Else the server writes the file and answers `204`. The page reads the list on load and after each write. The last write wins.
- **Active view.** The page keeps the active view id and its unsaved tweaks per browser in `localStorage` under `thread-tree:view`, as `{ id, tweaks }`. On load, the page opens that view with its tweaks. When the view no longer exists, it opens "All". There is no default-view setting.

### Modified view

- **Tweak.** A facet whose current condition differs from the condition that the view saved: added, changed or removed. A change that lets through the same values as the saved condition is no tweak.
- **Modified.** The view is a **Modified view** while it has one or more tweaks. When the user undoes a change by hand, the view is no longer modified. There is no unnamed filter: a filter always starts from the active view.
- **Actions.** While the view is modified, the right end of the chip row shows "Discard", "Save as new…" and, on a saved view, "Save". Save writes the tweaks into the view. "Save as new…" asks for a name and makes a view with all the current conditions, then makes it active. Discard drops the tweaks.
- **Switch.** Switching to another view drops the tweaks of the view that the user leaves.

### Group by and Subgroup by

- **Group by.** None, T3 project, Linear project, or a facet with "Yes" in the Group by column. None is the default.
  - **None.** The flat list: all threads of all projects in one list, with no sections.
  - **T3 project.** The project tree (project layout, see "Placement rules").
  - **Linear project.** The Linear tree (Linear layout, see "Linear grouping"). It is disabled unless the Linear key state is `ok`, and it sends `linear=1` and `tree=linear`.
  - **A facet.** The flat list with one section for each value, in the facet order (Watched label: the Settings order, then None).
- **Subgroup by.** Off, or a facet with "Yes" in the Group by column, not the Group by facet. It is off and disabled with Group by None. A tree is only a top level, so Subgroup by never offers T3 project or Linear project. When Group by takes the facet of the subgroup, the subgroup goes off.
- **Storage.** `thread-tree:group-by` and `thread-tree:subgroup-by` in `localStorage`, per browser. Switching the view does not change them.
- **Placement rules.** They apply in the two trees only, with the Settings "Grouping" section. The flat list keeps the units of a layout and places nothing.
- **Units.** A **Stack unit**, a Lineage group and a run with its children are units. A unit never splits.
- **Sections.** A unit shows in each section where one or more of its counted members has the value of the section. A thread with several values shows in the section of each value. Members of the unit without the value are Context rows, folded behind "+N other threads". Settled threads, Held rows and Context rows of the view do not pull a unit into a section. Example: a stack with checks Passing, Failing and None shows under Failing and under Passing.
- **Subsections.** Each section holds one subsection for each value of the subgroup facet. In a tree, the subsections sit in each project, or in the Linear tree in the innermost node: the milestone, else the project. The placement rules run inside each subsection, so units stay whole there. A unit shows in section S, subsection T only when one counted member has value S and value T.
- **Section look.** A section and a subsection each have a fold button header with the count of its matched rows. A row in two sections counts in each. A section with no matched row does not show. A row drags only inside its innermost section, and all sections share the one flat order.
- **Wait order.** When the innermost section is Needs input, Plan ready or Your turn, its units sort by the oldest Wait of their members in the section, and drag is off. Other sections follow the sort.
- **Folds.** Closed sections save in `thread-tree:sections` under their section path: the value keys from the top down, joined with `/`, for example `checks:failing/status:working`. With no saved list, the Idle, Snoozed and Done sections of the Status facet are closed. A new thread does not open a closed section.
- **Find.** "Show in tree" goes to the first section that shows the row, not as a context row, and opens it.

### Header

The header shows, from left to right: the title, the view pills, the Filter button, the Display button, "Triage", "N look done", the PR graph button and the Settings button.

- **View pills.** "All", "Needs you" with its count badge (as the old "Needs you" chip), then the saved views. The active pill is filled, with a dot while the view is modified. A click on the active saved pill opens Rename and Delete. While all pills fit, they show. When they do not fit, or below 992 px, one picker with the name of the active view (truncated) takes their place. It lists all views, then Rename and Delete for a saved active view.
- **Filter button.** An icon button. It shows a dot while the view has a tweak. It opens a cascading menu:
  - "Add filter…" at the top searches facets and values. A value hit shows as "Facet › value".
  - One row for each shown facet, with its icon, the count of selected values and a ▸ submenu.
  - The submenu has a "Filter…" search, an "is | is not" switch, one row for each value with its match count, and "Show N options with no matches". Values with no match hide at first.
  - Values under "is" show a tick. Values under "is not" show a ⊘ mark and struck text. A tick edits the one condition of the facet.
- **Chips.** Chips show the tweaks only, never the conditions that the view saved. With no tweak there is no chip row.
  - A facet that the view does not hold: `[Facet] [is / is not] [values] [×]`. × removes the condition.
  - A facet that the view holds: a chip in plain words, for example "Status: Snoozed shown". × gives back the saved condition.
  - A click on a chip opens the value list of its facet. The chip row can wrap.
- **Keys.** `v`, `[`, `]`, `1` to `9`, `f`, `D`, Cmd+S and Cmd+Shift+S (see "UI" › Page keys).
- **Display button.** A sliders icon, with a dot when a choice is not the default. It opens a popover with Group by, Subgroup by, Ordering (the old sort: "Manual", "Last updated") and Reset. A choice here never makes a view modified. The fold all button sits beside it.
- **Narrow width.** The header stays one row from 468 px up. Below 560 px, the Display button goes into the Filter menu as "Display…".
- **Empty state.** With no match, the list shows "No threads match ‹view›" and "Show all threads", which opens "All". A Modified view also gets "Clear filter", which discards the tweaks.

### Migration

The page changes saved state in these ways.

- **Filter.** The old key `thread-tree:filter` holding `needs` opens the "Needs you" view. Any other value, or no value, opens "All". The page writes `thread-tree:view` with no tweak, and only when that key is missing.
- **Snoozed.** The page drops the old key `thread-tree:snoozed`. The "All" view leaves snoozed threads out.
- **Old keys.** The page removes `thread-tree:filter` and `thread-tree:snoozed` on every load.
- **Group by.** There is no migration. `thread-tree:group-by` starts at None, and one key replaces the old Tree / Flat switch and the two Group by menus.
- **Old layout keys.** The page removes `thread-tree:layout`, `thread-tree:group` and `thread-tree:tree-group` on every load.
- **Folds.** The page rewrites `thread-tree:sections` to the new section keys. `idle` becomes `status:idle` and `status:snoozed`. The other Status ids become `status:<id>`. A key that already has the `facet:value` form stays. Any other id drops, the Linear section ids included.

## UI

The page shows an outline tree: Project, group, thread. Each thread row has a status icon, a title link to `t3code://threads/<environmentId>/<threadId>`, a stack badge, PR links and, when a PR has a Watched label, a Label pill (see "Label pills"). A PR link with unanswered review comments has a Comment pip (see "Comment pips"). A row that waits on the user (needs input, plan ready or your turn) shows its phrase and the Wait beside the icon, for example "Approval 12m". The Wait is the time since `since`. A guest message has no `since`, so it shows the phrase only. A failed row shows "Failed" with no time. Other rows show no text. This reverses `d602e6e` (#18) for these rows only. The row end shows the age of the row's **Last run**, or of its block time (see "Row time"). Closed rows are saved in `localStorage`. A toggle shows the Settled list below the tree or the flat list. The active view decides which rows show (see "Views and grouping"). The Lineage group rule in Settings › Grouping nests launched threads (see "Lineage groups"). When a Linear workspace is set, an issue key links to its Linear issue. With team keys set, only a key of a listed team links. The Settings panel keeps the workspace and teams in `localStorage`; `LINEAR_WORKSPACE` and `LINEAR_TEAMS` give the default. A banner shows when T3 is down, when no token is set, or when T3 rejects the token. The token banners open the Settings panel.

The header holds the title, the view pills, the Filter and Display buttons (see "Views and grouping" › Header), "Triage", the PR graph button (see "PR graph" › Where it opens), a fold all button beside the Display button (always in a tree; in the flat list only when it has a Lineage group or a Map label), and a Settings button (a cog). Below 720 px, the app logo takes the place of the title. The header fits one row from 468 px up. The "Needs you" pill shows the Needs-you count as a badge. Then it shows the your-turn count as a muted number. A "·" sits between them when both show. Each count shows only when above 0. The tooltip reads "N need you, M your turn". The cog and the key `,` open the Settings panel on the right, beside the tree; `,` closes it again. Its header stays in view while the panel scrolls, and Escape closes it. Opening it focuses its first control. Closing it applies "Focus after an overlay". The panel has four groups. "Updates" (desktop app only) has the version, the update state and its action. "Appearance" has show settled, show key hints, "Enter in Find (⌘K) shows the thread in the tree" (the Find key as a `Kbd`, in parentheses), show project color on rows (the project edge of flat and Settled rows; the project blocks of the trees keep theirs), reset order (it clears the tree order and the Linear tree order) and the theme as three icons (Light, System, Dark). "Grouping" has the placement rules for the two trees (see "Placement rules"). "Setup" has six folds, closed at first: T3 token, Linear links (the workspace and team keys, and an API key field with its own Save, see "Linear grouping"), Catch-up (see "Catch-up fold"), Local model (see "Model picks"), Watched labels (see "Label pills") and the status icon legend. A "Keys" row follows, with a "Show all keys" button and the `Kbd` `?`. The button opens the Key list over the panel, and the panel stays open. A fold shows its state at the right: green text when set, yellow text with a warning sign when not set (Local model shows "Checking…" in neutral text until the first `GET /local-model` answers, then "Ready", or "Not reachable", "Model not found" or "Not set" in yellow; Watched labels shows a neutral "None" instead), a blue info icon for the legend. The token banners open the panel with the T3 token fold open. When the panel opens in the desktop app, it checks for updates, but not when the last good check is less than 60 s old.

"Group by Linear project" is disabled unless the key state is `ok`, and the page shows the T3 project tree while the state is `no-key`; the saved choice stays. While the tree groups by Linear project and the key state is `rejected`, a banner reads "Linear rejected the API key." Its "Set the key" link opens the panel with the "Linear links" fold open. The tree keeps the last good data.

With "Group by Linear project", the page sends `linear=1` and `tree=linear`, and shows the Linear tree (see "Linear grouping"). A Linear project header has the name monogram, the name, a link to the Linear project and the thread count. A milestone header has the name, the target date in muted text ("Dec 4", read as UTC) and the count. A Reviews or No project header has the name, the count and a neutral left edge. Reviews has its eye icon. A thread row shows its issue key as a chip and its T3 project as a muted chip (an icon only on a phone). The Linear projects, Reviews, No project and the loose threads form one top-level list, and they drag together. A loose thread has no header and no fold. Threads drag inside a milestone, in Reviews and in No project. Milestones do not drag. The order of the Linear tree is saved under `thread-tree:order-linear`, apart from `thread-tree:order`. "Last updated" sorts the top-level list by block time, newest first, keeps the order of the milestones, and sorts the threads inside each group. Find and Up next show the T3 project of a thread.

A pending request wins over snooze. A snoozed thread with a pending request shows as needs input.

The Ordering choice of the Display popover keeps its value in `localStorage` under `thread-tree:sort`. "Last updated" sorts by the **Last run** of a row, or by its block time (see "Row time"). The page sorts the arranged tree. Projects keep their order. In a project, the groups and the loose threads sort together, newest first, and a group or PR stack sorts by the block time of its counted threads. Pins lead each list (see "Pins"). Ties keep the manual order. Drag is off in "Last updated".

The flat list (Group by None or a facet) lists all threads of all projects in one list. A closed section keeps its header and its count, and shows no rows, so its rows have no drag. The view and the sort keep the folds. Group by None has no folds. In the flat list, fold all closes or opens every Lineage group and Map label. It never touches sections or PR stack rails. It hides when nothing can fold. Drag works with "Manual" sort and is off in "Last updated". The flat list keeps its own order in the stored orders (`thread-tree:order`, list key `flat`), so "Reset order" clears it. It starts as the tree order, flattened, and a new thread goes last. A flat drag never changes the tree order, and the reverse. A stack run is one block, and subthreads stay under their parent. "Manual" keeps the tree order, flattened. "Last updated" sorts the whole list. In the Needs input, Plan ready and Your turn sections, a row with no Wait goes last, and a unit sorts by the oldest Wait of its threads in the section, subthreads included, settled threads left out. The stored flat order does not change, so a row that stops waiting goes back to its place. A **context row** is a thread row that does not match its section or the view, or that is settled. A context row shows muted title text. In a PR stack or a Lineage group, a row folds when it and all its subthreads are context rows. The rail header then shows a "+N other threads" button that shows and hides them. The open state is not saved. Saved tree folds stay unchanged. Sections, subsections and their counts are in "Views and grouping" › Group by and Subgroup by.

The flat list mounts only the rows near the viewport. The focused row, the row that a reveal targets, and a row that is dragged stay mounted. Nothing else changes for the user.

**Open next** opens in T3 the thread, Run question or Paused run that has waited longest. The page owns the target and the skip memory; the key `n`, the menu-bar item and the Up next window share them.

- **Target.** The queue holds all threads of the server's tree, subthreads included, with status `needs-input`, `plan-ready` or `your-turn`, not settled. The view, "Show settled", folds, Group by and the sort do not change it. The queue sorts by `since`, oldest first, no `since` last. Ties keep the server's tree order, not a saved manual order.
- **Skip memory.** The page keeps, in memory, the threads it opened, keyed by thread id plus `since`. The target is the first thread of the queue that is not in the memory. A new Wait of a thread (a new `since`) makes it a target again. When all threads were opened, the target is the top thread, and the memory starts again with that thread only.
- **Key `n`.** It is a page key (see **Page keys**). It does nothing with no target.
- **Opens.** It goes to `t3code://threads/<environmentId>/<threadId>`, the same URL as the row link. It writes nothing to T3.

**Triage mode.** A card at the top of the list walks the Open next queue one item at a time. The queue is the Open next queue. A Run question or a Paused run has its own card (see "Run questions").

- **Button.** A "Triage" button after the Display button shows the queue count. The key `t` and the button open and close it. Below 840 px, the button shows its icon and the count. With an empty queue it still opens and says "Nothing waits".
- **Round.** Each open starts a round. The card in hand stays until the user acts, also when the queue changes. A thread that leaves the queue while its card shows gets a dashed "No longer waits" note with a "Next" link. A thread that joins the queue shows as "+K new". "Skip" sends the thread out of the round. Sent, settled and snoozed threads count as done.
- **Card.** The card is sticky at the top of the list. Below 720 px it is a bottom drawer that floats over the tree (see DESIGN-SPEC.md › Triage card). A swipe down or the handle folds it to one line; it never closes Triage. It shows the status, the phrase, the Wait, "N of M", the title link, the Catch-up line, "Show last message" (`space`), the chips, the reply field, the actions and a "Next:" line with the next three titles (not in the drawer). When the card changes, the tree scrolls to its row.
- **Chips.** The Catch-up options come first. A your-turn thread then gets the PR rule chip, "Fix PR #N" or "Merge PR #N". A chip only fills the field. The keys `1` to `9` pick a chip.
- **Approval.** A thread that waits for an approval has no field and no chips. The card says that T3 does not take an approval as a message, and offers "Open in T3".
- **Send.** The field sends with Cmd/Ctrl+Enter or the button, through `POST /t3/send`. The button is disabled without a t3 CLI. On success the round goes to the next card. When the message answered a question, a toast reads "Your message answered the question." On failure, the error shows on the card and the card stays.
- **Actions.** "Settle" (`e`) calls `POST /t3/settle`. "Snooze" (`z`) opens a menu: "1 hour", "Tonight 18:00" (only before 18:00) and "Tomorrow 09:00", in local time. A pick calls `POST /t3/snooze`. "Open in T3" (`o`) skips the thread, then opens it. "Skip" (`j` or →) goes to the next card.
- **Keys.** The letters act only when no field has focus. Space and Enter do not reach the card while a button, a link or another control has focus, inside or outside the card: the control takes them. Space with no control focused shows or hides the last message. `r` focuses the field. In the field, only Esc acts: it leaves the field. Esc closes Triage mode. The Settings panel, a dialog, a menu or Find open pauses the keys, so Esc in the Settings panel closes only the panel.
- **Focus.** Opening Triage focuses the first control of the card. When the next card shows and focus fell to the page, focus goes to the control with the same accessible name, else to the first control of the new card. Closing Triage applies "Focus after an overlay".
- **End.** With no thread left, the card says "Nothing waits" with the counts of sent, settled and snoozed threads. "Start again" brings the skipped threads back. Below the counts, the "N look done" button of Looks done shows when threads look done. It opens the same dialog.

**Looks done.** An offer to settle in one step the threads that look finished. The rule is `looksDone` in `src/page/looks-done.ts`.

- **Candidate.** A thread of the tree, subthreads included, that is not settled. Its status is `your-turn`, `done` or `idle`. Its `lastRun` is set and older than 1 h. It is not pinned in T3 (`detail.pinned`) and not in the skip list. A page **Pin** does not count. No subthread has the status `working`, `starting`, `blocked`, `needs-input` or `plan-ready`.
- **Reason.** A thread with 1 or more PRs, all merged or closed, has the reason `prs`. Else a Catch-up with `state` `done`, `doneLike` and a `pick` other than `local` gives the reason `catch-up`. A thread with no reason is not offered. The Local model never gives a reason. The Apple model does.
- **Views.** Every node of the tree is a T3 top-level thread, so the T3 tree and the Linear tree offer the same threads. The subthread rule reads `children`, so it sees a launched thread only while it nests. With the Lineage group rule on, members always nest, so a busy member holds back its spawner in both trees. A subagent is not in the tree: a thread that waits for one has the status `blocked`.
- **Chip.** A "N look done" button after "Triage" (icon `CircleCheckBig`). The key `d` opens the dialog too. It is hidden at 0, and `d` then does nothing. Below 840 px, it shows the icon and the count. The tooltip reads "N threads look done".
- **Dialog.** One row for each thread: a checkbox (checked), the status icon, the title, the project and the reason, "N PRs merged" (or "merged or closed") or "Catch-up: <did>". The rows stay while the tree changes. "Settle N" (N is the checked count) is disabled at 0. "Cancel" closes the dialog. The eye button of a row shows its last message in place of the list. Back or Esc goes back to the list and focuses the eye button of that row, else the first checkbox.
- **Settle.** One `POST /t3/settle` for each checked thread, one after the other. A thread that failed stays in the dialog with its error and stays checked, and the dialog stays open. With no failure, it closes.
- **Skip list.** `localStorage` key `thread-tree:looks-done-skip`: a list of thread id and `lastRun`. "Settle N" adds an entry for each unchecked thread. "Cancel" writes nothing. A new `lastRun` makes an entry stale. The page removes stale entries, and the entries of threads that left the active tree, while the tree is live. A thread that was settled by hand and later unsettled is offered again.
- **Undo.** Every settle on the page (Settle N here, the Row menu Settle item and the key `e`) shows a toast "Settled N · Undo" for 10 s. A settle while the toast shows adds to it and starts the 10 s again. An unsettle shows no toast. "Undo" and Cmd+Z (Ctrl+Z off macOS) send `settled: false` for each thread in the toast. When all succeed, the page reveals the last of them in the tree (unfolds the path, scrolls, flashes, as Find › Show in tree does) and focuses its title stop once its row is back. A thread that a view setting hides gets no reveal, and focus stays.

**Find.** The key Cmd+K (Ctrl+K off macOS) opens a dialog: a search input on top, the results below. It is full screen at phone width. It is a shadcn `Command` (`cmdk`) in the `Dialog`, with `shouldFilter={false}`: the match decides the results. Escape or a pick closes it, and the query clears.

- **Set.** Every thread of the loaded tree, subthreads included. The view and the folds do not limit it. Settled threads come in only through the settled search.
- **Match.** `find` in `src/shared/find.ts`, shared by the page and the server. It is case-insensitive. The query splits on spaces, and every word must be a substring of one field: title, issue key, project label, `detail.branch`, or the PR numbers written as `#123 #456` (so `123`, `#123` and `12` match PR 123). A word scores 0 when it is in the issue key or starts the title or a title word, else 1. The order is the sum of the scores, then tree order. An empty query matches nothing. There is no fuzzy match.
- **Row.** The status icon, the full title (it wraps), and at the right the Wait text as in the tree (`phrase · age` for a thread that needs the user, the phrase only with no `since` or for a failed thread), else the age of its **Last run** (see "Row time"). A muted second line shows project, issue key and branch, and "in <parent title>" for a subthread. There are no PR badges. A settled result has a muted title.
- **Actions.** Enter or a click opens the thread in T3, like the row link, and closes the dialog. The "Enter in Find shows the thread in the tree" switch in the Appearance group sets `thread-tree:find-enter-shows` (off by default). On, Enter on a thread result does Show in tree, and Cmd+Enter (Ctrl+Enter off macOS) opens the thread in T3. A result with no Show in tree opens on Enter. A click still opens the thread. On, Find rows have no ⌖ Show in tree button; Shift+Enter still works. Other results keep their own action. **Show in tree**, a row button and Shift+Enter, closes the dialog, then shows the row. It first unfolds the path to the row and stores the folds. In the tree, it opens the project, the groups, the Lineage and Map heads and the PR stack rails on the path. In the flat list, it opens the same Lineage and Map heads and PR stack rails. With Group by a facet, it also opens the first shut section that shows the row (not as a context row). It then scrolls to the row (instant with reduced motion), and the row flashes for about 1.5 s. The row's stop gets focus. A result that the view hides and a settled result have no Show in tree. Find never changes a view setting.
- **Settled search.** With a query, the last row is "Search settled threads". A pick calls `GET /find?q=<query>`. The server runs `find` over the settled threads of the settled tree and returns `{ hits, total }`: at most 50 `{ t, project, parent }` rows, best first, with `t.children` empty, and the count of all matches. The rows show in a "Settled" group below the active ones. When `total` is more than the rows, a muted line "N more, keep typing" follows the group; it is not a result, so the keys skip it. The server keeps the settled rows (for Find and for `GET /settled`) until a settled thread, a project, the title of a thread, the stack fields of a live PR, a spawner or a virtual link changes. Until then, the fields that depend on the clock and a map key that is read late can lag. For the rest of the dialog session, a change of the query fetches the group again after 200 ms, and a newer query cancels the older request. On close, Find goes back to active threads only. A missing or blank `q` gives `{ hits: [], total: 0 }`.
- **Actions group.** The "Actions" group holds the PR graph item (see "PR graph" › Where it opens).
- **Empty and no match.** An empty input lists the threads with the newest **Last run**, up to 8 ("Recent"). With none, an icon state reads "Find by title, issue key, project, branch or #PR". With no match, an icon state reads "No thread matches", plus the "Search settled threads" row when it applies.

**Page keys.** One `keydown` handler holds all page keys (`pageKey` in `src/page/keys.ts` decides). A plain key does nothing with a modifier (`G` and `D` take Shift and no other modifier), on key repeat (except `j`, `k`, ↑ and ↓), when the event is handled, while focus is in an input, a textarea or a contenteditable element, while the Settings panel is open (except `,`), and while Find, a dialog, an alert dialog, a menu or a listbox is open.

**Row keys.** A stop is an element with `data-stop`: the title link of each visible thread row, the fold button of each project, group, PR stack, Lineage header, Map header and flat section, the fold chevron of a Lineage root row, a map thread row and a run row (`fold:<id>`), and the header of a stack rail with no fold (`rail:<id>`). Focus is real DOM focus, and the tab order does not change. The stop list is the stops in DOM order inside the list. It skips an inert row, a row in a closed fold and a hidden row. `j` and `k` focus the next or previous stop, and do nothing at the ends. With no stop focused, the first one focuses the first stop that lies inside the list view. ↑ and ↓ do the same only when a stop has focus, and call `preventDefault` only when they move, so the page scrolls otherwise. A move scrolls the stop into view only as needed. On a thread stop, Enter opens the thread (the link), `s` opens the Send dialog for the row when the `t3` CLI is available, and `e` settles the thread (`POST /t3/settle`, with the Undo toast of Looks done › Undo). On a row of the Settled list, `e` unsettles the thread; the page then reveals it where it lands and focuses its title stop, as after Undo. On a header, Enter folds or unfolds, and `s` and `e` do nothing. On the `fold:<id>` stop of a map root row, `p` pins the map root. On a stop whose item can be pinned, `p` pins or unpins it (see "Pins"). On a group head with a graph scope, `g` opens the PR graph of its scope (see "PR graph"). `m` opens the Row menu of the row (see "Row actions" › Keys). `o` toggles the details of a thread (the group fold on a group head row) or the fold of a header, `l` opens them and `h` closes them, as in vim. `l` on an open fold and `h` on a closed fold do nothing. The drag handle is not a stop. While a stop has focus, the page keeps its id and index. When a render moves the row and focus is lost, focus returns to the row. When the row leaves, focus goes to the stop at the old index, or to the page when no stop is left. When a fold closes with focus inside it, focus goes to its header. The focus ring is an inset outline on the row or header, not only on the link or button. With a Catch-up line, the ring covers the whole row, not only the title column.

**Target row.** The row keys act on one target row: the row of the last input, a mouse move or a focus move. A `pointermove` over a thread row, a Map head or a header (not a touch, and not a move at the same point, so a scroll under a still mouse keeps the target) makes the main stop of that row the hover target (`hoverTarget` in `src/page/stops.ts`). The main stop is the first stop of the row that is not a `fold:<id>` stop. A move over no row, a pointer leave out of the list box, a Tab keydown and a focus move into the list clear it. Focus that returns to the element that had it when focus left the list (an overlay that closes) keeps it. A move while Triage or the Settings panel is open sets no target. Hover does not move focus and shows no focus ring: the target row has `data-key-target` on its stop, the row hover background and a 1px inset border. With a hover target, the page key handler reads it in place of the focused element. A hovered row that left or went inert gives no target. With focus in a field, the focused element is the target. `j`, `k`, ↑ and ↓ move focus to the stop after or before the hovered row, and the focus move clears the hover target. `e` on a hovered row moves no focus; the old-index rule applies only to a row that had focus. The page key guards do not change.

**Hover-only facts.** A fact that shows only in a hover gets a keyboard path, with no new Tab stop and no new key. The status icon, the row age and the project icon (with project names off) have their tooltip text as the accessible name. A head stop (group, project, PR stack, Map header) adds its hover text ("Last run <date> · <title>", the repo name of a project) to its accessible name, and a closed fold adds its counts (or the phrase of each thread when it shows one icon per thread). A screen reader reads them on `j` and `k`.

- **`n`.** Open next.
- **`G` (Shift+g).** Opens the PR graph at All (see "PR graph" › Where it opens).
- **`t`.** Opens Triage mode. While Triage mode is open, the page keys stop, except Cmd+K, Cmd+Z and `?`.
- **`d`.** Opens the Looks done dialog. It does nothing when no thread looks done.
- **`v`.** Opens the view list: the picker when it shows, else the same list as a menu under the active pill (see "Views and grouping" › Header).
- **`[` and `]`.** Make the previous or the next view active, in pill order. They wrap at the ends.
- **`1` to `9`.** Make the Nth view active: `1` is "All", `2` is "Needs you", then the saved views in pill order. A digit with no view does nothing. While Triage mode is open, the digits pick chips (see **Triage mode**).
- **`f`.** Opens the Filter menu with focus in "Add filter…".
- **`D` (Shift+d).** Opens the Display popover. Shift with `d`, so Caps Lock alone does not count. Below 560 px it opens the Filter menu at "Display…".
- **Cmd+S (Ctrl+S off macOS).** Saves the modified view. On a modified "All" or "Needs you" it opens Save as new. It calls `preventDefault` only when it acts. With no modified view it does nothing and the event keeps its default.
- **Cmd+Shift+S (Ctrl+Shift+S off macOS).** Opens Save as new for the modified view. It calls `preventDefault` only when it acts.
- Discard has no key.
- **`,`.** Opens the Settings panel, and closes it while it is open. It does nothing in a field or with a dialog open.
- **Cmd+Z (Ctrl+Z off macOS).** Undoes the settles in the "Settled N · Undo" toast while it shows, and calls `preventDefault`. It takes its modifier and no other. With no toast, in a field, with an overlay or the Settings panel open, it does nothing and the event keeps its default (native undo).
- **Cmd+K (Ctrl+K off macOS).** Opens Find, also from a text field. It calls `preventDefault`. It does nothing while another dialog or a menu is open. In the open Find dialog it closes Find.
- **`?`.** Opens the Key list, and closes it while it is open. It is the `?` character, so Shift is allowed; Cmd, Ctrl or Alt is not. It works on the page, in Triage, in Find and in the PR graph modal, and also over the Settings panel to close the list. In Find it works only while the query is empty, and then types nothing. It does nothing in another field, on key repeat, and with another dialog or a menu open. The Triage keys and the PR graph keys take no Shift, so they let it through.
- **`/`.** Not a page key.

**Key list.** A dialog (`KeyListDialog` in `src/page/key-list.tsx`) titled "Keys", with the line "Every key, by place. Where you are comes first." `KEY_GROUPS` in the same file is the one list of every key, by place: Page, Focused row, Focused header, Triage, Find, PR graph, Up next window and Desktop app. The modifier keys follow the Cmd/Ctrl rule (⌘K or Ctrl+K, as `FIND_KEY`). The Up next shortcut shows as ⌥⌘U, or Win+Alt+U on Windows. Text that names the hold of the key hints says "Hold Ctrl" on Windows.

- **Current place.** `keyPlace` (`src/page/keys.ts`) reads it when `?` opens the list: Find or the PR graph modal when open, else Triage when open, else Focused row for a focused thread stop, Focused header for a focused header stop, else Page. "Show all keys" in Settings opens it at Page. That group comes first, with a "Here" badge and a tinted box. The other groups keep the list order.
- **Desktop groups.** "Up next window" and "Desktop app" show only when `window.desktopBridge` exists.
- **Close.** Esc or `?` closes it. Focus goes back to the element that had focus, also inside Find, Triage, the PR graph or the Settings panel ("Focus after an overlay"). A click inside the list does not close the Settings panel.
- **Fit.** All eight groups fit at 1280×800 with no scroll. At 720 px and below the dialog is full screen and scrolls (see DESIGN-SPEC.md › Key list).

**Focus after an overlay.** `useOpenerFocus` (`src/page/opener-focus.ts`) handles Find, Send, Looks done, Start, Local model setup, PR graph, the Key list, the Triage card and the Settings panel. Menus and the ⋯ toolbar return focus on their own.

- **Opener.** When focus first enters an overlay, the page records the element that had focus: the opener, with the stop it is or sits in and that stop's index. An overlay opened from a menu or a popover takes its trigger as the opener: for a submenu, the trigger of the top menu; for a right-click menu, the element that takes its focus. An overlay opened from a closing overlay takes that overlay's opener, so a PR graph or a Start dialog opened from Find returns to Find's opener.
- **Close.** When the overlay leaves the page and focus fell to `<body>`, focus goes to the target that `closeTarget` picks: the opener while it can take focus; else the opener's stop when it rendered again; else, for a stop opener, the stop at its old index; else the first stop inside the list view; else nothing.
- **Pointer close.** When a click closes the overlay and puts focus on an element, focus stays there.
- **Own targets.** Find › Show in tree focuses the revealed stop. See also Triage › Focus, Looks done › Dialog and the Settings panel.

**Key hints.** No key hint shows at first. `useKeyHints` (`src/page/key-hints.tsx`) and `holdRule` (`src/page/key-hints.ts`) set `data-key-hints` on `<html>` after the user holds the **hold key** alone for 300 ms. The hold key is Ctrl on Windows and Alt/Option on any other OS. On Windows, an Alt release can move focus to the browser menu, and Ctrl alone does nothing. The hold hides on hold key up, on any other keydown, on pointerdown and on window blur, so Ctrl+C shows no hints. A shorter tap shows nothing. A repeated keydown of the hold key does not hide. The hold key with another modifier starts no hold. The hold calls no `preventDefault` and changes no key. Every key hint floats (`position: absolute`, `pointer-events: none`) and takes no space, so no element moves.

The hints are:

- `t` on the Triage button, `d` on the "N look done" button and `,` on the Settings cog (hidden at 720 px and below).
- `⌘Z` (`Ctrl+Z` off macOS) on Undo in the "Settled N · Undo" toast.
- The row hint on the target row (see **Target row**): the hovered row, else the row that has a stop in focus. See "Row actions" › Keys.
- `G` on the PR graph button in the header.
- `v` on the active pill or the view picker, `f` on the Filter button, `D` on the Display button, `⌘S` on Save and `⌘⇧S` on Save as new (`Ctrl+S` and `Ctrl+Shift+S` off macOS). The pills have no digit hints; the legend bar shows `1–9 View`.
- In the PR graph modal: `↵ Thread` (only with a thread) and `p PR` on the focused card, `s` on the scope picker and `r` on Refresh. `a` has no hint.
- The key of each control in the Triage card and the run card: `j →` on Skip, `esc` on Close, `⌘↵` or `Ctrl+↵` on Send or Answer, and `r` at the Reply field in the Triage card.
- A legend bar over the bottom of the page with every key of the Page group of the Key list, `? Keys` last. It shows only while Triage, Find and Settings are closed.
- A bar over the bottom of the Find list: `↑↓ Move`, `↵ Open`, `⇧↵ Show in tree`, `esc Close`. With the "Enter in Find" switch on, it shows `↑↓ Move`, `↵ Show in tree`, `⌘↵ Open` (`Ctrl+↵` off macOS), `esc Close`.
- In the Up next window: `n` on Open next, `↵` on the row in focus, and a bar over the bottom of the list: `j k Move`, `↵ Open`, `n Open next`, `esc Hide`.

The "Show key hints" switch in the Appearance group sets `thread-tree:key-hints` (on by default). Off, the hold does nothing. The Up next window reads the same setting and follows a change at once. A touch device (`(hover: none), (pointer: coarse)`) has no hold and no hints. The ⌖ button in a Find row has the tooltip "Show in tree (Shift+Enter)". It shows only with the "Enter in Find" switch off.

The header has a System / Light / Dark choice. The full design is in [DESIGN-SPEC.md](DESIGN-SPEC.md).

## Row actions

Source: the wayfinder map `row-actions` in the wiki (tickets 01 to 07). Inventory of the old controls: `research/row-controls.md`. Screenshots: `assets/`.

Each row puts its actions in one **Row menu** (`⋯`). The row itself keeps only what the user reads at a glance, the **Open link**, the **Fold** and the pinned mark. This section wins over older text in other sections.

### Row menu

- **Button.** A quiet icon button with `Ellipsis` 14px, label "Row actions", in `ROW_BUTTON`. It always shows, on fine and coarse pointers. It does not morph to `X`. While the menu is open, the button shows its pressed look (`aria-expanded`).
- **Open.** A click, a tap, Enter or Space on the button, or the key `m` on the row's stop. A right-click on the row opens the same items at the pointer (see "Right-click"). A hover never opens it.
- **Form.** A vertical dropdown under the button, aligned to its end edge, in a portal. It flips up when there is no room below. Each item has an icon, a label and, at its right end, its key as a `Kbd` (when it has a key). On a coarse pointer the keys do not show.
- **One at a time.** Opening a menu closes the one that is open.
- **Close.** A pick, a click outside, Escape, or Tab.
- **No item, no button.** A row whose menu would be empty shows no `⋯`.

### Items

Pin comes first. Then the thread items, then the group items.

| Item                      | Icon                                | Key | Label                                                                                                 | Shows on                                                          |
| ------------------------- | ----------------------------------- | --- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Pin / Unpin               | `Pin`                               | `p` | "Pin" / "Unpin" ("Pin group" / "Unpin group" when the row is a thread row and the pin is its group's) | every row that can be pinned (see "Pins")                         |
| Settle / Unsettle         | `CircleCheckBig` / `Undo2`          | `e` | "Settle" / "Unsettle"                                                                                 | thread rows                                                       |
| Send message              | `Send`                              | `s` | "Send message"                                                                                        | thread rows with a send target                                    |
| Start workflow            | `Workflow`                          | —   | "Start workflow", with a submenu                                                                      | thread rows and stack rail headers, when a workflow fits          |
| Copy                      | `Copy`                              | —   | "Copy", with a submenu                                                                                | thread rows                                                       |
| PR graph                  | `GitBranch`                         | `g` | "PR graph"                                                                                            | heads that have a graph scope (see "PR graph" › Where it opens)   |
| Collapse all / Expand all | `ChevronsDownUp` / `ChevronsUpDown` | —   | "Collapse all" / "Expand all"                                                                         | group rows, milestone groups and project headers with inner folds |
| Open in Linear            | `ExternalLink`                      | —   | "Open in Linear"                                                                                      | Linear project headers with a Linear link                         |
| Copy link                 | `Link2`                             | —   | "Copy link"                                                                                           | Linear project headers with a Linear link                         |

- **Copy** opens a submenu: "Copy thread link", "Copy worktree path" and "Copy branch name". An item with no value does not show.
- **Scope headings.** When one menu holds thread items and group items (the Lineage root row), a separator and the muted headings "Thread" and "Group" split them. Pin stays first, above the headings. Other menus have no heading.
- **Disabled items** stay in the list, greyed, with the reason in a muted line under the label. Send and Start workflow with no `t3` CLI say "Needs the T3 CLI". A disabled item takes focus, but a pick does nothing.
- **Start workflow** opens a submenu that lists the workflows that fit the row, as the old `Workflow` button menu did (see "Start workflow" › Where it starts). A pick opens the start dialog.
- **Collapse all / Expand all** acts as the old row `FoldAll` button: "Collapse all" when the row and all its inner folds are open, else "Expand all". The row's own fold is not in the menu.
- **Settle.** A pick sends the request (see "Send message" › Settle icon). The menu stays open while the request runs, with a spinner on the item. On success the menu closes. On a failure the item turns red, the error shows in the muted line under its label, and the menu stays open until a click outside or Escape.

### Menu per row type

| Row                                                            | Items                                                                                                |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Top-level thread row (tree, flat)                              | Pin, Settle, Send message, Start workflow, Copy                                                      |
| Nested member, stack member, run step thread, Settled list row | Settle (Unsettle in the Settled list and on a held row), Send message, Start workflow, Copy. No Pin. |
| Lineage root row                                               | Pin group; Thread: Settle, Send message, Start workflow, Copy; Group: PR graph                       |
| Map thread row inside a group                                  | Thread: Settle, Send message, Start workflow, Copy; Group: PR graph. No Pin.                         |
| Lineage header, Map header                                     | Pin (when it can be pinned), PR graph                                                                |
| Reviews                                                        | Pin, Collapse all                                                                                    |
| Milestone group                                                | Collapse all                                                                                         |
| Project header (T3 or Linear)                                  | Pin, Collapse all, Open in Linear, Copy link                                                         |
| Stack rail header                                              | Pin (when the rail is a unit), Start workflow                                                        |
| Run row                                                        | Pin (top-level run row only)                                                                         |
| Flat section header                                            | none: no `⋯`                                                                                         |

### Right-click

The page has one menu for right-clicks (`PointerMenus` in `src/page/chip-menu.tsx`). It takes the place of the browser's menu. It has the form, the keys and the close rules of the Row menu.

- **Row.** A right-click on a row with a `⋯` opens the items of its Row menu.
- **Chip menu.** A right-click on one of these opens its own menu, not the menu of the row:

| Right-click on                                                             | Items                                                                                                                             |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| PR chip, PR stop of a stack rail header, PR line in Details, PR graph card | Open PR, Copy link, Copy PR number, Copy branch name (with a known head branch), Copy as Markdown, Start workflow (when one fits) |
| Issue key chip                                                             | Open in Linear, Copy link, Copy issue key, Copy as Markdown. With no Linear link: Copy issue key only.                            |
| Stack number chip                                                          | Copy stack number, Copy PR links (when a stop has an open PR, or a PR of the joined stack that the chip names has one)            |

- **Copied text.** The PR number is the bare number, for example `123`. The Markdown of a PR is `[title](url)`, or `[#123](url)` with no title. The Markdown of an issue key is `[ENG-6081](url)`. "Copy PR links" gives a Markdown list of the open PRs of the rail stops, bottom first. On the chip of a joined stack it lists the open PRs of that stack.
- **Toast.** Each copy shows a toast for 2 s, for example "Copied #123". A failed copy shows "Could not copy". A click on the stack number chip shows the same toasts.
- **Place.** A Chip menu opens below its chip, stop or Details line, aligned to its start edge, so that it does not cover it. It flips up when there is no room below. The menu of a row and of a PR graph card opens at the pointer.
- **Browser's menu.** It stays on selected text, in text fields, on the Details text and on a row with no `⋯`.
- **Open by key.** The Menu key or Shift+F10 opens the menu of the focused element. ↓ goes to the first item.
- **Focus.** After the close, focus goes to the chip, else to the stop of its row. In the PR graph it goes to the card. A click outside keeps its own focus.

### Row layout

- **Thread row.** Drag handle · status icon (with phrase and Wait) · issue key chip (the Linear link) · project badge · pinned mark · title (the Open link) · chips · PR chips · age · `⋯` · Details fold.
- **Lineage root row** (and a map thread row inside a group, with no drag handle). Drag handle · fold · group node · status · chip · project badge · pinned mark · title · fold marks (folded group) · chips · PR chips · age · `⋯` · member count.
- **Header rows** (Lineage and Map header, Reviews, milestone, project header). Drag handle · fold · group icon (not on a Lineage or Map header: its node shows the icon) · name · Open link · pinned mark · closed summary (the fold marks on a Lineage and Map header) · then, at the row end, `⋯` and the member count (Lineage and Map header only).
- **Stack rail header.** Drag handle · fold (tree only) · `Layers` · pinned mark · base · PR stops, up to 2 / 4 / 6 / 8 by header width (a shown stop with branches adds its `⑂n ⧉m` tally) · `+M` for the rest · "+N other threads" · `#N` · `⋯` at the row end.
- **Run row.** Drag handle · fold · run icon · pinned mark · title (the Open link) · step strip · fold marks (folded run only) · phrase · workflow name · age · `⋯`.
- **End slot.** The last 20px of a row is one slot: the Details fold on a thread row, the member count on the Lineage root row, a map thread row and the Lineage and Map header, empty on other rows. The slot keeps its width when it is empty, so each `⋯` sits at the same distance from the row end.
- **Gone from the row.** The PR graph button, the `Workflow` button of the stack rail, the hover `FoldAll` button of group rows and project headers, the hover Pin button, and "Open run in T3".

### Pinned mark

- An unpinned row shows no pin control and keeps no space for one.
- A pinned row shows a filled `Pin` 14px in `text-rose-500`. No status or PR mark uses rose. On a thread row and a run row it sits directly left of the title. On a header row it sits after the Open link, or after the name when the row has no Open link. On a stack rail header it sits after `Layers`.
- The mark is a button, label "Unpin". A click unpins. On a coarse pointer it takes the 44px `ROW_BUTTON` size.

### Open link

- **Thread rows** (tree, flat, stack rail, nested, Lineage root, run row, Settled list): the title is the T3 link. On a thread row with an issue key, the key chip before the title is the "Open in Linear" link. No extra icon.
- **Header rows**: an `ExternalLink` 12px bare link, no button frame, directly after the name and outside the fold trigger. Labels: "Open map thread in T3", "Open root thread in T3", "Open in Linear". The Lineage and Map header show it only when the group has a thread link.
- It always shows, on fine and coarse pointers. It is the one row action outside `⋯`. On a coarse pointer its hit area grows to 44px. The name truncates first, so the link stays next to it at every width.

### Fold

- **Icon.** Every fold uses `ChevronRight` 14px. It points right when closed and turns 90° (down) when open. `FoldIcon` and the run fold's `ChevronDown` go away.
- **Motion.** The icon turns in 200ms and the content slides (Collapsible). Both are off with reduced motion. This includes Lineage and Map members and run steps.
- **Details** is a fold, with the same icon, turn and motion.
- **Place.** Group-like folds sit at the row start: group row, milestone, project header, stack rail, Lineage and Map header, Lineage root row, run row. Thread Details stays in the end slot.
- **Trigger.** On a header row (group, milestone, project, stack, Lineage and Map header) the whole row is the fold trigger and the stop, as before. On the Lineage root row, a map thread row and the run row the title is the Open link, so the chevron alone is the trigger. It has its own stop (`fold:<id>`), labelled "Fold group" / "Unfold group" or "Fold run" / "Unfold run".
- The run fold state is not stored, as before.
- **Branch fold.** A branch rail with two or more rows folds from any dot of its chain, under `branch:<stack id>:<first PR of the chain>` (see "Virtual stacks" › Folds).

### Member count

- Only when a Lineage group or a Map label is folded. An open group shows no count.
- A `MessageSquare` 14px icon in the end slot, with the count as a small round badge on its top-right corner.
- It counts all member threads at any depth, settled ones included.
- `role="img"`, and `aria-label` and title "N threads" ("1 thread").

### Fold marks

- A closed fold that hides threads shows up to two quiet chips: "N needs input" (a filled `Diamond` in the needs-input color) and "N working" (a `LoaderCircle` in the working color). A chip with a count of 0 does not show. An open fold shows none.
- "N needs input" counts threads with the status `needs-input`. "N working" counts threads with the status `working`, `starting` or `blocked`. Settled threads and held rows do not count. A run node does not count, but the threads of its steps do.
- The word of each chip is hidden below the `narrow` breakpoint, and the icon and number stay. The text has a real space, so a screen reader reads "2 working".
- The loader turns only while a counted thread has the status `working`. With reduced motion or a lost T3 connection it is still.
- The chips are not positioned, so the click on a fold trigger that covers its row still folds the fold.
- A folded header adds "N needs input, N working" to its screen reader name.
- Where the marks show:
  - **Lineage group and Map label.** On the root row, first in the row end. On a header, after the pinned mark. They count the members at any depth, also those the view leaves out, as the member count does. The head is not counted: a root row shows its own status.
  - **PR stack rail.** Beside each pile in the rail body (merged, more, branch), counting the threads of its rows at any depth. The "N merged" button in the rail header has none.
  - **Flat section and tree subsection.** In the closed header, after the count. They count what the header counts. A section or subsection under a Group by or Subgroup by `status` shows none: its label names the status.
  - **Run row.** When the run is folded, before the phrase, counting the threads of its steps.
- **Not marked.** A Reviews, milestone or project header and a group row already show each hidden thread or a count for each status. "+N other threads" hides context rows, not a group.

### Keys

- **Actions keep their keys and act with the menu closed.** On the focused stop, `p` pins or unpins, `s` opens Send, `g` opens the PR graph of the head. A key does not need a visible button. When the row has no such item, the key does nothing.
- **`m`** opens the Row menu of the focused stop's row and focuses its first item. It does nothing on a row with no `⋯`.
- **`o`, `l`, `h`** act on the Details fold of a thread row, and on the row's fold on a header, the Lineage root row and the run row. On the `fold:<id>` stop they act on that fold.
- **Stops.** The run row fold and the Lineage root row fold are stops (`fold:<id>`). A stack rail header in the flat list and in a Map group is a stop (`rail:<id>`), so `p` and `m` reach it. There, Enter, `o`, `l` and `h` do nothing, because it has no fold trigger.
- **Row hint.** On the row whose stop has focus, the hint lists the keys that act there: `o Details` on a thread row, `o Fold` on the Lineage root row, a header and a run row, then `s Send` (when Send is available), `e Settle` (`e Unsettle` in the Settled list) on a thread row, `p Pin` (when the row can be pinned), `g Graph` (when the head has a graph scope) and `m Menu` (when the row has `⋯`).
- The Key list (see "UI" › Key list) has `m` Row menu in the Focused row and Focused header groups.

### Menu keyboard

- Opening with Enter, Space or `m` focuses the first item. A click opens with no item focused.
- ↑ and ↓ move through the items, disabled ones included, and wrap. Home and End go to the first and last item. A typed letter goes to the next item that starts with it.
- → or Enter on Start workflow opens its submenu and focuses its first item. ← or Escape closes the submenu and focuses Start workflow.
- Enter or Space picks the focused item.
- Escape closes the menu and returns focus to where it was before the open: `⋯` after a click or Enter, the row's stop after `m`. Tab closes the menu and moves focus on, as in any menu.
- While the menu is open, the page keys stop (see "UI" › Page keys).

### Touch and narrow width

- On a coarse pointer `⋯`, the pinned mark and the Open link take the 44px hit size. A tap opens the menu. Menu items are 44px high. Key hints and the `Kbd` keys of the items do not show.
- Below 720px a thread row stays on one line and sheds parts by width (DESIGN-SPEC.md › Narrow screens). Below 480px the title moves to its own line, and the cluster with `⋯` and the end slot stays on line 1. The pinned mark stays on the title line. On header rows the name truncates, and the Open link and the pinned mark stay after it.
- The menu is at most the page width less 16px on each side. A submenu with no room at the side opens over the menu.

## Live updates

1. The backend keeps the thread map from the stream.
2. On each change, it builds the whole tree again. Changes coalesce: the build runs 150 ms after the last change. It never runs later than 1 s after the first change, also under steady traffic. A build makes each tree once for each set of parameters. The "last update" time of the tree is rounded down to the minute.
3. It pushes the tree as JSON on `GET /events`. The tree has no settled threads. It carries a `settled` signature: the count, the newest settle and the newest update of the settled threads. When the signature changes, the page fetches its loaded Settled rows again. `GET /settled?after=&limit=` returns `{ items, next, total }`: the settled threads, newest settle first, each with its project. `after` is the `next` of the previous page. `limit` defaults to 50 and clamps to 1..1000. `next` is null on the last page.
4. The page renders each tree it gets. It does not apply diffs.
   - **Recovery** (`src/page/live.ts`). The server sends a full tree or a `ping` event at least every 30 s. It sends a `ping` when the tree did not change since the last push to this connection. A `ping` has no tree. It resets the watchdog and the attempt count. With no message for 75 s, the page closes the stream and opens it again. When the browser closes the stream for good, the page opens it again after 1 s × 2^attempt, at most 10 s. A tree push resets the attempt count. While the stream is down, a banner says "Live updates stopped: the rows can be out of date. Reconnecting… Last update HH:MM." Its "Reconnect now" button opens the stream again at once. The first push hides the banner.
5. `Bun.serve` closes a connection after 10 s with no bytes. Call `server.timeout(req, 0)` on the SSE request.
6. Stop the push timer when the client disconnects.
7. The page also sends `rules=<ids>` (the placement rules, see "Placement rules") and `labels=<names>` (the Watched labels, see "Label pills"). The backend builds one tree for each set of parameters and sends it to all connections with that set.
8. The page also sends `linear=1` when it needs the Linear project and milestone of each thread (see "Linear grouping"). `tree=linear` asks for the Linear layout (see "Tree"). Both are part of the set of parameters.

## Linear grouping

### Linear source

The server knows the Linear project and milestone of each issue key in the tree. The grouping in the page uses this data.

- **API key.** The user pastes a personal API key in the API key field of the "Linear links" fold. The page sends `POST /linear-key` with `{"key": "…"}`. The request is JSON only, like `/token`. The server answers 415 without JSON and 400 for a bad key (one line, at most 4096 bytes). Else it writes the key to the key file (mode `0600` on macOS), uses it at once and answers 204. The server never sends the key back.
- **Key file:** `LINEAR_KEY_FILE`, else `~/.config/t3-thread-tree/linear-key`. When the file holds no key, `LINEAR_API_KEY` from the env is the fallback. The desktop app sets `LINEAR_KEY_FILE` to its data folder.
- **Key state.** The tree carries `linearKey`: `no-key` with no key, `rejected` after Linear refuses the key, else `ok`. The fold shows the workspace text, only when a workspace is set, then "Key set" (green), "Key not set" (yellow) or "Key rejected" (yellow), joined with " · ".
- **Hitome.** A fetch first reads the local store of Hitome, `~/.local/share/hitome`, when it exists. The file of an issue is `linear/<TEAM>/<KEY>.json`. It answers only when it is complete and the issue is not in `pending` of `me.json`. The last Linear round in `me.json` must be at most 4 min old. An old key of an issue that moved to another team goes through `previousIdentifiers` in the `index.jsonl` files. Only the other keys go to Linear. The API key stays necessary: with no key there is no fetch, also not from Hitome. The reader is `src/server/hitome.ts`.
- **Request.** `POST https://api.linear.app/graphql` with the header `Authorization: <key>` and no `Bearer`. One batch asks `issues(filter: { id: { in: $keys } }, first: 250, includeArchived: true)` for `identifier`, `previousIdentifiers`, `project { id name url }` and `projectMilestone { id name targetDate }`. A key matches a node by `identifier` or by `previousIdentifiers`. More than 250 keys go in pages. A key that the batch misses gets one `issue(id:)` call, for an issue that moved to another team. A key whose number has a leading zero, like `AB-00012`, always gets an `issue(id:)` call, because Linear refuses a whole batch with such a key. A batch that Linear refuses with `INVALID_INPUT` or `INPUT_ERROR` sends its keys to `issue(id:)` calls. A key that Linear does not know has no project.
- **Cache.** The server keeps the answers in memory, like the label store. The rule is a pure module with no network (`src/server/linear.ts`). The network calls are in `src/server/linear-api.ts`.
- **Refresh.** The server fetches only while a connection sends `linear=1`. It fetches the keys it has not tried yet when the key set of the visible threads changes. It sends every key again each 10 min, and when the user saves a key, also with no page that sends `linear=1`. Each fetch asks Hitome first. Hitome can show a renamed project or milestone, or a new target date, about a day later, and longer for a closed issue. The server does not fetch on a T3 `updatedAt`. One fetch runs at a time. A new answer that changes the data, or the key state, pushes the tree.
- **Fallbacks.** No key: no fetch. HTTP 401 or `AUTHENTICATION_ERROR`: keep the data, report `rejected`, and fetch again only after the user saves a key. HTTP 429 or `RATELIMITED`: keep the data, and fetch all keys again after `Retry-After` seconds (60 s when it is missing). This retry runs once even with no `linear=1` page, because it follows a fetch on save or a full refetch. A network error or a 5xx: keep the data. The next 10 min refresh tries again. A key that was tried and failed is not sent again until then. The data from Hitome stays when the request to Linear for the other keys fails. An answer to an older key is dropped.
- **Tree data.** With `linear=1`, each thread carries `linear` for the first issue key of its title: `{ project, milestone }`, each `null` when the issue has none. `linear` is `null` with no key, no answer yet, or no `linear=1`.

### Tree

With `tree=linear`, the server builds `projects` with `buildLinearTree`, not `buildTree`. `tree=linear` always comes with `linear=1`; `linear=1` alone gives the Linear data in the project layout. The levels are Linear project, then milestone, then thread. There is no T3 project level and no issue-key level. Each thread node carries `t3Project` (`{ id, label }`), the T3 project of the thread, also on nested threads. Other users of the tree (`/find`, `/settled`) never send `linear=1`.

- **Stack placement.** With the default rule order, a PR stack stays whole in one milestone (see "PR stack, Linear layout" in "Placement rules").
- **Placement.** The same chain of placement rules as the T3 tree, with the Linear layout (see "Placement rules"). A member of a **Lineage group** goes into its group, which follows its root (see "Lineage groups"), whatever its own key.
- **Launched by.** A thread that has a spawner and does not nest under it (the Lineage group rule is off) gets `launchedBy`, as in the T3 tree.
- **Top level.** The Linear projects, Reviews, "No project" and the loose threads form one list. No item has a fixed place. A group with no thread is left out. Reviews holds its threads directly, with no key subgroups.
- **Loose threads.** They have no group header and no fold. The server sends them in one branch with the id `lf:loose` and an empty label. The page puts each one in the top-level list as its own item.
- **Order.**
  - The top-level list sorts by the oldest thread of each item. This is the Manual base order. "Last updated" sorts it by block time instead.
  - Milestones sort by target date, soonest first, then milestones with no date, then "No milestone". The oldest thread breaks a tie.
  - Threads in a group sort by creation time. Nested threads sort the same way.
  - Stack mates sit next to each other in stack order, at the place of the oldest mate.
  - In a milestone, the stack branches and the plain threads form one list. A stack sorts by its block time and drags as one unit.
- **Headers.** Project: name, project URL, thread count. Milestone: name, target date, count. Reviews and No project: name and count. The server sends no count.
- **Ids.** These ids feed the fold store and the order lists. They never clash with the T3 ids `p:` and `g:`.

  | Group          | Id                    |
  | -------------- | --------------------- |
  | Linear project | `lp:<projectId>`      |
  | Milestone      | `lm:<milestoneId>`    |
  | No milestone   | `lm:<projectId>:none` |
  | Reviews        | `lf:reviews`          |
  | No project     | `lf:none`             |
  | Loose threads  | `lf:loose`            |

- **Payload shape.** Every top-level group and every milestone group has `linear`. A project has `linear.url`. A milestone has `linear.date` (`"YYYY-MM-DD"` or `null`). Reviews and No project have `linear: {}`. A branch of the T3 tree never has `linear`. Each group has a `kind`, so the page tells Reviews and No project from a project with no label match. Projects have milestone branches in `branches` and no `threads`. Milestones, Reviews and No project hold the threads.

## Label pills

Source: map [pr-label-pill](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/pr-label-pill/map.md), tickets [Where do PR labels come from, and how fresh are they?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/pr-label-pill/tickets/001-label-data-source.md) (research on branch `research/pr-label-source`), [How does a Label pill read in the row?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/pr-label-pill/tickets/002-label-pill-look.md) (prototype on branch `prototype/label-pill-look`), [How does the Watched labels section in Settings work?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/pr-label-pill/tickets/003-watched-labels-setting.md).

A Tree or Flat row shows a **Label pill** when one of its PRs has a **Watched label**. The user sets the Watched labels in Settings. The list is empty by default, so no pill shows until the user adds a name.

### Watched labels setting

- **Fold.** Settings › Setup, after "Local model", before "Status icons". Label: "Watched labels". State text: the names joined by ", ", green. With an empty list: "None", neutral tone, not a warning.
- **Form.** One text field, label "Label names", placeholder `ready-for-review`. Hint: "Separate names with commas. A row shows a pill when one of its PRs has one of these labels. Empty: no pills." A Save button and the "Saved." text, as in the Linear form.
- **Parse.** Split on commas, trim the spaces at the two ends of each name, and drop empty names. Keep the order: it is the order of the pill.
- **Storage.** Page storage, key `thread-tree:labels`, the names joined by ",". No server env value. One list for all repos.
- **Stream.** The page sends the list on `/events` as `labels=<names>`, URL-encoded, only when the list is not empty. A change of the list opens the stream again, as a change of `settled` does.

### Match

A PR label matches a Watched label when the two names are equal, case-insensitive. No substring match.

### Labels from T3

The shell stream has no labels. The server reads them with the T3 RPC `pullRequests.detail` on the open shell socket. The `orchestration:read` token can call it.

- **Decode.** Each PR link keeps `host` and `repository` from the stream (empty when the link has none), and the snapshot `updatedAt` (empty with no snapshot). A label with no string name is dropped from an answer.
- **Hitome.** A fetch first reads the local store of Hitome, `~/.local/share/hitome`, when it exists. The file of a PR is `github/<owner>/<repo>/<number>.json`. It answers only for `github.com`, when it is complete and the PR is not in `pending` of `me.json`. For a PR in `authored`, `reviewRequested` or `watched` of `me.json`, the `githubMine` round must be at most 4 min old. For each other PR, the `githubRest` round must be at most 10 min old. The `updatedAt` of the file must not be older than the snapshot `updatedAt`; a link with no snapshot has no such limit. In each other case the server makes the T3 call. The reader is `src/server/hitome.ts`.
- **Call.** A unary Effect RPC `Request` on the shell socket, with its own request id, tag `pullRequests.detail`, and payload `{ projectId, repository, number, host, allowStale: false }`. `projectId` is the thread's. The answer is an `Exit` frame with that request id; its value holds `labels: { name, color, description? }[]`, `updatedAt` and `autoMergeEnabled` (a boolean; absent means the host does not report it). An `Exit` for a detail request does not close the socket; only the `Exit` of the shell request does.
- **Which PRs.** Open PR links with a source other than `stack` and `stack-dismissed`, on top-level threads that are not settled and not archived. These are the PRs that a row can count.
- **When.** While at least one `/events` stream is open, as for comments. The server keeps, per PR (`host`, `repository`, `number`), the snapshot `updatedAt` of its last call. It calls `detail` for a PR when that value differs from the snapshot `updatedAt` on the stream, or when it has no value. This covers the first snapshot, a new PR, a label change on GitHub (it moves `updatedAt`), the first client with a list, and a reconnect (a fresh snapshot with the same `updatedAt` makes no call). A link with no snapshot yet has the value "": it gets one call, then the next call comes when its snapshot arrives. The server saves the value when an answer comes, also a failed answer, and not when a call starts. A call dropped by a socket close saves nothing and is not queued again: the PR gets a call when the next stream snapshot arrives after the reconnect, so a down socket makes no call loop.
- **Push.** An answer that changes the labels of a PR calls the coalesced tree push, as a stream change does. The push comes at most 1 s after the change.
- **Stale answer.** T3 caches a detail for 60 s. When the answer's `updatedAt` is older than the snapshot `updatedAt`, the server queues one more call after 60 s. It obeys the call limit and the eligibility rules, and it is not repeated.
- **Rate.** At most 4 calls at a time; the others wait in a queue. With no stream open, queued calls wait and no new call starts. No polling: the server calls only on a stream change.
- **Store.** The server keeps all labels of each PR in memory, for all connections. It does not keep them per connection, so a new name or a new tab makes no new call.
- **Tree.** Each `PrNode` gets `labels: { name: string; color: string | null }[]`: only the labels that match the connection's list. A settled thread's PRs get `[]`. With no list, all PRs get `[]`.
- **Failure.** When T3 is down, the socket closes, or the call fails, the server keeps the last labels. It calls again on the next `updatedAt` change. A call in flight when the socket closes is dropped.
- **Freshness.** T3 syncs a PR every minute when it changed in the last 30 minutes, else every 5 minutes. So a label change shows in about 2 minutes, or up to about 6 minutes for a quiet PR. T3 does not sync settled threads.

### Label pill

- **Counts.** The open PRs of the row (`state` `open`), all of them, also past the first two chips. Merged and closed PRs do not count. Stack PRs are not row PRs, so they do not count. A settled row has no pill.
- **Where.** One pill per row, in the right group, before the PR chips. Tree and Flat rows only: not in the details block, or the PR stack rail.
- **Several matches.** The pill shows the first matching name in Watched-label order, then "+N" for the other matching names. One label on two PRs counts as one name.
- **Name.** The lucide `Tag` icon, then the initials of the first three words of the label in upper case, mono font. Words split on any character that is not a letter or digit: `ready-for-review` gives "RFR", `do-not-merge` gives "DNM".
- **Color.** The label color (six hex digits with no `#`, as T3 gives it) fills the pill. The text and icon are black when `0.299 r + 0.587 g + 0.114 b > 150`, else white. A label with no color (GitLab can give `null`) uses the `secondary` badge colors.
- **Tooltip.** Each match as "<name>: #<PR>", joined with " · ". Example: "ready-for-review: #3004". The pill is focusable, so the tooltip opens from the keyboard.
- **Phone width.** No change. The pill is at most three letters and "+N".
- **Before the first answer.** No pill and no placeholder. The pill shows when the labels arrive.

## Comment pips

A PR chip in a Tree or Flat row shows a **Comment pip** when its PR has **Unanswered review comments**. There is no setting. The pip is always on.

### Comments from T3

The server reads them with the T3 RPC `pullRequests.activity` on the open shell socket. It uses the same per-PR fetch rule as "Labels from T3": one call per PR, a new call when the snapshot `updatedAt` changes, no polling, and the last value stays on a failure. The call and its payload are as for `pullRequests.detail`, with the tag `pullRequests.activity`. The Hitome file of the PR answers first, by the same rule as for labels. It has all comments of a thread. The server leaves out minimized comments, as T3 does. T3 gives no `name` for a comment on GitHub, so the server takes only the login from the file.

- **Unanswered review comment.** A thread of `reviewThreads` or `overviewThreads` with `isResolved` false, a first comment whose author is not a bot (`isBot` is not true), and a last comment from a person (bots skipped) whose `login` is not the PR author's `author.login`. A thread with no comment does not count. A thread with a `nextCommentsCursor` always counts, because T3 sent only its first comments. A null author counts as "ghost". Each thread counts once, for the author of its last comment that is not from the PR author, or else of its first comment.
- **Which PRs.** The same PRs as for labels: open own PRs on top-level threads that are not settled and not archived. Merged PRs, closed PRs and stack PRs get no pip.
- **When.** While at least one `/events` stream is open. The server starts the calls when the first stream opens.
- **Rate.** At most 4 calls at a time, in a queue of its own. With the labels queue, up to 8 calls to T3 can run at once. The payload is heavier than a detail answer.
- **Tree.** Each `PrNode` gets `comments: { count: number; by: { name: string; count: number }[] }` when the PR has at least one unanswered comment. `by` has one entry per author, with `name` or else `login`, most comments first. Without unanswered comments, the field is not set. A settled thread's PRs get none.
- **Known limits.** A thread resolve that does not move the PR `updatedAt` shows only on the next change of the PR. Hitome can see such a resolve up to 30 min later, so a first read can also show an old pip. When `reviewThreadsTruncated` is true, a long PR shows fewer comments than it has. In a T3 answer, a thread with more comments than T3 sent counts as unanswered, even when the PR author wrote last.

### Comment pip

- **Where.** On the top-right corner of the PR chip. The row does not shift. A chip that a "+N" button hides shows no pip, and a chip that the phone width hides shows none.
- **Look.** A solid 8 px circle in the `status-needs-input` color. A 2 px ring in the page color cuts it from the chip border.
- **Row hover.** The ring goes to 0 and the pip grows to 150% in 200 ms. With reduced motion, there is no transition.
- **Tooltip.** The first line is "#<PR> · <K> unanswered review comment(s)". The second line lists the authors as "<name> ×<count>", or "<name>" for one comment, joined with ", ", most comments first. The pip is a button, so the tooltip opens from the keyboard. Its label is "#<PR>: <K> unanswered review comment(s)".
- **Before the first answer.** No pip and no placeholder.

## Auto-merge mark

A PR chip shows an **Auto-merge mark** when auto-merge is on for its PR. There is no setting. The mark is always on.

### Auto-merge from T3

The `pullRequests.detail` answer of "Labels from T3" gives `autoMergeEnabled`. The same call, the same PRs and the same freshness rules apply, so the mark adds no call. A PR counts as on only when the value is `true`. An absent value is off.

- **Hitome.** A Hitome file counts as on when it has an `autoMergeRequest` or the PR is in the merge queue. A PR in a stack with an `autoMergeRequest` that is not in the merge queue goes to T3. The file of a lower layer also shows the request of a layer above it, and does not tell which layer holds it. A change that does not move `updatedAt` can show late.
- **Tree.** Each `PrNode` gets `autoMerge: true` only when auto-merge is on. Otherwise the field is not set. A settled thread's PRs and PRs that are not open get none.
- **Stack.** The stack has no auto-merge value of its own. The stack number chip shows the mark when at least one open PR of the stack that it names has auto-merge on. Only PRs the server fetches have a value, so a stack PR that no row owns never counts.

### Auto-merge mark look

- **Where.** On the top-left corner of the PR chip, and of the stack number chip. The mark takes no room, so nothing shifts. A chip that a "+N" button hides or that the phone width hides shows no mark.
- **Look.** An outline `Zap` icon in amber, with a halo in the page color.
- **Tooltip.** The mark ignores the pointer, so the chip title carries it. The PR chip link title ends with "auto-merge on". The stack number chip title is "Copy stack number · auto-merge on for #<PR>, #<PR>".

## Model picks

One shared module, `src/server/model.ts`, runs every Model pick: a feature gives its guide, input and JSON schema.

| Pick     | Label           | Model                        | Effort                             |
| -------- | --------------- | ---------------------------- | ---------------------------------- |
| `claude` | Claude Haiku    | `haiku` (`claude-haiku-5-5`) | `--effort medium`                  |
| `codex`  | Codex Luna      | `gpt-6-luna`                 | `-c model_reasoning_effort=medium` |
| `local`  | Local · <model> | `model` from the config      | `reasoning_effort: "none"`         |
| `apple`  | Apple model     | Apple's on-device model      | none                               |

- **Detection:** at start, run `claude auth status` and `codex login status`. Exit 0 means logged in. A CLI that is not on `PATH` (spawn gives `ENOENT`) or not logged in is not offered. On Windows, "CLIs on Windows" finds the command, and a CLI that does not resolve is not offered.
- **Run:** use the tested command lines in ticket 01 (research file on branch `research/headless-cli`), with the prompt on stdin. Do not use `claude --bare`: it ignores the OAuth login. Codex runs with `-C` set to an empty temp folder and reads the schema from a temp file.
- **Answer:** Claude: `structured_output` of the last JSON object on stdout; a failure is `is_error: true` or a non-zero exit. Codex: `JSON.parse` of the text of the last `item.completed` event with `item.type == "agent_message"`; a failure is `turn.failed` or a non-zero exit.
- **Timeout:** 60 s, then SIGTERM. **Cancel:** SIGTERM to the process.
- **Local model config:** `{ baseUrl, model }` as JSON in `~/.config/t3-thread-tree/local-model`, the same folder as the Linear key (`LOCAL_MODEL_FILE` sets another path). No file means no Local model. `baseUrl` is an `http` or `https` URL, with no trailing `/`. `model` is one non-empty line. The server reads the file on each call.
- **Local model offered:** `local` is the last pick, with the label `Local · <model>`, whenever a config is saved, whatever the runtime state. A down runtime or a missing model shows as the run error. The page never picks it on its own: its fallback pick is the first offered pick that is not `local` or `apple`.
- **Local model fold:** Settings › Setup, after "Catch-up", before "Watched labels". It loads `GET /local-model` each time the panel opens, and shows its form after the first answer. The form has a help line ("Runs the Catch-up on a model on this machine. An agent thread can install and set it up for you."), a button "Set up with an agent", "Base URL" (default `http://localhost:11434/v1`), "Model" and "Save". "Save" sends `PUT /local-model` with the JSON config. On success the fold takes the answer, shows "Saved." and the page reloads `GET /models`, so the Local pick shows in the Catch-up fold. On failure the response text shows in the destructive colour. The button sits in `CliGate` and is disabled with no t3 CLI. It opens a dialog "Set up the Local model" with a project select (from `GET /t3/projects`, the project of this repo first, preselected), an editable prompt and "Start thread". On macOS, the prompt tells the agent to install the Ollama app build (`brew install --cask ollama-app`), pull `qwen3.5:4b-nvfp4`, check the model with one strict `json_schema` call, and save the config with `PUT /local-model` on the app origin. "Start thread" sends `POST /t3/start` with the title "Set up the Local model", then closes the dialog. The fold shows the new config when Settings opens again. On macOS, apfel (`brew install apfel`) also works in this fold: base URL `http://localhost:11434/v1`, model `apple-foundationmodel`. The app has no code and no detection for it.
- **Local model setup on Windows:** the same button, dialog, `CliGate` and title, with a Windows prompt. The page picks the prompt with its `WIN` flag. The exact text is in the wiki ticket `012-local-model-setup` of the map `windows` (`t3-thread-tree/issues/windows/`). It tells the agent to:
  1. Stop when the machine is not Windows x64.
  2. Use an Ollama that answers or is installed. Else download `OllamaSetup.exe` from the latest GitHub release of Ollama and run it with `/VERYSILENT /NORESTART /SUPPRESSMSGBOXES`. It needs no admin rights. Wait up to 60 s for an answer.
  3. Pull `qwen3.5:4b-q4_K_M`. The `nvfp4` tag is an MLX build, and a normal Windows install cannot run it.
  4. Check the model with one strict `json_schema` call, and save the config with `PUT /local-model`, as on macOS.
- **Model placeholder:** the Model field shows `qwen3.5:4b-nvfp4`, or `qwen3.5:4b-q4_K_M` on Windows.
- **Local model detection:** `GET /local-model` returns `{ config, state }`. It calls `GET <baseUrl>/models` with a 2 s timeout each time. `state` is `ok` when the list holds `model`, `missing` when the runtime answers but the list does not hold it, `down` when the call fails or is not 2xx, and `unset` with no config. `PUT /local-model` takes the JSON config (415 for other content, 400 for a bad config), saves it, then answers like `GET`.
- **Local model call:** `POST <baseUrl>/chat/completions` with `model`, the guide as the system message, the input as the user message, `response_format` `{ type: "json_schema", json_schema: { name: "answer", strict: true, schema } }`, `reasoning_effort: "none"`, `keep_alive: "30m"` and `max_tokens: 2000`. The answer is `JSON.parse` of `choices[0].message.content`. Cancel and the 60 s timeout abort the request.
- **Offered:** `GET /models` answers the offered Model picks as `{ id, label }[]`.
- **Error text:** the CLI error message (Claude `result`, Codex `turn.failed` message), or "timed out" or the parse error. `stderrTail` is the last 2 KB of stderr. The Local model gives one of these texts, and `stderrTail` is the last 2 KB of the response body, or the fetch error message: "Local model not reachable at <baseUrl>." (the runtime is down), "Model <model> is not in the runtime." (HTTP 404), "The runtime cannot enforce the schema. Install the Ollama app build." (HTTP 501), "The local runtime answered HTTP <status>." (any other failure status), "The local model gave no valid answer." (`finish_reason` is `length`, or the answer is not JSON), "The Local model is not set up." (the config was removed after the pick was offered), or "timed out". The Apple model texts are in "Apple model" below.
- **Demo:** `LOCAL=ok`, `LOCAL=down` and `LOCAL=missing` start `bun run demo` with a saved Local model config in that state; with no `LOCAL`, the demo has no config. A Save in the fold keeps the config in memory. `APPLE=ok` offers the Apple model pick. `CLIS=0` offers no CLI.

### Apple model

Source: wayfinder map `apple-model` in the wiki (`t3-thread-tree/issues/apple-model/`). Tickets 01, 03 and 04 fix the route, ticket 06 measures the Catch-up, ticket 07 sets its rules. The bench helper, `brief.swift`, is on branch `prototype/apple-model-bench`.

The **Apple model** runs through a small Swift helper, `apple-model`, on `FoundationModels` guided generation. The desktop build compiles it and ships it next to `server` in the `.app`. It is an opt-in **Model pick** with the same rules as the Local model: the page never picks it on its own, and never falls back from it. The Windows app has no helper, so it never offers the pick.

- **Helper path:** the first file that exists of `dirname(process.execPath)/apple-model` (the `.app`: `Contents/Resources/apple-model`) and `dist/sidecar/apple-model` (a dev runs `bun run build:apple-helper` by hand, then `bun start`). No env override. In a compiled Bun binary, `process.execPath` is the real absolute path of the binary, whatever the cwd.
- **Detection:** on each `GET /models`, when the helper exists, the server runs `apple-model check`. `available: true` offers `apple` with the label "Apple model", after `codex` and before `local`. Any other answer, a non-zero exit or a spawn error hides the pick, and the server logs the reason. No helper means no spawn and no pick.
- **Icon:** the Apple mark from Simple Icons (slug `apple`, CC0), like the Claude and Codex marks. It shows beside the label in the Catch-up fold radio.
- **`apple-model check`:** prints one JSON object and exits 0: `{"available":true,"contextSize":4096}` or `{"available":false,"reason":"deviceNotEligible" | "appleIntelligenceNotEnabled" | "modelNotReady"}`. It makes no model call.
- **`apple-model run`:** reads one JSON object on stdin, `{ guide, input, schema }`. The guide goes in as `Instructions`, the input as the prompt, the schema as a `GenerationSchema` decoded from JSON. It prints one JSON object on stdout:
  - `{"answer": {…}}` and exit 0 (the `GeneratedContent` JSON).
  - `{"error": "<code>", …}` and exit 1 for a known failure. The codes are in the error table below.
  - Any other exit is a crash. `stderrTail` holds the last 2 KB of stderr.
- **Window test:** before it generates, the helper counts guide, schema and input with `tokenCount(for:)` and reads `contextSize` from the model at run time. When count + 600 is more than `contextSize`, it stops at once with `{"error":"overflow","tokens":<count>,"limit":<contextSize - 600>}`. The 600-token output reserve is a constant in the helper.
- **No output limit:** the helper sets no `maximumResponseTokens`. A low limit cuts the JSON and gives `decodingFailure`.
- **Schema transform:** `appleSchema(schema)` in `model.ts` is generic over the feature's JSON schema. It adds `title` (the property name, or `Answer` at the root) and `x-order` (the property keys in order) to each object. It changes each type array such as `["string","null"]` to the non-null type, and removes that key from `required`. The `apple` run sets each such key that the answer leaves out to `null`, so the feature gets the shape of its own schema. The helper has no schema logic. A unit test covers the transform with the Catch-up `SCHEMA`.
- **Timeout:** 60 s, then SIGTERM. **Cancel:** SIGTERM to the process.
- **Two runs at the same time:** macOS runs one generation at a time and holds the second call until the first ends. It does not refuse it. `tokenCount` also waits behind a running generation. The Catch-up queue keeps its cap of 2 and no retry for `apple`: a held call ends far inside the 60 s timeout (2 s median).
- **Build:** `bun run build:apple-helper` runs `swiftc -O -target arm64-apple-macos26.4 src/apple-model/main.swift -o dist/sidecar/apple-model`. It needs Command Line Tools with the macOS 26.4+ SDK. When the SDK is missing, the script fails and so does the build: a release always ships the helper. Users build nothing.

Error texts (the run error, which the server logs; the Catch-up line shows "Catch-up failed"):

| Failure                                                       | Text                                                                                             |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `overflow`                                                    | "The thread is too long for the Apple model: <tokens> of <limit> tokens." (thousands separators) |
| `contextWindow` (`exceededContextWindowSize` in generation)   | "The thread did not fit in the Apple model's window."                                            |
| `unavailable`, reason `deviceNotEligible`                     | "This Mac cannot run the Apple model."                                                           |
| `unavailable`, reason `appleIntelligenceNotEnabled`           | "Turn on Apple Intelligence in System Settings to use the Apple model."                          |
| `unavailable`, reason `modelNotReady`, or `assetsUnavailable` | "The Apple model is not ready yet. Try again later."                                             |
| `refusal`, `guardrail`                                        | "The Apple model refused the input."                                                             |
| `decoding` (`decodingFailure`, `unsupportedGuide`)            | "The Apple model gave no valid answer."                                                          |
| `busy` (`rateLimited`, `concurrentRequests`)                  | "The Apple model is busy. Try again."                                                            |
| `locale` (`unsupportedLanguageOrLocale`)                      | "The Apple model does not support this language."                                                |
| spawn fails                                                   | "Cannot start the Apple model helper."                                                           |
| other exit                                                    | "The Apple model helper exited with code <N>."                                                   |
| timeout                                                       | "timed out"                                                                                      |

## Catch-up

A **Catch-up** is one line from the Model pick about a waiting thread: what the thread did, and what it asks of the user. The server makes and caches it. The server makes `catchUp` on each thread node. The notification, the Up next window and the menu-bar entry show it (see "Desktop app").

### Pick file

- **File:** `{ pick, catchUp }` as JSON in `~/.config/t3-thread-tree/model-pick`, beside the Local model config (`MODEL_PICK_FILE` sets another path). The server reads it on each call. A missing or invalid file means no pick.
- **Switch default:** when the file holds no `catchUp`, the switch is on for `claude` and `codex`, and off for `local` and `apple`. A saved `catchUp` applies to every pick. With no pick the switch is off. A `PUT` of `pick: "local"` or `pick: "apple"` with no saved `catchUp` therefore turns the switch off and clears the cache.
- **`GET /model-pick`:** answers `{ pick, catchUp }` with the switch resolved.
- **`PUT /model-pick`:** takes JSON `{ pick?, catchUp? }` (415 for other content, 400 for a bad body). It merges the fields into the saved file, writes it (mode `0600` on macOS), and answers like `GET`. A resolved switch that is off cancels the running calls and clears the cache.
- **No saved pick:** no Catch-up runs. The page saves the pick when the user picks a model in the Catch-up fold, or turns the switch on (see "Catch-up fold").

### Trigger

The server runs the check in the coalesced tree push, so the 30 s tick also drives it. A thread waits when its status is needs input, plan ready, your turn or failed, and it is not snoozed and not settled.

- **Key:** thread id, the id of the newest complete assistant message, and for a needs-input thread its `since`, which is the request id.
- **Debounce:** a key with no cache entry and no timer gets a timer of 5 s. When the timer ends, the call starts only if the thread still has this key and the switch is on.
- **Stop:** a thread that stops waiting, or gets a new key, loses its entry. The server cancels its run, removes it from the queue and the cache, and clears its timer.

### Queue and call

- **Queue:** at most 2 calls run at the same time. The other entries are `queued`, and the one with the oldest **Wait** starts first. A thread with no Wait, such as a failed or guest-message thread, counts from its `updatedAt`. The timers start in the same order.
- **Input:** the `digestOf` text of the thread, with a 4000-character tail of the last message. The guide is `src/server/catch-up-prompt.md`.
- **Call:** `run(pick, { guide, input, schema })` with the pick that was set when the entry was queued. The schema is `{ did: string, ask: string | null, options: string[], doneLike: boolean }`, all required, no extra properties.
- **Answer:** `parseAnswer` reads an `ask` that is `""` or `"null"` (any case, after trim) as `null`, and drops such entries from `options`. This holds for every pick. Then the server validates the answer. It cuts `did` at 140 and `ask` at 120 characters with "…", keeps at most 4 options, and cuts each at 60 characters. An invalid answer is a failure.

### Cache and delivery

- **Cache:** a `Map` in memory by key. Each key gets one try and no retry: a model error, a timeout or an invalid answer stays `failed` until the key changes. A server restart runs the calls again. A new pick does not change the cached entries.
- **Delivery:** each thread node holds `catchUp?: { state: "queued" | "running" | "done" | "failed", did?, ask?, options?, doneLike?, question?, pick }` while an entry of its current key exists. `did`, `ask`, `options` and `doneLike` are set in `done`. `question` is set in `done` and `failed`: it is the last question of the last message (the last sentence or line that ends in `?`, else the last sentence or line), cut at 140 characters with `…` (`questionOf` of its 4000-character tail), or `null` when the thread has no message. Each state change sends the tree again.

### Catch-up fold

Settings › Setup, after "Linear links" and before "Local model". It holds the Catch-up switch and the Model pick. It is closed at first.

- **Value:** at the right of the fold: "No model" in yellow with a warning sign when `GET /models` gives no pick, else nothing while the switch is off, else "Off" in neutral text when no pick is set, else the label of the pick in green. "Checking…" in neutral text shows until the first `GET /models` answers.
- **Body:** a radio group "Model" with each offered pick in the order of `GET /models` (`claude`, `codex`, `apple`, `local`), each with its provider icon and label. The radios are disabled while the switch is off. The switch "Catch-up" sits on the fold row, between the value and the chevron, and shows only when a pick is offered. A click on it does not open or close the fold.
- **Effective pick:** the saved pick when it is offered, else the first offered pick that is not `local` or `apple`.
- **Pick:** a click on a radio sends `PUT /model-pick` with `{ pick }`. The answer sets the switch.
- **Switch:** a click sends `PUT /model-pick` with `{ catchUp }`. When no pick is saved, turning the switch on also sends the effective pick, else the first offered pick, so a setup with only a Local model or the Apple model can turn on.
- **No model:** the body shows a hint and a link button "Set up a Local model" that opens the "Local model" fold.
- The page moves a pick that an older page saved in `localStorage` to the file one time, and then reads the pick from the server. The page removes the old `localStorage` value only after the server holds the pick.

### Row line

A thread row in the tree and the flat list shows a **Catch-up line** under the title when the thread has a `catchUp` and its status is needs input, plan ready, your turn or failed. Other rows do not change. The status text switch does not hide the line.

- **Done with an ask:** what the thread did, then "Asks:" in the status color, then the ask, then each option as a small chip.
- **Queued or running:** a skeleton bar.
- **No clear ask or failed call:** a dashed tag, "No clear ask" or "Catch-up failed", then the first line of the raw question in italic and quotes. With no raw question, what the thread did, else the tag alone.
- **Trust:** a tooltip on the line shows the end of the last message as GitHub Flavored Markdown. The page loads it when the tooltip opens. It skips raw HTML and shows link labels and image descriptions as text.

## Send message

Source: map [send-message](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/send-message/map.md), decisions at charting and grilling.

The user can send a message to one thread from the page. The send opens a dialog, and nothing goes to T3 until the user confirms. The server also has a route that starts a thread in a project. The Local model setup dialog and the crash screen call it.

### Transport

The server runs the T3 CLI as a child process (`Bun.spawn`), like the model runner. It uses T3's own login. The token needs the `orchestration:operate` scope for settle. The database stays read-only.

- **Send:** `<bin> thread send --json <threadId> -`.
- **Start:** `<bin> thread start --json --title=<title> <projectId> -`.
- **Message:** it goes on stdin only, never in argv. The title goes in argv as one `--title=<title>` item, so a title that starts with `-` is not read as a flag.
- **Output:** each command prints one JSON value on stdout. The server parses all of stdout as one JSON value. From `send`, it reads `delivery`; from `start`, it reads `threadId`. It ignores the other fields. A thread that waits on a question takes the message as the answer, and `delivery` is `answered`.
- **Flags:** no `--wait`, no `--worktree`, no `--provider` and no `--model`. The project defaults apply.
- **Find the CLI:** `T3_BIN` from `.env`, else `~/.t3/bin/t3` (`os.homedir()`). At server start, the server checks that the file exists and is executable (`fs.access` with `X_OK`). The result holds until a restart. Windows has its own rule (see "CLIs on Windows").
- **Timeout:** 30 s, then SIGTERM. The request fails with "timed out".
- **No lock:** sends and starts can run at the same time.
- **Started thread placement:** the CLI starts the thread with `t3_thread_launch`, so it is a **Launched thread**. Its first message has no `senderThreadId`, and no launch tool call names it, so it has no spawner. The Linear layout places it by the issue key in its title. The title default carries the key for that reason.

### CLIs on Windows

Source: wayfinder map `windows` in the wiki (`t3-thread-tree/issues/windows/`), tickets 002, 004 and 007.

On Windows, T3 Code and npm install their CLIs as `.cmd` files. Windows runs a `.cmd` through cmd.exe, which parses the arguments again. Free text in an argument could then run a command. So the server **never spawns a `.cmd`, `.bat` or `.ps1` file, and never uses a shell**. Each CLI resolves to a real `.exe`, else it is not available. The rule holds for the Desktop app and the Browser version. macOS does not change.

| CLI      | Command                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `t3`     | `<exe> <entry> …args`. Both paths come from `~/.t3/bin/t3.cmd`.                                                                                  |
| `claude` | `claude.exe` from `PATH`. When `PATH` gives `claude.cmd`, `node_modules\@anthropic-ai\claude-code\bin\claude.exe` beside it.                     |
| `codex`  | `codex.exe` from `PATH`. When `PATH` gives `codex.cmd`, `node.exe` from `PATH` with `node_modules\@openai\codex\bin\codex.js` beside the `.cmd`. |

- **Read `t3.cmd`.** Take the line after `:run`. It has the form `"<exe>" "<entry>" %*`. Change each `%%` to `%` in both paths. When the file is missing, the line has another form, or the exe does not exist, the CLI is not available. T3 Code does not document this format, so the read must fail closed.
- **Env of `t3`.** The same as `t3.cmd` sets: `ELECTRON_RUN_AS_NODE=1`, `T3CODE_CLI_PATH` (the path of `t3.cmd`), `T3CODE_HOME` (only when the env has none) and `T3CODE_DESKTOP_CLI_LAUNCHER=1`. Without `ELECTRON_RUN_AS_NODE`, the exe opens the T3 Code window.
- **`T3_BIN`.** It must name an `.exe`. The server runs it with the arguments only: no entry and no added env. Any other file type is not available.
- **Status path.** `path` in `GET /t3/cli` and in the `503` text is `T3_BIN`, else the path of `t3.cmd`.
- **Other layouts.** A `claude` or `codex` in another layout is not detected. The server does not search the WinGet folders.
- **When.** The server resolves `t3` at each `GET /t3/cli` and each call. It resolves `claude` and `codex` at the detection at start, as on macOS, and at each run. It keeps no resolved path.
- **`PATH`.** The server uses the `PATH` that it got at launch. It does not read the registry. A CLI that adds a new `PATH` folder needs an app restart.
- **Stop.** SIGTERM ends the process at once on Windows. It reaches the CLI because no cmd.exe is in between.
- **No new UI.** A failed resolve shows as a missing CLI does today.

Three tests prove that no text reaches cmd.exe:

1. Resolver unit tests, on every OS: the `t3.cmd` read, the refusal of `.cmd`, `.bat` and `.ps1`, and the files beside an npm `.cmd`.
2. A test on every OS that no command from the resolver starts with a `.cmd` or `.bat` file.
3. A test on Windows only: the server's spawn code runs a real `.exe` with arguments that hold `" % & | < > ^` and a line break. The child must get them byte for byte.

### HTTP contract

Ids go in the JSON body, not in the path, because ids hold `:` and `%`. The read-only `GET /t3/last-message` takes the id as a query value. The module `src/server/send.ts` exports a service with `routes`. The response types live in `src/shared/send.ts`.

| Route                      | Body                                                    | Success                                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /t3/cli`              | none                                                    | `200 { available: boolean, path: string }`                                                                                                                                            |
| `POST /t3/send`            | `{ threadId: string, message: string }`                 | `200 { delivery: "started" \| "queued" \| "steered" \| "restarted" \| "answered" }`                                                                                                   |
| `GET /t3/last-message?id=` | none                                                    | `200 { text: string \| null }`. `400` without `id`. `404` for an unknown thread.                                                                                                      |
| `POST /t3/snooze`          | `{ threadId: string, snoozedUntil: string }`            | `204`. The server sends `thread.snooze` to T3, like settle.                                                                                                                           |
| `GET /t3/projects`         | none                                                    | `200 { id: string, label: string, own: boolean }[]`: the T3 projects by label, the projects of this app first. `own` marks them: the folder or the GitHub repo is the one of this app |
| `POST /t3/start`           | `{ projectId: string, title: string, message: string }` | `200 { threadId: string, href: string }`. `href` is the `t3code://` link.                                                                                                             |

`delivery` comes from the `send --json` output. `threadId` comes from the `start --json` output.

Every failure has the body `{ error: string, exitCode: number | null, stderrTail: string }`:

- `400`: the body is not JSON, a field is missing, or `message` or `title` is empty after trim. `error` names the field.
- `404`: `threadId` is not in the live thread map, or `projectId` is not in the project map. Archived threads are not in the thread map. The CLI does not run. `error` is "Unknown thread" or "Unknown project".
- `503`: the CLI is missing. `available` was false at start (on Windows, the CLI does not resolve at the call), or spawn gives `ENOENT` or `EACCES`. `error` is "No t3 CLI at <path>. Set T3_BIN in .env."
- `502`: the CLI ran and failed. This covers a non-zero exit, a timeout, and stdout that is not the expected JSON.
  - `exitCode`: the exit code, or `null` on a timeout or a parse error.
  - `error`: the last non-empty stderr line, "timed out", or the parse error.
  - `stderrTail`: the last 2 KB of stderr.

The wrapper exit code 127 ("T3 Code has moved…") is a `502`, so the user sees its text. When T3 is not running, the CLI is still there. `available` stays true, and a send fails as a `502` with the CLI stderr.

### CLI-available flag

The page reads `GET /t3/cli` once at load. When `available` is false, every send control shows disabled, with the tooltip "No t3 CLI at <path>. Set T3_BIN in .env."

### Row menu

Send message, Settle and Start workflow are items of the thread row's Row menu (`⋯`). See "Row actions". All row buttons and menu items show a pointer cursor; a disabled one keeps the default cursor.

### Settle icon

A thread row, top-level or subthread, in the tree and in the flat list, has a Settle item in its Row menu, before Send message. It does not depend on the `t3` CLI.

- **Item:** `CircleCheckBig` with the label "Settle". On a settled row (in the Settled list): `Undo2` with the label "Unsettle".
- **Pick:** one pick, with no dialog. It does not open the thread and does not start a drag. It is disabled while the request runs.
- **Request:** `POST /t3/settle` with `{ threadId, settled }` and a JSON content type. The server sends `thread.settle` or `thread.unsettle` to T3 over the stream socket. This needs the `orchestration:operate` scope.
- **Result:** the row changes through the stream: it leaves the live list. With "Show settled threads" on, it shows in the Settled list with the "Settled" chip after the next fetch.
- **Failure:** the item turns red. The menu stays open while a request runs and after a failure, until a click outside or Escape. The error shows under the item label (see "Row actions" › Items). A token without the `orchestration:operate` scope gives the error "The T3 token cannot settle. Issue a new token with the command in Settings."

### Send dialog

One reusable component on the shadcn Dialog (Radix).

- **Opens from:** a thread row, top-level or subthread: the "Send message" item in the Row menu (see "Row actions"), after Settle, or the key `s` on the row's stop. A pick does not open the thread and does not start a drag.
- **Target:** fixed. The dialog shows the icon and title of the row, with no picker.
- **Message:** a textarea, editable. It starts empty. Confirm send is disabled while the message is empty after trim.
- **Busy note:** when the target status is `working`, `starting` or `blocked`, and the phrase is not "Background work", a muted line under the target says "This thread is working. The message waits for its next turn." Other threads show no note. T3 starts a message at once on a thread that waits on its background work.
- **Last message:** a muted box above the textarea, with the label "Last message". It shows the end of the last message of the target thread, in a box of at most 10 rem with scroll. It loads when the dialog opens and again when the target changes. It shows nothing while it loads or when the thread has no message.
- **Approval note:** when the target status is `needs-input` and its phrase is "Approval", a muted line says "This thread waits for an approval. A message does not approve the request. Approve it in T3."
- **Suggested replies:** a chip row between "Last message" and the textarea (see "Suggested replies").
- **Buttons:** Cancel and Confirm send.
- **Keys:** Cmd/Ctrl+Enter sends, Escape cancels, and Enter makes a new line.
- **In flight:** Confirm send shows a spinner. Until the request ends, the fields, Cancel, Escape and the outside click do nothing. Thus a cancel never hides a message that was sent.
- **Success:** the dialog closes. When the message answered a question, a toast reads "Your message answered the question." There is no other mark: the row status changes through the stream.
- **Failure:** the dialog stays open, with the draft and the target. An inline alert above the buttons shows:
  - `error`;
  - "exit <code>", when `exitCode` is set;
  - `stderrTail` in mono, when it is not empty.

  Confirm send tries again. A network error shows "The server did not answer."

### Demo stub

`scripts/demo.ts` passes a stub runner to the send service. It never runs the real `t3`.

- The stub answers after 1 s. A send returns `{ delivery: "queued" }`. A start returns `{ threadId: "demo-started" }`. The demo tree does not change.
- `SEND=answered`: a send answers `delivery: "answered"`.
- `SEND=failed`: both routes return `502` with `exitCode: 1`, `error: "Thread demo-1 is not reachable."` and a stderr tail of two sample lines.
- `SETTLE=failed`: a settle or an unsettle fails with `Thread is not reachable.`. A snooze still works.
- `T3CLI=0`: `GET /t3/cli` returns `available: false`, so the controls show disabled.
- The `400` and `404` checks run in the demo too, against the demo threads and projects.

### Smoke run

Tickets 02 and 05 each run one smoke test against the real T3, with `bun start`:

1. Start: `POST /t3/start` in the project of this repo, with a title that starts with `Smoke test` and a short message such as "Reply with OK.". Expect `200` with a `threadId`, and the new thread shows in the tree.
2. Send: `POST /t3/send` to that new thread. Expect `200`, and the message shows in the thread in T3 Code.
3. Clean up: archive the smoke thread in T3 Code.

## Suggested replies

Source: wayfinder map `suggested-replies` in the wiki (`t3-thread-tree/issues/suggested-replies/`). Ticket 01 mines the replies, ticket 02 fixes the pool, ticket 04 fixes the place and the click, and ticket 06 picks cue rules over the Local model.

When a thread waits for the user, the send dialog offers **Suggested replies**: chips with fixed text from a pool. Cue rules on the last agent message pick them. When no cue matches, the dialog offers a fixed fallback row. No model runs, and the page never sends a chip by itself.

### Pool

Each **Reply intent** has an id, one or two chip texts and a cue. The chip label and the sent text are the same string. The table order is the pool order.

| Intent id    | Chip text                              | Cue on the last agent message                                                                                |
| ------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `run-app`    | `run the app and tell me what to test` | The `ship` cue, and a UI sign: it names a `.tsx`, `.css` or `.html` file, or says "UI", "page" or "browser". |
| `ship`       | `commit push`, then `commit push pr`   | The work is not committed. The message has no `fail`, `error` or "not tested".                               |
| `push`       | `push`                                 | The commit is local or not pushed.                                                                           |
| `handoff`    | `$t3-handoff`                          | It names a next ticket, or writes `/t3-handoff`.                                                             |
| `retry`      | `retry`                                | An API or network error, not a usage limit.                                                                  |
| `agree-all`  | `agreed to all`                        | A grill round with `❓ Q<N>` and `➡️` lines.                                                                 |
| `merged`     | `merged`                               | It asks the user to say when the PR is merged.                                                               |
| `refresh-pr` | `$refresh-pr`                          | It says the PR body is stale.                                                                                |

`ship` is one intent with two chips, because the text cannot tell `commit push` from `commit push pr`.

### Cue rules

- **Input:** the text of the newest complete assistant message of the thread. Row signals (PR state, `lastError`) do not gate any intent.
- **Match:** a case-insensitive regex for each cue. The build writes the regexes from the cue column. A unit test holds real message samples for each intent, with a match and a miss.
- **Cue chips:** when 1 or more cues match, the matched intents give the chips, in pool order. The fallback row does not show.
- **Fallback row:** when no cue matches, the intents are `ship` and `handoff`: `commit push`, `commit push pr`, `$t3-handoff`. `merged` shows only from its cue.
- **Cap:** at most 4 chips. The server walks the matched intents in pool order and adds an intent only when all its chips fit in the cap. So `ship` never shows only one of its two chips.

### Field

The server sets `suggestedReplies?: string[]` on each thread node, next to `catchUp`: the intent ids, in pool order, after the cap. A pure function of the message text makes it in the coalesced tree push, at most 1 s after a change. It has no queue, no cache, no debounce timer and no failure state, and it does not depend on the Catch-up switch or the Model pick.

The server sets the field only when all of these are true. Else the field is absent.

- The thread is top-level. Subthreads get no chips.
- The thread waits: its status is needs input, plan ready, your turn or failed, and it is not snoozed and not settled.
- A needs-input thread does not have the phrase "Approval".
- The thread has a complete assistant message.

### Chips

- **Place:** only in the send dialog, in one row between "Last message" and the textarea. The thread row, the Up next window and the notifications show no chips.
- **Look:** small outline chips with the chip text, in the order of `suggestedReplies`. The page maps each id to its chip texts. An unknown id gives no chip. With no field, the row does not show.
- **Click:** the chip text replaces the textarea text, and the textarea gets focus. Nothing is sent. The user can edit the text, then presses Confirm send.
- **In flight:** the chips are disabled with the other fields.
- **Live:** the row follows the field on the target node, so a new agent message changes the chips while the dialog is open. The draft does not change.
- **Not Catch-up:** the Catch-up `options` answer the thread's own question. They stay a separate set, and they stay non-interactive.

## Desktop app

Source: map [desktop](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/desktop/map.md), tickets [What does the Bun app use, and how does T3 Code ship its desktop app?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/desktop/tickets/01-port-inventory.md) (research in [01-port-inventory.md](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/desktop/research/01-port-inventory.md)), [Which shell and runtime?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/desktop/tickets/02-shell-and-runtime.md), [What do the badge, the notifications and the menu-bar entry do?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/desktop/tickets/03-desktop-features.md), [How is the app built, run in dev and installed?](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/desktop/tickets/04-build-and-install.md).

The **Desktop app** runs the tree in its own window, on macOS or Windows. On macOS it has a Dock icon, a Dock badge, notifications and a menu-bar entry. On Windows it has a taskbar badge, notifications and a tray icon. It changes where the app runs, not what it does to T3. The browser version (`bun start`) stays as it is.

### Shape

- **Shell:** Electron, a dev dependency. macOS on Apple Silicon (arm64) and Windows x64.
- **Main process:** `src/desktop/main.ts`, plain Electron, no Effect. **Preload:** `src/desktop/preload.ts`. Pure logic (port choice, PATH parsing, restart backoff, notification rules, the menu list) lives in modules with no Electron import, so `bun test` covers it.
- **Server:** the current Bun server, unchanged in role, runs as a child process of main. It is not ported to Node.
  - Packaged: the compiled sidecar at `process.resourcesPath/server`, or `server.exe` on Windows.
  - Dev: `bun src/server.ts`, so Bun's HMR stays. With `DESKTOP_DEMO=1`, `bun scripts/demo.ts`.
  - `app.isPackaged` selects the packaged or the dev command.
- **Port:** main tries `127.0.0.1:4773`, then each next port, and takes the first one it can listen on. It passes the port to the child as `PORT`. The demo uses the same choice.
- **Ready:** main polls `GET http://127.0.0.1:<port>/t3/cli` every 100 ms until it answers, for up to 30 s. Then it loads the window.
- **Restart:** when the child exits and the app is not quitting, main starts it again after `500 ms × 2^attempt`, capped at 10 s. A child that ran for 60 s resets the attempt count. Main stops the child (SIGTERM, then SIGKILL after 5 s) when the app quits.
- **Working folder:** the child runs in the app data folder, `~/Library/Application Support/T3 Thread Tree/`, or `%APPDATA%\T3 Thread Tree\` on Windows (Electron `userData`). Bun loads a `.env` from there, so `LINEAR_WORKSPACE`, `LINEAR_TEAMS` and `T3_BIN` work in the packaged app. In dev, the child runs in the repo and reads the repo `.env`.
- **Single instance:** `app.requestSingleInstanceLock()`. A second start shows the first window and quits.

### Crash log

`crash.log` in the app data folder holds each crash, with its time and the app version. Above 1 MB, it moves to `crash.log.old`, so two files at most stay.

- **Page:** a React error (with its component stack), an uncaught error and an unhandled promise rejection, from the main window and the Up next window. Each page sends at most 20 reports per load. The build keeps the function names, so the stacks name the components.
- **Main:** its own uncaught exceptions and unhandled rejections. Electron still shows its error dialog.
- **Processes:** the end of the page process, of a GPU or utility process, and of the server with the last 8000 characters of its error output. Main reloads a page whose process ended, but not again within a minute.
- **Crash screen** (`CrashBoundary` in `src/page/crash.tsx`): when a render fails, the window shows "The page crashed", the error with its stacks, **Reload**, and **Show crash log**, which selects the file in Finder or Explorer. The browser version shows the same screen with no log and no **Show crash log**.
- **Fix in a T3 thread:** the crash screen has this button when `GET /t3/projects` has an `own` project. A click starts a thread in that project (`POST /t3/start`) with the error, its stacks and the place of the crash log. The button then becomes **Open the thread**. The app never starts a thread without a click.

### Windows differences

Source: wayfinder map `windows` in the wiki (`t3-thread-tree/issues/windows/`). The Windows app has the features of the macOS app. These differences stay:

| Difference                                                                               | Reason                                                                                         |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| The Apple model is absent.                                                               | It runs only on macOS.                                                                         |
| The Needs-you count is a Taskbar badge and a dot on the tray icon (see "Taskbar badge"). | Windows has no Dock badge. A hidden window has no taskbar button.                              |
| The window has no menu bar. The tray menu holds the items (see "Window" › App menu).     | On Windows, the app menu is a bar inside the window.                                           |
| The hold key of the key hints is Ctrl, and the Up next shortcut is Win+Alt+U.            | Alt moves focus to a menu. Ctrl+Alt is AltGr, so Ctrl+Alt+U takes a character on some layouts. |
| The app runs the `.exe` behind each CLI (see "CLIs on Windows").                         | cmd.exe parses the arguments of a `.cmd` again.                                                |
| The app reads no shell `PATH` (see "Shell PATH").                                        | An app started from the Start menu gets the user `PATH`.                                       |
| The workflows link is a directory junction (see "Repo workflows install").               | A symlink needs admin rights or Developer Mode.                                                |
| Wrap-up deletes the links in the ignored folders before `git worktree remove`.           | Git for Windows before 2.54 deletes the files behind a junction.                               |
| An update runs the installer, with no `unpacking` stage (see "Release and updates").     | The release file is an installer, not a zip.                                                   |
| The installer is not signed, so SmartScreen warns at the first install.                  | Code signing is out of scope.                                                                  |

### Shell PATH

An app started from the Dock or Spotlight does not get the shell PATH, so the Catch-up would not find `claude` or `codex`.

- At start on macOS, main runs `$SHELL -l -c env` once, with a 5 s timeout. It takes the `PATH=` line and passes it to the child env.
- On failure (timeout, non-zero exit, no `PATH=` line), main keeps its own PATH and appends `/opt/homebrew/bin`, `~/.local/bin` and `~/.bun/bin`.
- On Windows, main runs no shell and passes its own PATH (see "CLIs on Windows").

### Window

- One main window, and the Up next window (see "Up next window"). The main window loads `http://127.0.0.1:<port>`. No custom scheme. When the port is not 4773, that run has its own `localStorage`, so the theme and fold state are the defaults. This is a known cost.
- `show: false`, then show on `ready-to-show`. `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `backgroundThrottling: false`. The standard title bar of the OS.
- The app saves the window size and place in `window.json` in the app data folder, and restores them at start. A saved place that is off all screens is dropped.
- **Minimum width:** 480 px (`minWidth`). The user cannot drag the window narrower. A saved width below 480 px opens at 480 px.
- **Close:** the close button hides the window. The page keeps running and drives the badge, the menu-bar entry and the notifications. A Dock click or "Open tree" shows the window again. On Windows, the close button and Alt+F4 hide the window to the tray, and no message says that the app still runs.
- **Quit:** Cmd-Q, or "Quit" in the menu-bar menu. On Windows, only "Quit" in the tray menu. When the Windows session ends, main marks the app as quitting, so a hidden window does not block the logoff. Launch at login is not offered.
- **App menu:** the role menus (app, edit, view, window). The Window menu keeps Minimize, Zoom and Bring All to Front, and adds Close Window (⌘W, it hides the main window) and the "Up next" check item. The app menu also holds "Settings…" (⌘,), "Mute Notifications" and, when one exists, "Update available: vX.Y.Z…". "Settings…" shows the main window and sends `openSettings` to the page, which opens the Settings panel.
- **App menu on Windows:** the window never shows the menu bar, and Alt does not show it. The menu still exists, so its keys work (Ctrl+W, Ctrl+,). A menu that main builds again must stay hidden. The tray menu holds Settings, Mute, the update item, Up next and Quit. There is no About item.
- External links (`t3code://`, PRs, Linear) open with `shell.openExternal`, not in the app window.

### Preload bridge

The preload exposes `window.desktopBridge`. The page checks for it. In a browser it is absent, and the page works as today.

```ts
type NeedsYouStatus = "needs-input" | "plan-ready";
type NeedsYouThread = {
  id: string;
  title: string;
  environmentId: string;
  since: string | null;
  status: NeedsYouStatus;
};
type NotifyEvent =
  | {
      kind: "thread";
      threadId: string;
      environmentId: string;
      title: string;
      status: "needs-input" | "plan-ready" | "failed";
    }
  | { kind: "summary"; count: number };
type DesktopBridge = {
  setNeedsYou(threads: NeedsYouThread[]): void /** badge and menu-bar entry */;
  notify(events: NotifyEvent[]): void;
  setOpenNext(title: string | null): void /** menu-bar "Open next" item */;
  onOpenNext(cb: () => void): () => void /** a click on that item */;
  openExternal(url: string): void;
  setUpNext(list: UpNext): void /** the Up next window */;
  onOpenThread(cb: (id: string) => void): () => void /** a row click in the Up next window */;
  onOpenSettings(cb: () => void): () => void /** the "Settings…" menu item */;
  setBadgeImage(dataUrl: string | null): void /** the Taskbar badge on Windows */;
  logCrash(crash: { kind: "react" | "error" | "rejection"; error: string; componentStack: string }): void;
  showCrashLog(): void /** also on the Up next bridge, as `logCrash` */;
};
```

Main checks each payload by hand (types, sizes, a `t3code:`, `https:` or `http:` URL, a `data:image/png;base64,` URL of at most 16 KiB for the badge image) before it acts. It accepts IPC only from the main window, except the calls of the Up next window (see "Up next window").

### Needs you

The **Needs you** set is the visible top-level threads with status `needs-input`, `plan-ready` or `your-turn`, and the **Run questions** and **Paused runs** (see "Run questions"). Settled threads do not count. A run item has `url` (its run page) in place of an environment id, and a `status` of `run-question` or `paused-run`. Its title is the run title, and its Catch-up line is the question title or the first line of the failure. The page computes it from each tree it gets (the same count as the Needs-you badge in the header) and calls `setNeedsYou`. `since` is the start of the wait, for the menu order: the request time for `needs-input`, `latestRunCompletedAt` for `plan-ready` and `your-turn`, `askedAt` for a question, and `updatedAt` for a paused run.

### Up next window

The **Up next window** is a small always-on-top window with the **Open next queue**: one row for each thread, Run question and Paused run, with its Wait, and an "Open next" button. Its title, its top bar and both menu items say "Up next".

- **Page:** `/up-next` on the same server, with its own preload (`up-next-preload.ts`, `window.upNextBridge`). It has no SSE stream, no tree logic and no skip memory.
- **Data path:** the main page owns the queue, the target and the skip memory. It sends them to main with `setUpNext({ rows, targetId })`. A row holds the id, title, status, phrase, raw status, `since`, project label, issue key, Linear URL and, when the thread has one, its Catch-up (`state`, `did`, `ask`, `options`, `question`). Main checks the payload by hand, stores the last one and sends it to the Up next window. When the window loads, it asks main for the stored list, so it never opens empty while threads wait.
- **IPC:** main takes `setUpNext` from the main window only. It takes `upNext`, `upNextOpenNext`, `upNextOpenThread`, `upNextOpenLinear` and `upNextHide` from the Up next window only. Main sends `upNextFocus` to the Up next window when ⌥⌘U gives it focus. The preload keeps a `upNextFocus` that comes before the page listens, and gives it to the first listener.
- **Open next:** the button sends `openNext` to the main page, as the menu-bar item does.
- **Row click:** main sends `openThread(id)` to the main page. The page adds the thread to the skip memory and opens it, so Open next then goes to the next row. The main window does not come forward. Tree rows and menu-bar rows do not change.
- **Key click:** a linked issue key opens Linear with `shell.openExternal`, only for an `https://linear.app/` URL. It does not touch the skip memory.
- **Toggle:** the check item "Up next" in the Window menu and after "Open tree" in the menu-bar menu shows the window without focus, or hides it.
- **⌥⌘U:** a `globalShortcut`, so it works in any app. On Windows it is Win+Alt+U (`Super+Alt+U`), and each ⌥⌘U in this section means that key. It cycles (`upNextCycle`): a hidden window shows and takes focus, a shown window without focus takes focus, a window with focus hides. When it cannot register, main logs it and the menu items still work. The window is created at its first show, hidden at start and not restored at restart.
- **Keys** (while the window has focus, `upNextKey` in `src/page/up-next-keys.ts`): `j`/`↓` and `k`/`↑` move focus to the next or previous row, with no wrap. Enter and Space open the row in focus, as a click. `n` does Open next, and nothing with no target. Esc hides the window. Keys with Cmd, Ctrl or Alt held do nothing. In the issue key link, only Enter acts, and it opens Linear.
- **Focus row:** when ⌥⌘U gives the window focus, the target row takes focus, else the first row, else the Open next button. When a new list drops the row in focus, the row now at the same index takes focus, else the last row, else Open next. A row that stays keeps focus.
- **On top:** `type: "panel"`, the floating level, on all Spaces and over full-screen apps. It has no Dock or Cmd-Tab entry. On Windows, the panel type and Spaces do not exist: it is a plain always-on-top window. It takes focus only from ⌥⌘U.
- **Size and place:** 360×480 at first, resizable, at least 280×160. Main saves them in `up-next.json` and restores them with the same off-screen check as `window.json`. With no saved place, the window sits at the top right of the work area of the screen that holds the cursor.
- **Close:** the close button, Esc and ⌥⌘U hide the window and clear the check in both menus. Cmd-Q quits the app on macOS.
- **Look:** a top bar with "Up next", the count and an "Open next" button (disabled with no target), then one row for each thread: a 28 px top line with the status icon, project icon, issue key, title and Wait. A row with a Catch-up has a second line: "Asks: <ask>", else what the thread did; a skeleton while the call runs; a dashed tag and the raw question when there is no clear ask or the call failed (see DESIGN-SPEC.md › "Up next second line"). A row of a Run question or a Paused run shows a `Workflow` icon (plan color) or a `CirclePause` icon (failed color) in place of the status icon, the workflow name in place of the project icon, the title and the Wait. Its second line is the question title with "Asks: ", or the first line of the failure. A click opens the run page. The target row has an amber left mark and a tint. The row in focus has the 2 px `--ring` outline on `:focus-visible`. With no thread, the list shows "Nothing waits" and "Threads that need you show here." The theme follows the app theme.

### Dock badge

- `app.setBadgeCount(count)` with the Needs-you count. 0 hides the badge.
- It always shows. It does not clear on window focus.

### Taskbar badge

`app.setBadgeCount` does nothing on Windows. Two signals replace the Dock badge. Where this spec says Dock badge, the same count drives them.

- **Taskbar badge.** The page draws the Needs-you count on a 32×32 px canvas and sends it as a PNG data URL with `setBadgeImage`. Above 9 it draws `9+`. At 0 it sends `null`, which clears the badge. Main sets it on the main window with `setOverlayIcon`, with the text "N need you" for screen readers. It stays when the window has focus, as the Dock badge does. Main keeps the last image and sets it again when the window shows.
- **Tray dot.** A hidden window has no taskbar button. So the tray icon changes to a variant with a dot while the count is above 0. The tooltip has the number: "T3 Thread Tree: N need you".

### Notifications

The page owns the rules. Main shows them, so the mute switch stays in main.

- **Trigger:** a Run question opens, or a run becomes a Paused run: its item key (`id` + `since`) is new in the list. Items have their own baseline: the first tree with a workflows snapshot sends nothing. A paused run that pauses again, or a question asked again, has a new key and notifies again. A thread enters `needs-input`, `plan-ready` or `failed`. "Enters" means its status in this tree differs from its status in the last tree. A thread that is new in the tree with one of these statuses also enters. No notification for your turn or for PR checks.
- **Baseline:** the first tree after the page loads sends nothing. A tree with `conn` not `up` sends nothing and does not move the baseline.
- **Grouping:** 1 or 2 threads enter in one tree: one notification per thread. 3 or more: one summary, "N need you". Threads and run items count together.
- **Hold:** when the Catch-up switch is on, the page holds a thread notification until the Catch-up of the thread is `done` or `failed`, for 15 s at most. Then it sends the notification with the Catch-up, or as it is after 15 s. A held notification drops when its thread changes status, settles or leaves the tree. A tree with `conn` not `up` keeps it. A new notification for the same thread replaces the held one. The summary and all notifications with the switch off go out at once. The page reads the switch from `GET /model-pick` and from the answer of `PUT /model-pick`; it holds until the first answer, and a failed read sets the switch off.
- **Text:** with no Catch-up, title "Needs input", "Plan ready" or "Failed"; body the thread title. With a `done` Catch-up that has an ask, title "<status> · <thread title>"; body "Asks: <ask>" (options as "A or B?"), then what the thread did on a second line. With no clear ask or a `failed` call, the body is the raw question, else what the thread did, else the thread title. The body is plain text.
- **Run text:** title "Run question" or "Run paused"; body the question title or the run title. No Catch-up hold. A click opens the run page.
- **Replace:** a new notification for a thread closes the earlier one for that thread. A run item has the same rule by its id.
- **Click:** a thread notification opens `t3code://threads/<environmentId>/<threadId>`. The summary shows and focuses the window. On Windows, a click works while the app runs, also from the tray. It does not start a closed app.
- **Mute:** "Mute Notifications" in the app menu and in the menu-bar menu. Off by default, saved in `settings.json`. It stops notifications only, not the badge or the menu. macOS Focus covers Do Not Disturb.
- **Windows app id:** Windows shows notifications only when the app id of the process is the one of the Start menu shortcut. Both are `com.electron.t3-thread-tree`, the default of electron-builder. Never change it.
- Main uses Electron `Notification`, silent off. No per-status or per-project rules.

### Menu-bar entry

- A `Tray` with a template icon and the Needs-you count as its title. No title when the count is 0.
- A click opens a native menu:
  1. "Open next · <title>" and a separator, only when the page has an Open next target. A click asks the page to open that target, so the item and the key `n` open the same thread. The page sends the title with `setOpenNext`; `null` hides the item.
  2. Up to 10 Needs-you threads, the longest wait first (oldest `since`; `null` last). Each item shows the status ("Run question" or "Run paused" for a run item) and the title, and, for a `done` Catch-up with an ask, " — <ask>" (options as "A or B?"). A click opens the thread in T3 Code, and a run item on its run page.
  3. "+N more… (open tree)" when more than 10, which shows the window.
  4. "Open tree", "Up next" (a check item), "Mute Notifications", "Update available: vX.Y.Z…" when one exists, "Quit".
- Main builds the menu again on each `setNeedsYou` and each `setOpenNext`.
- **Windows tray.** The entry is a tray icon: an `.ico` file with 16, 20, 24 and 32 px, and its dot variant. It has no title. A left click or a double click shows and focuses the window. A right click opens the menu. The menu has the same order, with "Settings…" after "Up next".

### Token

- The packaged app keeps the T3 token in `token` in the app data folder, mode `0600` on macOS. No Keychain: an ad-hoc signature changes with each build, so the Keychain would ask after each update.
- Main passes the file path to the child as `T3_TOKEN_FILE`. The server reads and writes it (see "Token" above), so the desktop app and the browser use the same field. With no file, the child env keeps any `T3_TOKEN` it already has (dev uses `.env`).

### Build and dev

- `bun run desktop`: bundles main and preload with `Bun.build({ target: "node", format: "cjs", external: ["electron"] })` into `dist/desktop/`, then starts Electron. No watch for main: restart after a main change. The page keeps HMR.
- `bun run desktop:demo`: the same, with `DESKTOP_DEMO=1`.
- `bun run build:sidecar`: `scripts/build-sidecar.ts` calls `Bun.build({ compile: { target: "bun-darwin-arm64" } })` on `src/server.ts` with the Tailwind plugin, into `dist/sidecar/server`. With the `windows` argument, the target is `bun-windows-x64` and the output is `dist/sidecar/server.exe`. The CLI is not enough: the Tailwind plugin works only through the JS API.
  - The lineage worker is passed as a string path, so the compiler bundles it as an extra entry point.
  - `catch-up-prompt.md` is imported as text (`with { type: "text" }`), so it is in the binary.
- `bun run build:apple-helper`: compiles `src/apple-model/main.swift` into `dist/sidecar/apple-model` (see "Apple model").
- `dist/` and `release/` go in `.gitignore`.

### Package, sign and install

- **electron-builder** packages the app into `release/`. Product name "T3 Thread Tree".
  - macOS: `arm64`, with the sidecar and the Apple model helper through `mac.extraResources` (`dist/sidecar/server` → `server`, `dist/sidecar/apple-model` → `apple-model`, `workflows` → `workflows` without test files). `desktop:dmg` and `desktop:install` run `build:apple-helper` after `build:sidecar`.
  - Windows: `desktop:win` builds an unsigned x64 NSIS installer. `win.extraResources` holds `dist/sidecar/server.exe` → `server.exe` and `workflows` → `workflows` without test files. The app files hold the two tray `.ico` files. `desktop:win` does not run `build:apple-helper`. Never set `publisherName` while the build is unsigned.
- **Signing:** on macOS, ad-hoc (`codesign -s -`), with `com.apple.security.cs.allow-jit` and `com.apple.security.cs.allow-unsigned-executable-memory` for the sidecar. No Developer ID, no notarization. The Windows installer is not signed, so SmartScreen warns at the first install.
- **Install paths:**
  - `.dmg` from GitHub Releases. The first open needs System Settings › Privacy & Security › "Open Anyway", or `xattr -dr com.apple.quarantine "/Applications/T3 Thread Tree.app"`.
  - Windows: the `.exe` from GitHub Releases. When SmartScreen blocks it, click "More info", then "Run anyway". It installs for the current user and needs no admin rights.
  - From source (macOS): `bun run desktop:install` builds the sidecar, bundles main and preload, runs electron-builder `--dir`, signs ad-hoc and copies the `.app` to `/Applications`.
  - Browser: `bun start`, as today.

### Release and updates

- A push of a `v*` tag runs `.github/workflows/release.yml` on `macos-26`. It builds the ad-hoc signed `.dmg` and attaches it to the GitHub Release of that tag. The `windows` job runs on `windows-latest` after the release exists. It builds the `.exe` and attaches it to the same release. `package.json` holds the version.
- The main process keeps one update state (`UpdateState` in `src/shared/desktop.ts`). The app menu, the menu-bar menu and the Settings panel read it. The page gets it through `updateState` and `onUpdateState` on the bridge, and sends no URL or path.
- The packaged app reads the GitHub latest-release API at start and every 6 h. The panel also checks when it opens. A check never runs during another check or an install, and a check that is not forced is skipped within 60 s of the last good reply. A reply that does not parse counts as a failed check. A failed check keeps a known release.
- When the latest tag is newer than `app.getVersion()`, the menus show "Update available: vX.Y.Z…" and the Settings cog shows a dot. No notification.
- "Update and Restart" (menu) and "Update and restart" (panel) download the release zip to disk, unpack it with `ditto`, start the swap script and quit. The state has the stages `downloading` (with a percent when `content-length` is known), `unpacking` and `restarting`. The menus, the panel, the Settings cog ring and the Dock progress bar (download only) show them. A failed install sets the stage `failed` with the message. A run from source, or on macOS a release with no zip, can only open the release page.
- **Update on Windows.** The app uses the same check, menu text, panel and "Updated to" notice. It does not use electron-updater. The install differs:
  1. Download the `.exe` of the release to a new folder in the temp folder, and save `updated.json`.
  2. Set the stage `restarting` and quit. There is no `unpacking` stage.
  3. After `server.exe` exits, start the installer detached with `/S --updated --force-run`. A `server.exe` that still runs locks its file, and the install fails. The installer opens the app again.
  - The taskbar progress bar and the tray menu item show the download. The tooltip does not.
  - A release with no `.exe` counts as no update: no menu item and no cog dot. The release can exist some minutes before the `windows` job attaches the file. The next check finds it.
  - The app checks no hash and no size. HTTPS protects the download, and the installer checks its own CRC.
  - **Known limit:** when the silent install fails, no error shows and the app does not open again. The user starts it from the Start menu.

### CI

- `bun run check` keeps its name. It also formats, lints, typechecks and tests `src/desktop/`.
- CI also runs `bun run build:sidecar` and `bun run build:sidecar windows` on ubuntu (cross-compile to `bun-darwin-arm64` and `bun-windows-x64`). CI does not package the app.
- **Windows job.** A job on `windows-latest` runs `bun install --frozen-lockfile` and `bun run check` on each pull request. It builds nothing: ubuntu cross-compiles the sidecar, and the tag job packages the app. It becomes a required check when it is green on main.
- **Line endings.** `.gitattributes` sets `* text=auto eol=lf`, and `eol=crlf` for `*.cmd` and `*.bat`. Without it, a Windows checkout has CRLF and `oxfmt --check` fails.
- **Skips on Windows.** Only the Apple model tests (their helper is a `/bin/sh` script) and the tests of the `0600` mode. The path tests do not skip: the code passes them. A test with a POSIX-only fixture gets a Windows twin.
- **Node tests.** The workflows run in the Node of T3 Code. So `test/workflow-t3.test.ts` and the real-repo cases of `test/remove-worktree.test.ts` run under Bun and under `node`. They fail when `node` is missing.
- **Junction test.** A test on Windows installs the workflows, reads the link back as `bundle`, and installs again with no change.

## Workflows

- The repo folder `workflows/` holds general workflows: they need only T3, git and `gh`. Each file has one workflow, as `export default workflow(...)`.
- `bun run workflows:install` installs them in the T3 workflows folder: `T3CODE_WORKFLOWS`, else `~/.t3/workflows/`. It stops when that path is a file.
  - It links `workflows/` as the subfolder `t3-thread-tree` (a junction on Windows). T3 does not load a subfolder by itself. A link to another checkout moves to this one. A real folder with that name stops the command.
  - For each repo file with a name that T3 loads (`/^[A-Za-z0-9_][\w.-]*\.(ts|mts|js|mjs)$/`), it writes a top-level entry file with the same name: one marker comment and `export { default } from "./t3-thread-tree/<name>";`.
  - It writes no entry when a top-level file with that name exists and is not an exact entry file, or when another top-level file imports `./t3-thread-tree/<name>`. The same workflow in two top-level files is a clash that T3 holds back.
  - It removes an entry file whose repo file is gone, and a top-level symlink or junction that points into the repo.
  - A second run changes nothing.
- T3 reloads only top-level files. After an edit to a repo workflow, the user restarts the T3 server. This holds for `workflows/lib/` too.
- T3 registers every `workflow(...)` call made while a file loads, imports included. So a top-level file holds only the `workflow(...)` call. Shared code, options and bodies are in `workflows/lib/`. The install command writes no entry for a folder.

### Morning catch-up

`workflows/morning-catch-up.ts` calls `workflow("morning-catch-up", options, body)` with `options` and `body` from `workflows/lib/morning-catch-up.ts`. Its pure rules are in `workflows/lib/catch-up-rules.ts`.

- **Trigger.** `daily("09:00", { weekdays: [1, 2, 3, 4, 5] })` with the payload `Tick` plus an optional `byHand` Boolean. A manual start must send `scheduledAt`: Find does, and it also sends `byHand: true` (see "Start workflow" › Payload); from the CLI, use `--input '{"scheduledAt":"<ISO time>","byHand":true}'`. A start from T3's own UI or CLI without `byHand` is skipped while the schedule is paused. A user changes the time with a private wrapper (see "Change the time of a workflow" in docs/workflows.md).
- **Project.** The agent steps run in the main checkout of the repo that holds the file, found with `git rev-parse --git-common-dir`. T3 must know that checkout as a project.
- **Groups.** Step `read` is an agent step with the thread title "Morning catch-up". It calls `t3_thread_list` with `allProjects: true, settled: false, snoozed: false`. It drops a thread that has a parent, and a thread titled exactly "Morning catch-up" (the threads of this workflow). Looks done: at least one PR and no open PR (`pullRequestCount` of 1 or more, `openPullRequestCount` 0). Waiting: the other threads with status `waiting`, `completed`, `failed` or `interrupted`, oldest `updatedAt` first. Each row has id, title, project, status, `updatedAt`, link and PRs. A third group holds the runs with the status `paused`, from `runs`.
- **Question.** With all groups empty, the run ends with no question. Else `ask("catch-up")` of kind `catch-up`, with the three groups as `data` and the timeout 9 hours. The choices are: settle the look-done threads and snooze the rest, settle the look-done threads only, snooze all, do nothing. A snooze goes to 09:00 of the next weekday, read once in a step. Paused runs show only.
- **Act.** A timeout, "Do nothing" or two empty id lists give no action. Else the agent step `act` runs in the `read` thread. It reads the reason first, leaves out every thread that the reason names, and calls `t3_thread_organize` with `settle` or `snooze` for the rest. Settle and snooze are idempotent.
- **Settings.** The store key `settings/morning-catch-up/pause-schedule` (Boolean). The first step `pause` reads it. When it is on and the payload has no `byHand: true`, the run ends at once as `skipped`. The store key `settings/morning-catch-up/extra-prompt` (String). When it is set, the agent step `extra` runs it in the `read` thread at the end of every run.

## Repo workflows

### The t3 call

`pr-comments` and `wrap-up` call the t3 CLI through `workflows/lib/t3.ts`, on every OS.

- T3 Code loads a workflow into its server process. So the executable and the entry of this process are the CLI. The helper runs `process.execPath` with `[process.argv[1], ...args]`, with `execFile` and no shell.
- The env is the inherited env plus `ELECTRON_RUN_AS_NODE=1`. Without it, the executable opens the T3 Code window.
- In a standalone T3 binary, `process.execPath` is the CLI itself, so the helper passes no entry. It uses `node:sea` to find this case.
- The workflows read no `t3.cmd`, no `~/.t3/bin/t3` and no `T3_BIN`.
- Limit: T3 Code does not document how it starts its server. If that changes, the call fails at its step and changes nothing.

### land-stack

`workflows/land-stack.ts` lands a `gh stack` PR stack from the bottom, with squash merges. It needs the `gh stack` extension.

- **Payload.** `stack` (`{ repo, prs }`, bottom PR first) and `project` (the T3 project path). Both are required.
- **Scope.** The workflow lands each layer from `prs[0]` to the top PR at the start. Each round, a step reads the live stack and takes the lowest layer that is not merged. A layer added above the top is not landed. The run asks nothing before the first merge.
- **Title.** `Land <repo> #<bottom>→#<top>`, with the progress, for example `(2/4)`.
- **Per layer.** The workflow reads the PR with `gh pr view`, then applies the first rule that holds:
  - Closed and not merged: the run stops.
  - Draft or changes requested: it asks "merge anyway" or "stop". For a draft, "merge anyway" first marks the PR ready.
  - Conflict, or a failed branch update: one agent merges the base branch into the PR branch and pushes it, never with force. If the agent fails, the workflow asks "retry" or "stop".
  - Behind the base: it updates the branch and waits for the new head.
  - Checks failing or timed out after 60 minutes: it asks "retry" or "stop". "Retry" reruns the failed jobs.
  - Else it runs `gh stack merge <n> --yes --squash` and waits for the merge. If the merge is refused, it asks "retry" or "stop" with the last line of `gh` stderr.
- **Stack-number guard.** `gh stack merge` reads a bare number as a stack number first. When the number of the PR is also a stack number, the merge step fails and says so, so the workflow never merges a whole stack by mistake.
- **End.** The run is `completed` when the top PR is merged. It is `stopped` on any "stop" answer or a closed layer. Asks have no timeout.
- **Extra prompt.** The setting `settings/land-stack/extra-prompt` adds one last agent step. The step runs in the thread of the conflict agent if one ran, else in the project.

### pr-comments

`workflows/pr-comments.ts` checks the open review comments of a PR, fixes the valid ones, and pushes after the user agrees.

- **Payload.** `pr` (`{ repo, number }`) and `project` (the T3 project path). Both are required.
- **t3 call.** The `diff` step reads the fix thread with `t3 thread show` (see "The t3 call").
- **Open items.** One GraphQL call reads the PR. An item is an unresolved inline review comment thread, or a general comment or review summary that has a body, is not minimized and is not by the PR author. The fetch step numbers the items from 1: inline comment threads, then comments, then reviews.
- **Guards.** The run stops and starts no thread when the PR is not open, its branch is in a fork, its branch is the default branch, or it has no open item.
- **Critic.** One agent in a new worktree of the PR branch reads each item as presumed invalid. It returns a verdict for each: `VALID`, `INVALID`, `ALREADY_ADDRESSED` or `NEEDS_DECISION`, with evidence.
- **Decide.** Each `NEEDS_DECISION` item gives one question with the options of the critic and `skip`. A withdrawn question or `skip` changes nothing. The question has no timeout.
- **Fix.** The critic thread applies each valid fix and each chosen option. It makes no commit and posts nothing. It returns a rundown, the changed files and reply drafts.
- **Push.** The run asks "push" or "don't push" with the rundown and the diff stat. On "push", it commits only the changed files and runs `git push origin HEAD:<branch>`, never with force. If the host rejects the push, the run pauses.
- **End.** The run stops on a guard. Else it completes with the rundown and the reply drafts. A run with no changed file, or with "don't push", leaves the worktree and the changes for the user. Neither agent has a timeout.
- **Extra prompt.** The setting `settings/pr-comments/extra-prompt` adds one agent step after the push, in the fix thread. The last step settles the thread. The worktree and branch stay.

### review-pr

- `workflows/review-pr.ts` is `export default workflow("review-pr", …)`, version 1. It also exports the schemas `Pr`, `Payload`, `Finding` and `Verdict`. A caller can `invoke` the default export and gets a typed **Verdict**.
- The payload is `{ pr: { repo, number }, project, text? }`. `text` is extra focus for the review.
- The run title is `Review #<n> <PR title>`. The subject is the PR address. The agent thread has the same title.
- The step `pr` reads the title, base branch, head commit and address with `gh pr view`. A `gh` error pauses the run.
- The agent `review` runs in a worktree of `project`, from `origin/<base>`, with the project default model. Its brief tells it to check out the head commit detached, read the PR body and the linked issues, and review the diff on two axes. Standards uses the docs of the repo. Spec uses the PR body and the linked issues. It changes no file and posts nothing.
- The agent returns `{ summary, findings }`. A finding has `axis` (`standards` or `spec`), `severity` (`blocker`, `major`, `minor` or `nit`), `body`, and `file` and `line` when it applies.
- The code sets the decision: `changes` when a finding is a `blocker` or `major`, else `approve`. The run returns `{ decision, summary, findings }` whatever the user chooses.
- The question `post-review` is "Post this review to #<n>?" with the choices Post and Don't post. The question has no timeout. The code treats no answer as Don't post.
- The step `post` runs after Post. It posts one review with `gh api`. The event is always `COMMENT`, never `APPROVE` or `REQUEST_CHANGES`.
  - The review body has the summary, the decision, the reviewed commit and a marker with the run id. The step first lists the reviews of the PR. When one has the marker, it posts nothing.
  - A finding with `file` and `line` inside the diff is an inline comment. GitHub refuses the whole review when one comment is outside the diff, so any other finding goes in the body.
  - When the PR head moved after the review, no finding is inline. The body names the reviewed commit.
- Settings: `settings/review-pr/checks` adds "Also apply these checks" to the brief. It holds text, a file path or a skill name. A linked environment cannot read a local path. Those findings have `axis: "standards"`. `settings/review-pr/extra-prompt` adds one last agent step `extra` in the review thread.
- T3 loads a top-level file only once per workflow name. A private workflow that invokes review-pr replaces the `review-pr.ts` entry file in the T3 workflows folder and re-exports the repo definition. `bun run workflows:install` writes no entry file when another top-level file already imports the repo file. A caller file added after the install, next to the entry file, gives "defined twice". So the caller must replace the entry file.

## Check at build

These facts are not confirmed against a real stream. The research used the MCP thread list and SQLite.

- Nobody has opened the shell stream with a real token yet.
- The PR fields: the MCP list has `pullRequests[].state`; the shell has `pullRequests[].snapshot.state`. Confirm the path for the open-PR filter and for the stack.
- `pendingRuntimeRequest` as the "needs input" signal (the prototype used `orchestration_v2_projection_runtime_requests` with `status = 'pending'`). Also check how the `waiting` run status fits the table.
- `toolName` for callers that are not Claude (for example Codex) in the lineage lookup.
- Whether `codex exec --ignore-user-config` skips a global `~/.codex/AGENTS.md`. If not, a model run sees it.
- Whether a `bun-darwin-arm64` cross-compile on ubuntu runs on a Mac, and whether Bun's compiled binary loads `.env` from its working folder.
- Windows: nobody has run the app on Windows. The user of the first release tries these facts:
  - the T3 Code exe gives its stdout and exit code through pipes;
  - `wrap-up` and `pr-comments` run inside T3 Code on Windows: the t3 call answers, and `wrap-up` removes a worktree that holds a junction;
  - the menu bar stays hidden when main builds the menu again;
  - the Taskbar badge shows again after a hidden window shows;
  - the Up next window floats over other windows, and whether it has a taskbar button and an Alt+Tab entry;
  - the silent installer replaces the app and opens it again, with no SmartScreen prompt;
  - `OllamaSetup.exe` starts Ollama after a silent install, and `qwen3.5:4b-q4_K_M` answers inside the 60 s timeout on a machine with no GPU.
- Comment pips: that the token scope `orchestration:read` covers `pullRequests.activity`. Check at build.
- Label pills: that the token scope `orchestration:read` covers `pullRequests.detail`. The research saw `Success` but read the scope from T3 source only.
- Label pills: whether a GitLab label change moves the merge request `updated_at`. If not, a GitLab pill changes only on the next other change.
- Label pills: the label-change-to-pill time was taken from T3 sync code, not timed live.
