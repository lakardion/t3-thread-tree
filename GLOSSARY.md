# T3 Thread Tree

A local view that shows T3 Code threads as one tree, so the user can see what each thread is, how it relates to others, and its status.

## Language

### Threads

**Thread**:
One T3 Code conversation with an agent. It has a title, a **Status**, a **Project**, and linked PRs.
_Avoid_: session, chat, task

**Status**:
The state of a thread on the page: needs input, plan ready, your turn, working, starting, blocked, snoozed, failed, interrupted, done or idle.
_Avoid_: state, phase

**Your turn**:
The **Status** of a thread whose run completed, whose completion no background work holds, and that the user has not opened since.
_Avoid_: unread, unseen

**Blocked**:
The **Status** of a thread that waits on another thread, or on its own background work, a subagent included, and goes on by itself. The row says "Waiting" or "Background work".
_Avoid_: waiting (that word is for **Wait**)

**Settled**:
A thread that T3 marks as finished, by the user or by an agent. It leaves the tree and stays findable. On a stack rail it can stay as a **Held row**.
_Avoid_: archived, closed, done (done is a **Status**)

**Snoozed**:
A thread put aside until a set time. Until then its **Status** is snoozed, unless it has an open request.
_Avoid_: muted, deferred

**Review thread**:
A thread that reviews a PR, with a title that starts with "Review #". The Reviews **Placement rule** puts it in the Reviews group.
_Avoid_: reviewer thread

**Subthread**:
A thread that another thread spawned: a subagent, a delegate, or a launched thread.
_Avoid_: child task

**Spawn lineage**:
The parent → subthread relation, from the thread that spawned a subthread to that subthread.
_Avoid_: ancestry, history

**Launched thread**:
A top-level thread that an agent started with a launch tool. T3 does not record its spawner as a parent.

**Active thread**:
An unsettled top-level thread (any **Status**, snoozed included), or a subagent whose top-level ancestor is active. The tree shows only active threads.

### Structure

**Project**:
A T3 Code project, usually one repo.

**Issue key**:
A tracker key in a thread title, such as `JED-4313` or `ENG-6081`. It links a thread to its Linear issue and places it in the Linear tree. It is a filter **Facet**, not a group.
_Avoid_: ticket id, slug

**PR stack**:
A chain of dependent PRs that `gh stack` links. T3 reports every PR in a thread's stack. It is always linear.
_Avoid_: gh stack (that is the tool)

**Virtual stack**:
A chain of PRs whose base is the head branch of a PR in a **PR stack**, but that `gh stack` does not link to it. It shows as a **Branch rail** inside the group of that stack.
_Avoid_: nested stack, sub-stack, plain base (that is a **PR graph** edge kind), nest (that is spawner nesting)

**Joined stack**:
A **PR stack** whose base is the head branch of a PR in another **PR stack** or a **Virtual stack**. It has no group of its own and shows as a **Branch rail**.
_Avoid_: child stack, second stack

**Stack unit**:
A **PR stack** whose base is not a PR branch, with all its **Virtual stacks** and **Joined stacks**, at any depth. It places, folds and leaves the tree as one stack.
_Avoid_: stack family, stack tree

**Branch rail**:
The indented rail of a **Virtual stack** or a **Joined stack**. It forks from the row of its parent PR, with a dotted line for a virtual link and a solid line for a joined one. It folds on its own when it has two or more rows: the **Branch rails** that fork from it stay.
_Avoid_: sub-rail, fork rail, nested rail

**Held row**:
A settled thread that stays on a stack rail while one or more threads of its **Stack unit** are not settled. It shows muted and does not count.
_Avoid_: kept row, ghost row, settled row

**Pile**:
Stacked dots in a **PR stack** rail. They stand for rows that the user folded. A caption gives the count, and quiet fold marks beside it give the threads that need input or work, for example "3 merged", "2 more" or "⑂ TIB-4727 · 2 more" for a folded **Branch rail**.

**Group**:
A named set of rows in the tree: a **Project**, a **PR stack**, a **Lineage group**, the Reviews group, No project, or a Linear project or milestone.
_Avoid_: branch (that word is for git)

**Section**:
A fold group of the **Flat list**, or of a tree with Subgroup by, that holds the units with one value of a **Facet**. A unit shows in every section that fits one of its threads.
_Avoid_: bucket

**Status section**:
A **Section** of the Status **Facet**, such as Needs input or Snoozed.
_Avoid_: status group

**Context row**:
A row that shows only to give context: a thread that does not match its **Section** or the active **View**, but shares a unit with one that does, a settled thread, or a **Held row**. It shows muted and does not count.

### Views

**Facet**:
A property of a thread with a fixed, ordered set of values, such as Status, Checks or Watched label. One list of facets drives the **View** filter and Group by. The Status facet's values are the **Status sections**, not the raw **Statuses**.
_Avoid_: field, attribute, property

**View**:
A named set of filter conditions on **Facets**, applied to the main list. "All" and "Needs you" are built-in views. A view holds no Group by.
_Avoid_: filter view, saved filter, filter

**Tweak**:
A **Facet** whose current condition differs from the condition that the active **View** saved.
_Avoid_: draft, change

**Modified view**:
The active **View** while it has one or more **Tweaks**, before Save or Discard.
_Avoid_: dirty view, unsaved view

**Flat list**:
The main list with Group by None or a **Facet**: all threads of all projects in one list, with no project tree.
_Avoid_: flat view, flat layout

### Placement

**Placement rule**:
One step of the ordered chain that decides where a thread goes in a tree: **Lineage group**, Reviews or PR stack. The user can switch each one on or off and reorder the last two.
_Avoid_: grouping, group rule, placement mode

**Pool**:
The threads that no earlier **Placement rule** has claimed.
_Avoid_: queue, remaining threads

**Claim**:
A **Placement rule** taking a thread from the **Pool**, into a **Group** or under a row. The first claim wins.
_Avoid_: match, assign

**Layout**:
The shape that turns the claims into groups: the project layout (the T3 tree) or the Linear layout (the Linear tree).
_Avoid_: view (that is a **View**), flat layout (say **Flat list**)

**Loose thread**:
A thread that no **Placement rule** claims. It sits directly under its **Project**, or at the top level of the Linear tree.
_Avoid_: No issue key, ungrouped thread, loose row

### Order

**Last run**:
The one time a row sorts by and shows: the start or end of the newest run of the thread, else its creation time. A row that heads a block shows the newest Last run of the threads that the view shows.
_Avoid_: last updated, updated, activity

**Pin**:
A mark the user puts on a row or a header so that it leads its own list, whatever the sort. The user sets it from the **Row menu**. A pinned row shows a rose pin mark. It is local to the page, and is not T3's own pin ("Pinned in T3").
_Avoid_: favorite, star, sticky

**Sleeping pin**:
A **Pin** whose item is not in the view now. It wakes when the item comes back.
_Avoid_: stale pin, orphan pin

### Waiting on the user

**Needs you**:
The unsettled threads with needs input, plan ready or **Your turn**, plus the **Run questions** and **Paused runs**. These wait on the user.
_Avoid_: attention, unread

**Wait**:
The time since a thread or a run started to wait on the user.
_Avoid_: age (age is the time since the **Last run**)

**Open next queue**:
The **Needs you** items, subthreads included, in the order that "Open next" opens them: oldest **Wait** first.
_Avoid_: waiting list, Needs-you list

**Triage**:
The card that walks the **Open next queue** one item at a time, where the user acts on each one.
_Avoid_: inbox, review mode

**Looks done**:
An unsettled thread with no activity for more than 1 hour and a sign that its work is finished: all its PRs are merged or closed, or its **Catch-up** says it is done. The UI says "look done".
_Avoid_: finished, stale, ready to close

### Finding and acting

**Find**:
The control that finds any thread by title, issue key, project, branch or PR number, and opens it or shows it in the tree.
_Avoid_: search, quick open, command palette

**Key hint**:
A small key cap beside a control or a row that names the key that does the same thing. It shows only while the user holds Alt/Option (Ctrl on Windows). Tooltips and the Keys fold in Settings are not key hints. The legend bar that shows during the hold is.
_Avoid_: shortcut hint, keyboard hint, keycap badge

**Row menu**:
The `⋯` button of a row and the list of actions that it opens on a click. A right-click on the row opens the same list at the pointer. It holds every action of the row, such as Pin, Settle, Send and PR graph. The **Open link** and the **Fold** stay on the row.
_Avoid_: row toolbar, row actions popover, context menu, overflow menu

**Chip menu**:
The menu that a right-click opens on a PR, an issue key chip or a stack number chip. It opens, copies or starts something for that item alone, not for its row.
_Avoid_: context menu, pill menu

**Open link**:
The link of a row to the thread or the Linear item that it stands for: the title on a thread row, an `ExternalLink` icon after the name on a header row. It always shows.
_Avoid_: external link, open button

**Fold**:
A control that shows or hides the rows or details under a row. A group, a stack, a run and a thread's Details each have one. All folds look and move the same.
_Avoid_: collapse, disclosure, chevron, toggle

**Send**:
One message from the page to one thread, which the user confirms first. A busy thread gets it as its next turn. Nothing is interrupted. A thread that waits on a question gets it as the answer.
_Avoid_: post, push, dispatch

**Suggested reply**:
A reply from a fixed pool, such as "commit push", that the page offers for a waiting top-level thread. A click puts its text in the **Send** message. It is not a **Catch-up** option, which answers the thread's own question.
_Avoid_: quick reply, canned reply, suggestion chip

**Reply intent**:
One entry of the **Suggested reply** pool: an id such as `ship`, its chip text, and the cue that picks it.
_Avoid_: reply type, reply category

**Start thread**:
A new top-level thread in a project, with a first message. T3 records it as a **Launched thread** with no spawner.
_Avoid_: launch, spawn, create

**Watched label**:
A GitHub label name that the user lists in Settings. No **Label pill** shows until the user adds one.
_Avoid_: tracked label, filter label

**Label pill**:
A small mark in a thread row that shows a **Watched label** on one of the row's PRs, for example `ready-for-review`.
_Avoid_: label tag, label chip

**Unanswered review comment**:
A review thread that no one has resolved, whose first comment is not from a bot, and whose last comment from a person is not from the PR author. A reply from the PR author answers it. A later comment from a reviewer makes it unanswered again.
_Avoid_: open review comment, unresolved comment, pending comment

**Comment pip**:
A small amber dot on the corner of a PR chip. It shows that the PR has **Unanswered review comments**. Its tooltip lists the people who wait for a reply.
_Avoid_: comment badge, comment dot

**Auto-merge mark**:
A small amber outline bolt on the top-left corner of a PR chip. It shows that auto-merge is on for the PR. On a stack number chip, it shows that auto-merge is on for at least one open PR of the stack.
_Avoid_: lightning badge, auto-merge badge

### Catch-up and models

**Catch-up**:
One line, written by the **Model pick**, that says what a waiting thread did and what it asks of the user.
_Avoid_: summary, brief

**Digest**:
The compact text form of one thread that the model reads for a **Catch-up**: one line of facts, then the tail of the last assistant message.
_Avoid_: summary, snapshot

**Model pick**:
The model that the user chose to write the **Catch-up**: Claude Haiku, Codex Luna, the **Local model** or the **Apple model**.
_Avoid_: CLI, provider, engine

**Local model**:
A model that runs in a runtime the user starts on their machine. Thread text does not leave the machine. It is opt-in: the page never picks it alone and never falls back from it to a remote model.
_Avoid_: offline model, on-device AI

**Apple model**:
Apple's on-device model, which macOS runs when Apple Intelligence is on. It has the same rules as the **Local model**, needs no setup, and is offered only in the **Desktop app** on macOS.
_Avoid_: Apple Intelligence, FoundationModels, on-device AI, local model

### Workflows

**Workflow**:
A T3 Code script that chains agent steps, code steps and questions to the user into one durable job.
_Avoid_: pipeline, automation, bot

**Workflow description**:
The text a person writes in a **Workflow** file about what the **Workflow** does and what it needs before a **Run**.
_Avoid_: about, summary, info

**Run**:
One execution of a **Workflow**. The tree shows an active run as a run row, with its **Step threads** and child runs under it.
_Avoid_: job, execution, instance

**Step thread**:
A thread that an agent step of a **Run** runs in. It shows only under its run, never as a **Loose thread**.
_Avoid_: run thread, workflow thread

**Run question**:
An open question that a **Run** asks the user, with a title and choices. The user answers with one choice and an optional reason.
_Avoid_: workflow prompt, ask, approval

**Verdict**:
The typed result of a **Run** of the review-pr **Workflow**: approve or changes, a summary and findings.
_Avoid_: review result, score

**Paused run**:
A **Run** that a failed step stopped and that waits for a person to resume or cancel it. A run that T3 will resume by itself is not a paused run.
_Avoid_: failed run, stuck run

**Start workflow**:
One new **Run** of a **Workflow** from the page, which the user confirms first. The page fills the input from where the user starts it: a thread, a PR, a PR stack or the checked **Looks done** threads.
_Avoid_: launch, trigger, kick off

**Workflow setting**:
A value that a **Workflow** reads from the T3 store under `settings/<workflow>/`. The user edits it in Settings › Workflows. A key with no value uses the default in the workflow code.
_Avoid_: workflow option, workflow config, workflow variable

**Extra prompt**:
A **Workflow setting** named `extra-prompt` that adds one last agent step to a **Run**. Its text is the prompt of that step.
_Avoid_: custom prompt, suffix prompt

**Repo workflows**:
The **Workflows** in the `workflows/` folder of this repo. The app installs them into the T3 workflows folder. Settings › Workflows and Find name them "Repo workflows".
_Avoid_: built-in workflows, bundled workflows

**Wrap-up**:
A **Workflow** that settles the checked **Looks done** threads and, after one **Run question**, removes the worktree and local branch of each thread whose PR merged.
_Avoid_: cleanup, tidy-up, sweep

### Lineages and maps

**Lineage root**:
The top of a **Spawn lineage** made of **Launched threads**: a top-level thread that no other thread launched or delegated. When it shares a T3 group with an older **Lineage root**, it joins that root as a member.
_Avoid_: root thread, parent, launcher

**Lineage group**:
A **Lineage root** and every top-level thread that it launched or delegated, at any depth, and every root that joined it through a T3 group, shown under the root as one unit in every view. It is the first **Placement rule**.
_Avoid_: map group, spawn tree, family

**Lineage header**:
The row that takes the place of a settled, archived or deleted **Lineage root**, so that its **Lineage group** keeps its place. It is not a thread.
_Avoid_: root header, group row

**Map key**:
The wayfinder map that a thread works on, read from its first message. It is internal and never shows.
_Avoid_: map id, map slug

**Map thread**:
In one **Lineage group**, the thread that launched the earliest topmost threads of a **Map key**, usually the thread that charted the map. It anchors the **Map label**. It is not always the **Lineage root**.
_Avoid_: charting thread, launcher, root thread

**Map member**:
A thread that belongs to a map: by its own **Map key**, else by the key of its nearest ancestor on the spawner chain. A thread belongs to one map at most. A **Step thread** is never a member.
_Avoid_: map thread (that is the head), ticket thread

**Map label**:
The map look on a part of a **Lineage group**: the map name and an amber rail, anchored at a **Map thread**, that holds its **Map members**. A lineage with no **Map key** has no label.
_Avoid_: map group, map stack, map section

**Map header**:
The row that heads a **Map label** whose anchor row does not show: a settled **Map thread** inside a group, or one of several maps of one **Lineage root**. It is not a thread.
_Avoid_: map row, map title

**PR graph**:
The PRs of the user's live threads, drawn as a graph in a modal: one node per PR, an edge to its base, with gh stacks and **Anomalies**. Its **Graph scope** picks which PRs it shows.
_Avoid_: PR map, stack graph, DAG

**Graph scope**:
The PR set of a **PR graph**: All (every **Project**), one **Project**, one map, or one **Lineage group**. The map scope adds the **Lanes**, the PRs found by the map's keys and the PRs of settled **Map members**.
_Avoid_: graph filter, graph view

**Lineage scope**:
The **Graph scope** of one **Lineage group**: the PRs of its root and its members, live and settled, with no **Lanes**.
_Avoid_: group scope, tree scope

**Band**:
The part of a **PR graph** that holds the PRs of one **Project**, drawn from the project's root branch, such as `main`. All shows one band for each project that has PRs.
_Avoid_: lane (that is a chain of map keys), swimlane, section

**Lane**:
One chain of keys in the Route of `map.md`, under a `### Lane N` heading. A Route with no lane heading has one implicit lane.
_Avoid_: track, column

**Anomaly**:
A fact in a **PR graph** that the user must check, such as a PR with conflicts or a closed PR with open children. It shows as a `!` badge on the node and in a list.
_Avoid_: warning, error, problem

### The app

**Desktop app**:
The tree in its own window, on macOS or Windows. On macOS it has a Dock icon, a Dock badge, notifications and a menu-bar entry. On Windows it has a taskbar badge, notifications and a tray icon. The **Taskbar badge** and a dot on the tray icon replace the Dock badge. It shows the same page as the **Browser version**.
_Avoid_: native app, Electron app

**Browser version**:
The tree opened in a browser tab, with no Dock badge, **Taskbar badge**, notifications, menu-bar entry or tray icon.
_Avoid_: web app, web version

**Taskbar badge**:
The Needs-you count as a small icon over the taskbar button of the **Desktop app** on Windows. It is the Windows form of the Dock badge.
_Avoid_: overlay, notification badge

**Up next window**:
A small always-on-top window of the **Desktop app** that lists the **Open next queue**. It only opens threads.
_Avoid_: mini window, small window, Needs-you window

## Relationships

- A **View** filters the main list; Group by and Subgroup by shape it. Switching the view never changes the group-by.
- A unit (**Stack unit**, **Lineage group**, run) never splits. A filter shows it whole, with **Context rows**, and it shows in every **Section** that fits it.
- A **Thread** has zero or one parent and zero or more **Subthreads**.
- A **PR stack** can span threads of more than one **Issue key**.
- A thread goes to the first **Placement rule** that **Claims** it. With the default order, a thread in a **PR stack** shows in its stack block, whatever its **Issue key**; but a member of a **Lineage group** shows in its group first, with its stack mates inside the group, and a **Review thread** outside a lineage stays in Reviews.
- A **Pin** orders a list that the **Placement rules** already built. It never moves an item to another list.
- A **PR graph** at All has one **Band** per **Project**. A **Map label** and a **Lineage group** are each one **Graph scope**.
- A **Lineage group** never splits. It can hold several **Map labels**, and a **Map label** can hold the label of a sub-map, at the place of its **Map thread**.
- One **Map key** can label parts of two **Lineage groups**; its map scope spans both.
- The **Virtual stacks** and **Joined stacks** of a **Stack unit** share the group of the **PR stack** at its base and leave the tree with it, all at once.
- The keyless threads of one **PR stack** share one group, named after the bottom open PR, or the first PR of the stack when no PR is open (`PR stack #61`).

## Example dialogue

> **Dev:** "Where did the `Verify review candidates` thread come from?"
> **Domain expert:** "It is a **Subthread** of `Review #14998 ENG-5779`, which is in the Reviews group of the frontend **Project**."
