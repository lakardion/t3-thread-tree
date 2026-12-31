# T3 thread tree: design spec

This spec defines the visual design of the thread tree page: the tokens, the status model, the row anatomy, the layout, the components, and the data that the backend must add to the tree. Where it differs from [SPEC.md](SPEC.md) › UI, this spec wins. The tree rules, the data source and the runtime in `SPEC.md` do not change. Terms are defined in [GLOSSARY.md](GLOSSARY.md).

The design merges two proposals: [A, "Harbor"](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/design-overhaul/research/02-opus-proposal.md) and [B, "Slate signal"](https://github.com/lakardion/t3-thread-tree/blob/7e5463c0b53fbc429f23a1d732ff5be4070d15e5/.wayfinder/design-overhaul/research/03-sol-proposal.md). The mockups in the same folder show the two starting points, not this result.

## Choices

Each row gives the choice and its one reason.

| Part            | Choice                                                                                                                                                                                                                     | Reason                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Palette         | Harbor (A), with the stronger borders of B and no lowered text opacity (B)                                                                                                                                                 | Only Harbor has a dot token and a text token for each status.              |
| Row             | One line of 36 px with a status column: icon, phrase and elapsed time (merge)                                                                                                                                              | The tree stays dense and the phrase is in view.                            |
| Details         | An inline details block below the row, opened by a button (B)                                                                                                                                                              | It works with keyboard and touch, and it stays open during stream updates. |
| Details content | The curated set of A: no ids, no housekeeping fields                                                                                                                                                                       | Each line helps a decision, and the decoder stays small.                   |
| Motion          | Working: the ring turns (B), also on the "working" mark of a closed fold when a hidden thread works. Needs input: the left edge breathes (A). All other states are still. A live change fades in and flashes the row once. | Motion then means "alive" or "waiting for you".                            |
| Projects        | One shared card. Each project is a block with a one-line header (project icon and name) and a left edge in the project color                                                                                               | All projects show in less height, and the user finds a project by color.   |
| Gradients       | Color gradients for state and for the stack only (A, reduced)                                                                                                                                                              | Calm rows stay flat, so a gradient keeps its meaning.                      |
| Layout          | Fold single-thread loose groups (A), stack rail (A), centered column of 1200 px maximum (B), one status shape per thread on closed rows, status counts on a closed project or tree group with 5 or more threads (A)        | Fewer rows, a visible stack, and no wide gap between title and chips.      |
| Header          | Header counts (A), View pills (A), theme choice (B), first-load skeleton (A)                                                                                                                                               | They answer "what needs me?" before the user reads the tree.               |
| Inventory       | Row: status phrase, elapsed time, age, PR marks. All other useful fields: details.                                                                                                                                         | The row holds only what the user scans.                                    |

Rejected from both proposals: subagent and background task counts, in any place; a model chip, tags, pin, limit and stop flags on the row (they are in details); exhaustive details with ids (B); a hover card (A); a popover for extra PR links (B).

### Changes to the "not shown" rules

| Rule from the rough tree UI                       | Result                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| No update age                                     | Overturned. The row shows the age.                                                                            |
| No launched-by hint                               | Overturned. Details show "Launched by" when the thread does not nest under its spawner.                       |
| No last message                                   | Overturned for the details block and the send dialog. They load it on demand. The row still shows no message. |
| No subagent rows, counts or signals (tree rule 2) | Kept for rows and counts. `pendingBackgroundTasks` sets only the status.                                      |

### Correction to SPEC.md › UI

A pending request wins over snooze. `statusOf` in `src/server/build-tree.ts` already does this; the status table in `SPEC.md` › UI says the opposite and is wrong. A blocking request stops the agent, and a muted row would hide it.

## Tokens

Put these tokens in `src/page/index.css`. They replace the neutral shadcn values and the six `--color-status-*` values in `@theme`.

```css
@custom-variant dark (&:where(.dark, .dark *));

:root {
  --background: oklch(0.985 0.004 250);
  --foreground: oklch(0.22 0.02 262);
  --card: oklch(1 0 0);
  --card-foreground: var(--foreground);
  --popover: oklch(1 0 0);
  --popover-foreground: var(--foreground);
  --primary: oklch(0.5 0.17 262);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.965 0.006 250);
  --secondary-foreground: var(--foreground);
  --muted: oklch(0.965 0.006 250);
  --muted-foreground: oklch(0.5 0.02 258);
  --accent: oklch(0.955 0.012 255);
  --accent-foreground: var(--foreground);
  --destructive: oklch(0.52 0.19 22);
  --border: oklch(0.869 0.022 253);
  --input: oklch(0.869 0.022 253);
  --ring: oklch(0.5 0.17 262);
  --radius: 0.625rem;

  --status-needs-input: oklch(0.66 0.17 52);
  --status-needs-input-fg: oklch(0.52 0.14 48);
  --status-working: oklch(0.61 0.14 238);
  --status-working-fg: oklch(0.5 0.13 240);
  --status-done: oklch(0.62 0.15 155);
  --status-done-fg: oklch(0.49 0.12 155);
  --status-failed: oklch(0.62 0.2 20);
  --status-failed-fg: oklch(0.52 0.19 22);
  --status-plan: oklch(0.6 0.19 295);
  --status-plan-fg: oklch(0.5 0.19 295);
  --status-idle: oklch(0.63 0.015 258);
  --pr-merged: oklch(0.5 0.19 300);
  --wash: 11%;
}

.dark {
  --background: oklch(0.17 0.015 262);
  --foreground: oklch(0.95 0.008 255);
  --card: oklch(0.205 0.017 262);
  --popover: oklch(0.23 0.018 262);
  --primary: oklch(0.72 0.14 262);
  --primary-foreground: oklch(0.17 0.015 262);
  --secondary: oklch(0.25 0.018 262);
  --muted: oklch(0.25 0.018 262);
  --muted-foreground: oklch(0.7 0.02 258);
  --accent: oklch(0.26 0.022 262);
  --destructive: oklch(0.76 0.14 18);
  --border: oklch(0.42 0.03 257);
  --input: oklch(0.42 0.03 257);
  --ring: oklch(0.72 0.14 262);

  --status-needs-input: oklch(0.8 0.15 70);
  --status-needs-input-fg: oklch(0.83 0.13 72);
  --status-working: oklch(0.76 0.12 230);
  --status-working-fg: oklch(0.8 0.1 230);
  --status-done: oklch(0.77 0.14 160);
  --status-done-fg: oklch(0.8 0.12 160);
  --status-failed: oklch(0.7 0.17 18);
  --status-failed-fg: oklch(0.76 0.14 18);
  --status-plan: oklch(0.72 0.15 295);
  --status-plan-fg: oklch(0.78 0.12 295);
  --status-idle: oklch(0.55 0.02 258);
  --pr-merged: oklch(0.76 0.13 300);
  --wash: 14%;
}
```

In `@theme inline`, register each `--status-*` token as `--color-status-*` and `--pr-merged` as `--color-pr-merged`. Keep the existing shadcn registrations.

Token use:

- `--status-<name>` is for shapes: icons, edges, washes. `--status-<name>-fg` is for text.
- Statuses share tokens: `working`, `starting` and `blocked` use `working`. `your-turn` and `done` use `done`. `failed` and `interrupted` use `failed`. `plan-ready` uses `plan`. `snoozed` and `idle` use `--status-idle` for the shape and `--muted-foreground` for the text.
- Do not lower the opacity of text. A muted row uses `--muted-foreground`.

### Theme

The page header has a System / Light / Dark choice. The page stores it in `localStorage` under `thread-tree:theme`. An inline script in `index.html` sets the `dark` class on `<html>` before the first paint: for Dark, or for System when `prefers-color-scheme: dark` matches. With System, the page follows a change of the system theme.

The `:root` block sets `color-scheme: light`. The `dark` class sets `color-scheme: dark`. Native widgets follow the theme.

### Scrollbars

Scrollbars are thin. The thumb is `--muted-foreground` at 40%. The track is transparent. The PR graph box hides its scrollbars (see Graph box).

### Contrast

WCAG 2 contrast ratios, computed from the token values above. Text needs 4.5:1 or more. Shapes need 3:1 or more.

| Token                        | Light: page | Light: card | Dark: page | Dark: card |
| ---------------------------- | ----------: | ----------: | ---------: | ---------: |
| `foreground`                 |       16.59 |       17.32 |      16.53 |      15.49 |
| `muted-foreground`           |        5.74 |        6.00 |       7.16 |       6.71 |
| `primary`                    |        5.92 |        6.18 |       7.63 |       7.15 |
| `status-needs-input` (shape) |        3.16 |        3.30 |       9.98 |       9.35 |
| `status-needs-input-fg`      |        5.58 |        5.83 |      11.11 |      10.41 |
| `status-working` (shape)     |        3.54 |        3.70 |       9.13 |       8.56 |
| `status-working-fg`          |        5.57 |        5.81 |      10.46 |       9.80 |
| `status-done` (shape)        |        3.26 |        3.40 |       9.78 |       9.17 |
| `status-done-fg`             |        5.66 |        5.91 |      10.75 |      10.07 |
| `status-failed` (shape)      |        3.86 |        4.02 |       6.62 |       6.20 |
| `status-failed-fg`           |        5.84 |        6.09 |       8.38 |       7.85 |
| `status-plan` (shape)        |        4.09 |        4.27 |       7.34 |       6.88 |
| `status-plan-fg`             |        6.29 |        6.56 |       9.23 |       8.65 |
| `status-idle` (shape)        |        3.35 |        3.50 |       3.94 |       3.70 |
| `pr-merged` (text)           |        6.32 |        6.59 |       8.54 |       8.00 |

Thread rows sit on the card. On `--muted`, the light `status-needs-input` shape is 2.98:1, so do not put a status shape on a `--muted` surface. The border is decoration (1.48:1 light, 2.12:1 dark on the card) and never the only sign of a state.

## Status model

`ThreadNode.status` has eleven values. The backend applies the first rule that matches.

| Order | Status        | When                                                                                                                                  |
| ----- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `needs-input` | `pendingRuntimeRequest` is set and its `blocking` is not `false`, or `pendingGuestMessageCount` is more than 0                        |
| 2     | `snoozed`     | `snoozedUntil` is in the future                                                                                                       |
| 3     | `blocked`     | The run status is `running` or `waiting`, and `blockedOnThreadWait` is true. Or `completed`, and background work holds the completion |
| 4     | `working`     | The run status is `running` or `waiting`                                                                                              |
| 5     | `starting`    | The run status is `queued`, `preparing` or `starting`                                                                                 |
| 6     | `plan-ready`  | `completed`, `interactionMode` is `plan`, and `hasActionableProposedPlan` is true                                                     |
| 7     | `your-turn`   | `completed`, and the completion is unseen                                                                                             |
| 8     | `done`        | `completed`                                                                                                                           |
| 9     | `failed`      | `failed`                                                                                                                              |
| 10    | `interrupted` | `interrupted`, `cancelled` or `rolled_back`                                                                                           |
| 11    | `idle`        | All other cases                                                                                                                       |

- The run status is `activityRunStatus` when it is not null, and `status` in all other cases.
- A completion is unseen when `latestRunCompletedAt` is set, and `lastVisitedAt` is absent or earlier than `latestRunCompletedAt`.
- Background work holds the completion when `pendingBackgroundTasks` has a task with `awaited: true`, or a task whose `kind` is not `command` or `monitor`. A task with `needsUserAction: true` cancels the hold, so the thread keeps the status of its run.
- A request with `blocking: false` does not change the status. The row shows an "Input" chip (see [Thread row](#thread-row)).

### Phrase, shape and motion

The backend sends `phrase` and `since`. The page adds the elapsed time from `since` to the phrase, and updates it once each minute.

| Status        | Icon (`lucide-react`)                                     | Phrase                                        | `since`                                           | Motion                 |
| ------------- | --------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------- | ---------------------- |
| `needs-input` | `Diamond`, filled                                         | See the request table                         | `pendingRuntimeRequest.createdAt`                 | The left edge breathes |
| `working`     | `LoaderCircle`                                            | "Working"                                     | `activityRunStartedAt`, else `latestRunStartedAt` | The icon turns         |
| `starting`    | `CircleDashed`                                            | "Queued" for `queued`, else "Starting"        | none                                              | none                   |
| `blocked`     | `CirclePause`, or `CircleDotDashed` for "Background work" | "Waiting", or "Background work"               | none                                              | none                   |
| `plan-ready`  | `ListChecks`                                              | "Plan ready"                                  | `latestRunCompletedAt`                            | none                   |
| `your-turn`   | `CircleCheck`                                             | "Your turn"                                   | `latestRunCompletedAt`                            | none                   |
| `done`        | `Check`                                                   | "Done"                                        | none                                              | none                   |
| `failed`      | `CircleX`                                                 | "Failed"                                      | none                                              | none                   |
| `interrupted` | `Square`                                                  | "Interrupted", or "Cancelled" for `cancelled` | none                                              | none                   |
| `snoozed`     | `Moon`                                                    | "Snoozed"                                     | none                                              | none                   |
| `idle`        | `Circle`                                                  | "Idle"                                        | none                                              | none                   |

Request phrase, from `pendingRuntimeRequest.kind`:

| Kind                                                                     | Phrase          |
| ------------------------------------------------------------------------ | --------------- |
| `command`, `file-read`, `file-change`, `permission`, `dynamic_tool_call` | "Approval"      |
| `user_input`, `mcp-elicitation`                                          | "Question"      |
| `auth_refresh`                                                           | "Sign in"       |
| No request, guest messages only                                          | "Guest message" |
| Any other kind                                                           | "Input"         |

Elapsed time and age use one format: "now" below 1 minute, then "12m", "3h", "2d". The phrase with time reads "Working 12m" and "Approval · 3m".

Icons are 12 px. If an icon name is not in the installed `lucide-react`, use the nearest shape and keep each status distinct. Color is never the only signal: each status has a shape and a phrase.

### Motion CSS

```css
.thread-row[data-status="working"] .status-icon,
.ongoing svg {
  animation: work-turn 1.4s linear infinite;
}
@keyframes work-turn {
  to {
    transform: rotate(360deg);
  }
}

.thread-row[data-status="needs-input"]::before {
  animation: breathe 2.4s ease-in-out infinite;
}
@keyframes breathe {
  50% {
    opacity: 0.45;
  }
}

@media (prefers-reduced-motion: reduce) {
  .thread-row .status-icon,
  .ongoing svg,
  .thread-row::before {
    animation: none;
  }
}
[data-conn="down"] .thread-row .status-icon,
[data-conn="down"] .ongoing svg,
[data-conn="down"] .thread-row::before {
  animation: none;
}
```

With reduced motion, the shape, the phrase and the static edge still tell each status apart.

### Change motion

A component animates a value change only while it is mounted. A first load and a group that opens do not animate. After T3 comes back, the rows stay mounted, so each row that changed during the outage animates once. A tick of elapsed time does not animate, because the phrase key leaves out the time.

- The status icon, the phrase and each PR mark (checks, review, conflict, number with state and draft) crossfade. The new content fades in over 200 ms with ease-out. The old content fades out over 150 ms with ease-in.
- The new status icon also scales from 0.5 to 1 in 200 ms with a small overshoot. Its color and the phrase color change in 300 ms.
- The row flashes once in the new status color. The flash goes from 2 × `--wash` to 0 over 1 s with ease-out.
- With reduced motion, none of this runs. The new value shows at once.

A change of the row order animates with the View Transitions API. The rows slide in 250 ms to their new place when a push changes the row order. A user switch (Group by, Subgroup by, Ordering, Reset, a view, a filter edit, Discard) applies at once, with no transition. A push that keeps the order starts no transition. No transition runs during a drag, with the page hidden, while a popover, menu or dialog is open, or with reduced motion (`animation: none` on the transition pseudo-elements). The list clips the rows during a transition, and every fixed or sticky surface and every menu stays above them. A row gets its `view-transition-name` only during a transition. A push names only the rows that change place, enter or leave, plus the PR stack rails and the section headers. Above 60 moved rows, a push commits with no transition. A leaving row is `inert` and gets no name.

A project card, a group or a thread row that a push adds or removes also moves.

- A new row grows from 0 to its full height in 200 ms with ease-out. Its opacity, margins and padding go from 0 to their values in the same time.
- A removed row stays in its place and collapses to 0 height in 200 ms with ease-out, with the same fade. Then it leaves the page. A row inside a removed row leaves with it.
- A removed row that comes back before it has gone grows in again from 0.
- A group that folds into one row, or one row that unfolds into a group, changes at once. The thread that the fold adds or removes does not move.
- A change that arrives during a drag applies at once, in every list. The drag source and the rows around the drop never move. This holds until the drop animation ends.
- With reduced motion, rows appear and disappear at once.
- A user switch (Group by, Subgroup by, Ordering, Reset, a view, a filter edit, Discard) and the first frame of a new event stream show the new rows at once. No row grows in or collapses out. The list shows at 40 % opacity and fades back to full in 200 ms with ease-out. With reduced motion it shows at once.
- A first load and a group that opens do not animate.

```css
.swap-in {
  animation: swap-in 200ms ease-out;
}
.swap-scale {
  animation:
    swap-in 200ms ease-out,
    swap-scale 200ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.swap-out {
  animation: swap-out 150ms ease-in forwards;
}
.row-pulse {
  animation: row-pulse 1s ease-out;
}
```

## Gradients

Four gradients, all static. No gradient on text, on the page background, or on a row with another status.

```css
/* Project card header: neutral. */
.project-head {
  background: linear-gradient(100deg, var(--muted), var(--card) 75%);
}

/* Needs input: warm wash and a 2 px left edge. */
.thread-row[data-status="needs-input"] {
  background: linear-gradient(
    90deg,
    color-mix(in oklch, var(--status-needs-input) var(--wash), transparent),
    transparent 45%
  );
}
.thread-row[data-status="needs-input"]::before,
[data-waiting]::before {
  background: var(--status-needs-input);
}

/* A closed row that hides a waiting thread. `background-image` keeps the row's own background color. */
[data-waiting] {
  background-image: linear-gradient(
    90deg,
    color-mix(in oklch, var(--status-needs-input) var(--wash), transparent),
    transparent 45%
  );
}

/* The edge. */
.thread-row {
  position: relative;
}
.thread-row[data-status="needs-input"]::before,
[data-waiting]::before {
  content: "";
  position: absolute;
  left: 0;
  top: 6px;
  bottom: 6px;
  width: 2px;
  border-radius: 1px;
}

/* Stack position chip. */
.chip-stack {
  background: linear-gradient(135deg, color-mix(in oklch, var(--primary) 10%, var(--card)), var(--card));
}
```

The hover background of a row is `--accent`. It replaces the wash while the pointer is on the row.

## Layout

### Page

- One centered column: `max-width: 1200px`, 16 px side padding.
- Header, one line that wraps: the title "Thread tree" (15 px, semibold), the header counts, the view pills, then at the right the "Reset order" button, the "show settled" switch and the theme choice. "Reset order" is a ghost `sm` button. It shows only when the user has a stored order. A click clears the stored order.
- The banner is below the header, as now.
- **Narrow screens, header.** The header fits one row from 468 px up. The widths are the `compact` (840 px) and `narrow` (720 px) breakpoints (see "Narrow screens").
  - **840 px and up:** the title, the view pills, the Filter and Display buttons, fold all, Triage and look-done with labels, then at the right PR graph and Settings.
  - **Below 840 px (`max-compact:`):** Triage shows its icon and count. Look-done shows its icon and count. The gap between header items is 8 px, not 16 px. PR graph and Settings stay as buttons.
  - **Below 720 px (`max-narrow:`):** the app logo (24 px, `assets/icon.svg`, alt and tooltip "Thread tree") takes the place of the "Thread tree" title.
  - **Below 992 px (`max-wide:`):** the view picker takes the place of the view pills. It also takes their place at any width where the pills do not fit.
  - **Below 560 px (`max-tight:`):** the Display button hides. The Filter menu ends with a footer item "Display…" (`SlidersHorizontal`, after a separator line) that opens the Display popover. The popover anchors to the Filter and Display group, so it opens under the group with the button hidden. The `D` key opens the menu with focus on that item.
  - The header stays outside the scrolling list, so it is always visible.
  - Below 468 px (phone), the header can wrap to 2 rows.
- A fold that closes at the end of the list or the Settings panel keeps its header in place: the lost height stays as blank room at the end, given back as you scroll up.
- The Catch-up fold sits in Settings › Setup, before "Local model". It uses the fold row of the other Setup folds: the label at the left, the value at the right (green with a label, neutral for "Off", yellow with a warning sign for "No model"). Its body has a switch row and a radio group of the Model picks, each with its provider icon, 14 px, and its label (13 px).
- The Workflows group is a separate Settings group after Setup. Its title has a yellow chip badge after the text: a `TriangleAlert` icon and "Experimental", yellow 800 text on a yellow 100 fill with a yellow 500 border (dark: yellow 300 text on a 15 % yellow 400 fill), with the tooltip "Workflows are new. They can change or break." It has one fold for each workflow with settings; the fold row shows the workflow name and "<n> of <m> set" (green) or "Defaults" (neutral). The fold body is a stacked form: a small label (12 px) above each control, a text or number `Input` (`h-8`, 13 px, placeholder "Default"), a `Switch` for a boolean, and a `Textarea` of 3 rows (13 px, placeholder "None") for the extra prompt, with a muted hint under it. A "Use default" text button (11 px, muted, underline on hover) sits at the right of the label when the field has a value. A setting with a schema that the app cannot edit shows a read-only code line with `Terminal` icon and the CLI command. One small Save button sits at the bottom right of each fold. An empty state is one muted row of text, with a warning sign for a scan error.
- The first row of the Workflows group is "Repo workflows" (label and hint at the left, status at the right). It is hidden when the app cannot install. With no install, the hint is "Not installed" and a small Install button (`Download` icon) is at the right. While the call runs, the button is off and shows a spinner and "Installing". After a failure, the hint is the error in the destructive color, and the button says "Try again". With an install, the hint is "Installed" or "Kept <files>", and the right side is a check and "<n> installed" in the done color. With a checkout link, the hint is the path in a `code` line, and the right side is a check and "From checkout".
- When Workflows are off in T3, a second row "Workflows are off" has the hint "Turn on Workflows in T3 Code: Settings → Labs" and an outline small "Open T3 Code" button at the right.
- In the `>` mode of Find, the empty state with no workflow has an Install button (small) under its text. It has "Open T3 Code" next to it when Workflows are off. A failure shows a small error line in the destructive color, and the button says "Try again". After a success, a check and "Installed <n> workflows. T3 lists them in a moment." show in the done color.
- The restart toast has the shape of the settle toast (fixed at the bottom center, `bg-card`, `shadow-md`). It says "Restart T3 Code to load the updated workflows." and has a ghost "Dismiss" button with an `X` icon. It stays until the user dismisses it.
- One card with all projects follows.

**Header counts.** Count chips over the visible threads, nested threads included:

| Chip         | Counts                                   | Style                                                         |
| ------------ | ---------------------------------------- | ------------------------------------------------------------- |
| "N need you" | `needs-input`, `plan-ready`, `your-turn` | Amber wash and `--status-needs-input-fg`. Hidden when N is 0. |
| "N working"  | `working`, `starting`, `blocked`         | Outline                                                       |
| "N stopped"  | `failed`, `interrupted`                  | Outline                                                       |

**View pills.** A `ToggleGroup` with `type="single"` and `aria-label="Views"`. It holds one pill for each view: the built-in views "All" and "Needs you", then the saved views in the order of the saved list. A pill is a `rounded-full` item, 28 px high, with a 1 px border and `px-2.5`. The active pill has `border-border`, `bg-accent` and `text-foreground`. An inactive pill has a transparent border and `text-muted-foreground`; its text turns `text-foreground` on hover. The arrow keys move between pills. A pick makes that view active, with no tweak. The page keeps the active view as `{ id, tweaks }` in `localStorage` under `thread-tree:view`. While the active view has a tweak, its pill shows a 6 px `bg-primary` dot after the label. There is no switch for snoozed threads: the "All" view leaves them out.

A saved pill is at most `max-w-40`. Its name truncates, and the `title` shows the full name. A click on the active saved pill opens a `DropdownMenu` (`modal={false}`) with "Rename…" (`Pencil`) and "Delete view" (`Trash2`, destructive). A click on an inactive saved pill picks it.

**View picker.** A `rounded-full` button with the `bg-accent` fill of the active pill, at most `max-w-32`. It shows the active view name (truncated), the modified dot and a `ChevronDown`. It opens a menu with one radio item for each view and a separator after the built-in views. When the active view is a saved view, the menu ends with a separator, "Rename ‹name›…" and "Delete view". The picker shows below 992 px, and at any width where the pills do not fit.

**Name dialog.** "Save as new view" and "Rename view" use one dialog: a `sm:max-w-sm` `Dialog` with an `Input` (placeholder "View name", at most 60 typed characters), a counter "n/40" under it and the buttons Cancel and Save. Enter saves. After the first try to save, the error shows under the input in `text-destructive`: "Name required", "At most 40 characters" or "A view has this name". The name check trims the name and ignores case. The built-in names are taken.

**View toast.** A toast at the bottom center, like the Settled toast, for 10 s. Below 720 px, while the Triage drawer is open, each View toast sits at the top center. It also shows "Your message answered the question." after a send that answered a question. After a delete it reads "Deleted “‹name›” ·" with a ghost `xs` "Undo" button. Undo closes the toast and puts the view back at its old place. A failed write shows "Could not save views: ‹error›" in its place. A failed first load shows "Saved views did not load. Trying again…". The page tries again every 5 s. Until a load works, Save and "Save as new…" stay off, and a filter change on a saved active view does nothing.

A view keeps the blocks that hold a matched thread, whole (see `SPEC.md`, "Views and grouping" › Match). A row of a kept block that does not match shows in muted color, as a context row. The "Needs you" pill shows the needs-you count as a badge, your-turn threads included. The badge shows only when above 0. The tooltip reads "N need you (M your turn)", and drops the part in parentheses when M is 0. It sits inside the item, so the item keeps its `data-state`. The match runs on the page. The backend tree does not change.

**Empty list.** With no thread in the tree, the list shows "No active threads". When the view matches no thread, it shows the `Inbox` icon and "No threads match ‹view›". Except on "All", it also shows a "Show all threads" button, which opens "All". While the view has a tweak, it shows a "Clear filter" button too, which drops the tweaks and keeps the view. A tweaked "All" shows "Clear filter" only.

**States of the page:**

- Before the first push: three row skeletons in one card.
- No visible thread: the text "No active threads."
- T3 down or token rejected: the banner as in `SPEC.md`, and `data-conn="down"` on the tree. The tree gets `filter: grayscale(1)` and no lowered opacity. The motion stops. The banner has `role="status"`.

### Project block

- All projects are in one `Card`, radius 12 px. A 1 px border separates two projects.
- Each project is a block with a header row of 32 px above its groups: handle, disclosure chevron, project icon, project name (13 px, semibold). The name stays on one line and truncates. The repository `owner/name` is the name tooltip.
- The project icon is the custom icon of the project, else its favicon file, as in T3. The monogram shows when the project has neither (and always in a Linear project header). The monogram and the project color come from the T3 Code rule: two letters on a 16 px rounded square, in the project color on a 14% wash of it. The color is one of 18 Tailwind hues, from a hash of the project name. The left edge keeps this color for every icon.
- The block has a 3 px left edge in the project color. In the tree layouts, the project color is never on a row, so color on a row still means status. Settled rows have the edge of the flat list.
- A closed project or tree group with 5 or more threads shows a count for each status section in the header row: the status icon and the number, in section order, with no empty section. Subthreads count. The tooltip and the `aria-label` give the same counts in words, for example "3 needs input, 1 plan ready". A closed project or tree group with fewer threads shows one status icon for each thread, in tree order. Closed PR stacks keep their stack header.
- Below the header: the groups, 4 px padding.

### Groups

- A thread row with an issue key shows the key as a chip, and the title loses its key prefix (the key and the separators after it: spaces, `·`, `:`, `-`). This holds in every group. A group of one issue key does not exist.
- "Reviews" has a muted header row (12 px, semibold) and does not fold. Its threads sit directly under it. Loose threads have no header row.
- A closed group shows one status icon for each thread.
- Nested launched threads indent 10 px for each level.

### Stack rail

The threads of one PR stack in one project sit together (tree rule 8). The page wraps them in one block with a dashed border.

- **Header.** A fold trigger (chevron and `Layers` icon, label "PR stack · N PRs"), then a metro line: the base in a `code` pill, then one stop for each PR from the bottom of the stack to the top. A stop reads "2 · #2102", links to the PR, and has a dashed border for a draft. The base shows only when T3 sends it. The header stays when the block is closed. The header shows the open stops from the bottom, up to 2 / 4 / 6 / 8 by header width (< 480, < 720, < 960 px, wider), then a muted `+M` pill (dashed border, 11 px mono, not a link) for the rest, with a tooltip that lists the hidden stops and the PRs not shown. Stops do not overlap and hover does not move them.
- **Body.** One row for each top-level thread of the stack, with the issue key as the row chip. The rows sit 12 px in, on a vertical line. A row with a stack position has a filled node with that position; other rows have a hollow node. Thread rows in the block have no stack chip.
- **Tally.** After a shown header stop that has branches, a muted label with a left border: `⑂3 ⧉2` (virtual and joined stack PRs under it, at any depth; a count of 0 is left out). The tooltip reads "3 virtual stack PRs, 2 joined stack PRs". The merged pile caption shows the tally of the merged stops.
- **Branch rail.** A virtual or joined stack shows under the row of its parent PR, 20 px in for each depth, so a nested stack sits one step further in. A 2 px elbow with a 10 px radius joins the first row of each chain to the column of its parent. The line of a virtual stack is dotted; the line of a joined stack is solid. A line that passes by on the left is muted. The node is the PR color with the place in the branch and sits at the row padding of `24 + 20 × depth` px at every width. Each node is a button with a tooltip: "Collapse <Issue key>", or "Collapse branch" when the rows of the chain share no key. A click folds the chain. The node of a chain with one row is a plain dot: no button, no tooltip.
- **Branch pile.** A branch fold gives one row: up to 4 stacked dots in the PR colors and the caption `⑂ N more`, or `⑂ TIB-4727 · N more` when all its rows share one Issue key, in the chain indent with the elbow of the chain. It sits at the fork, where the first row of the chain was. Nested chains stay and hang from it (they can be folded too). The label reads "Show N branch PRs on #<parent>". A click opens the branch fold.
- **Merged pile on a branch rail.** One "N merged" pile for each rail, in the column and with the elbow of that rail. The main rail has its own pile.
- **Held row.** A settled thread that stays on the rail (SPEC.md › "Virtual stacks" › Stack hold). The title is muted and the row has no Settled chip. On the main rail the node is at 50 % opacity over an opaque `bg-card` disc, so the line does not show through it; the line segments stay as they are. On a branch rail the node is a dashed hollow ring (12 px, `border-2 border-dashed border-muted-foreground bg-card`) with no number. The click of the node stays. A pile does not count held rows: its caption leaves out a count of 0 ("merged", "⑂ more", "⑂ TIB-4727"). A merged or more pile that holds only held rows does not show. "+N other threads" does not count held rows.
- **Pile motion.** A pile takes the place of its first row: that row turns into the pile, and the other rows of the pile collapse in place. A row or pile that leaves collapses, and its dots and lines are clipped while it moves. With reduced motion, nothing animates.
- **Color.** Stops, nodes and line segments take the color of their PR: `--status-failed-fg` when checks fail, the PR conflicts or a review asks for changes; `--status-done-fg` when approved; `--muted-foreground` for a draft; `--status-working-fg` otherwise. These tokens keep 4.5:1 contrast with the `--background` number text in both themes.
- **Fold marks.** Beside each pile in the rail body: "N needs input" and "N working" quiet chips (see `SPEC.md` › Row actions › Fold marks). The merged button in the header has none.
- **Fold.** The open or closed state is saved with the other folds.
- **Other threads.** In a section of the flat list, a row folds when it and all its subthreads are context rows. The header then has a dashed pill button, "+N other threads" (11 px, muted, `relative z-10`, 44 px high on a touch screen). It shows the folded rows, muted, and then reads "Hide N other threads". Its state is not saved. The rail numbers follow the shown rows.

### Thread row

One line when the title fits, `min-height: 36px`, radius 8 px, 13 px text with a 20 px line height.

```
[icon] [phrase + Wait] [KEY] Title ...............  [Input] [until] [stack] [#PR] [#PR] [+N] [age] [details]
 12px   needs-you rows  chip  flex, wraps            right group, gap 6px
```

| Part               | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Icon               | 12 px, in `--status-<name>`. A tooltip shows the raw T3 status.                                                                                                                                                                                                                                                                                                                                                                                         |
| Phrase             | Only on rows that wait on the user (`needs-input`, `plan-ready`, `your-turn`) and on `failed` rows. It sits beside the icon, 12 px, weight 500, in the status color, with no fixed column, and does not wrap. The Wait follows it in mono, `tabular-nums`: the time since `since`. `failed` rows and guest messages show the phrase only. Other rows show no text. This reverses `d602e6e` (#18), which removed the phrase column, for these rows only. |
| Key chip           | On a thread row with an issue key. Mono 11 px, muted, outline.                                                                                                                                                                                                                                                                                                                                                                                          |
| Title              | The link to T3. Weight 500; weight 650 when the status is `your-turn`. `--muted-foreground` when the status is `snoozed` or the thread is settled, and for a context row (a row in a section without its value, a settled row, or a row that does not match the view). It wraps and is never cut.                                                                                                                                                       |
| Branch chip        | `⑂ 1/2 on #102` for a virtual stack (dashed outline) or `⧉ 1/2 on #104` for a joined stack (solid outline). Mono 11 px, muted. The place "1/2" is left out when the thread has no PR in its branch. Shows on every rail.                                                                                                                                                                                                                                |
| "Input" chip       | Outline. Only when a request with `blocking: false` is pending.                                                                                                                                                                                                                                                                                                                                                                                         |
| "until" note       | "until Fri 10:42" in an outline chip, when `snoozedUntil` is in the future. It also shows on a `needs-input` row of a snoozed thread.                                                                                                                                                                                                                                                                                                                   |
| "Settled" chip     | Outline, muted. On the rows of the Settled list.                                                                                                                                                                                                                                                                                                                                                                                                        |
| Stack chip         | `.chip-stack`, the `Layers` icon and "2/4", or the icon alone when the thread created no PR in the stack, with the tooltip and accessible name "PR stack · 4 PRs · no PR from this thread". Not shown on rows in a stack block.                                                                                                                                                                                                                         |
| Label pill         | One pill, before the PR chips. Only when an open PR of the row has a Watched label. A `Badge` with the `Tag` icon and the initials of the first matching name (11 px), filled with the label color; black or white text by luminance. "+N" shows the other matching names. The tooltip lists each match as "name: #PR".                                                                                                                                 |
| PR chips           | The first two PRs, then a "+N" button that opens the details block.                                                                                                                                                                                                                                                                                                                                                                                     |
| Age                | Relative age of the **Last run** or block time (SPEC.md › "Row time"), mono 11 px, muted, `tabular-nums`. The tooltip shows "Last run" and the exact time.                                                                                                                                                                                                                                                                                              |
| Row actions button | Quiet icon button with `Ellipsis` before the end slot of the row. It shows its pressed look while its Row menu is open. The menu is a dropdown in a portal, with a border, `bg-popover` and `shadow-md` (see SPEC "Row actions"). The menu of a right-click has the same look, 4 px below its chip, or 2 px below the pointer on a row.                                                                                                                 |
| Settle item        | Row menu item with `CircleCheckBig`, or `Undo2` on a settled row, before Send message. It turns `text-destructive` after a failure.                                                                                                                                                                                                                                                                                                                     |
| Details button     | Quiet icon button with `ChevronRight` that turns 90° when open, `aria-expanded`, label "Details".                                                                                                                                                                                                                                                                                                                                                       |
| Handle             | Quiet icon button with `GripVertical`, the first item of the row. See "Drag to reorder".                                                                                                                                                                                                                                                                                                                                                                |

**PR chip.** "#2102" in mono 11 px, a link to the PR, with these marks:

| Mark                         | When                                    |
| ---------------------------- | --------------------------------------- |
| Dot, `--status-done`         | `checksState` is `passing`              |
| Dot, `--status-failed`       | `checksState` is `failing`              |
| Ring, `--status-needs-input` | `checksState` is `pending`              |
| `Check` icon                 | `reviewDecision` is `approved`          |
| `X` icon                     | `reviewDecision` is `changes-requested` |
| `TriangleAlert` icon         | `mergeability` is `conflicting`         |
| Dashed border                | `isDraft` is true                       |
| Blue text and border         | `state` is `open`, not draft            |
| Text in `--pr-merged`        | `state` is `merged`                     |
| Text struck through, muted   | `state` is `closed`                     |
| Comment pip                  | The PR has unanswered review comments   |
| Auto-merge mark              | Auto-merge is on for the PR             |

The Comment pip is an 8 px circle in `--status-needs-input` on the top-right corner of the chip. A 2 px ring in the page color cuts it from the chip border. On row hover the ring goes to 0 and the pip scales to 150% in 200 ms. With reduced motion, there is no transition. The tooltip has two lines: "#2102 · 2 unanswered review comments", then the reviewers as "name ×count", most comments first.

The Auto-merge mark is an outline `Zap` icon, 12 px (`size-3`), in `amber-500` with no fill, on the top-left corner of the chip. Its stroke is 1.75 and a halo of two 1 px shadows in the page color cuts it from the chip border. The mark takes no room and ignores the pointer. The chip link title ends with "auto-merge on".

The stack number chip in the stack rail header is the `Layers` icon (12 px) and the number, for example "87", in a pill. It shows the same mark when an open PR of the stack has auto-merge on, 3 px out from the top-left corner so the bolt sits on the round border. The chip title becomes "Copy stack number · auto-merge on for #2101, #2102". The first row of each joined stack on a rail shows the same chip before its branch chip, hidden below the `narrow` breakpoint, with no touch height so the row keeps its size.

A draft keeps the muted text. Blue is `--status-working-fg`, the open tone of the stack rail. Green stays for approved and passing marks. An absent value shows no mark. Each mark has a `title` with its meaning.

**Narrow screens.** The width tiers are named breakpoints in one `@theme` block in `src/page/index.css`: `wide` 992 px (view pills), `compact` 840 px (header only), `narrow` 720 px, `slim` 640 px, `tight` 560 px and `phone` 480 px. Classes use `max-<name>:` ("below that width") and `min-<name>:`; plain CSS uses `@variant max-narrow { … }`. Every surface uses these names. A new width goes in that block, never as a raw `max-[…px]:` or `@media (max-width: …)`. The page never scrolls sideways.

- **720 px and up:** the row is one line, and the title wraps to as many lines as it needs.
- **Below 720 px:** the row stays on one line. The title truncates to one line, and its full text is in the `title` tooltip. The Catch-up line stays under the title in the same column and truncates. The t3 project chip and the flat view's Project column show the icon only.
- **Below 640 px:** the status phrase hides. The wait time shows under the status icon in a `w-[30px]` cell, as with the status text setting off. The row shows one PR chip, and a `+N` button for the rest opens the details.
- **Below 560 px:** the age stamp hides.
- **Below 480 px (phone):** the row wraps. The title goes to its own full-width line under line 1 (`order-last basis-full pl-5`) and shows in full. Status, key chip, chips and actions stay on line 1. A Catch-up line follows the title, also with `pl-5`.
- **Map and stack head rows:** they fit one line at 480 px. The stack PR chain shortens below 720 px (see the group chrome list).
- **Touch:** 44 px targets come from `pointer-coarse:` only, at any width, so a narrow desktop window keeps compact rows.

Group chrome below 720 px takes tighter indent steps. All marks stay: the map dot, the rail lines and the dashed stack box. From 720 px up nothing changes.

- **Map group:** the head pads 24 px (`pl-6`) and its round dot sits at `left-0`. The member rail is 9 px in with 8 px to the row (`ml-[9px] pl-2`).
- **PR stack rail:** the member list has no extra pad (`pl-0`), and each member row and pile pads 20 px (`pl-5`).
- **Project group body:** `pl-1`. Thread child lists: `pl-1.5`. The review group keeps `pl-6`.
- **Details block:** `pl-[156px]` from 720 px up, `pl-7` below.
- **Stack PR chain:** the header shows up to 2 open PRs under 480 px, then a `+M` pill for the rest. The tooltip of `+M` lists the hidden PRs. Every PR still shows as a numbered rail row under the head. The tree and flat views are the same.

### Filter menu

A ghost `icon-sm` button with the `ListFilter` icon, after the view pills. Its label and tooltip are "Filter". A 6 px primary dot shows at its top right while the active view has a tweak, with the hidden text "Modified". It opens a `DropdownMenu` (`modal={false}`), `w-72`, aligned to the start.

- **Search.** An input "Add filter…" sits at the top. It keeps typed characters, also after the pointer moves focus to a row. It filters the facet rows by label. It also lists each value that matches as a row "Facet › value", with its tick and count. With no hit, the menu reads "No filter".
- **Facet rows.** One `DropdownMenuSub` row for each facet, in the order of `FACET_IDS`, each with its icon (`CircleDashed`, `Layers`, `ArrowDownToLine`, `GitPullRequest`, `CircleCheck`, `Eye`, `GitMerge`, `Box`, `Hexagon`, `Hash`, `MessagesSquare`, `Tag`). A row with a condition shows at its end the number of values, with "not " before it under "is not". Linear project shows only while the Linear key state is `ok`. Watched label shows only while the Settings hold one or more Watched labels. A facet that the view or a tweak holds shows in any case.
- **Value list.** A submenu, `w-64`. It has its own "Filter…" search, then an "is" and "is not" pair of `xs` buttons (`role="radio"`) for the whole facet. A switch flips the op of the condition. With no condition, it sets the op of the first tick. Each value is a row with a tick, its label and at the end the count "N threads" (12 px, muted). Under "is not", a selected value shows the `Ban` icon in `text-destructive` and struck text. A tick keeps the menu open.
- **Counts.** A count is the number of threads that the value would add: the unsettled threads that pass every condition except the one on this facet. A thread counts once for each value it holds.
- **No match.** A value with count 0 that is not selected hides. A row "Show N options with no matches" at the foot shows them, and then reads "Hide N options with no matches".
- **Menu open.** The first open in a page load asks the server for the Linear data, so that Linear project lists its projects.

### Chips

While the active view has a tweak, a row of chips shows between the header and the list. It wraps, with 6 px gaps and 12 px below. One chip shows for each tweak, in the order the user made them. At the end, `xs` buttons: a ghost "Discard" that drops all tweaks, "Save as new…" (a filled button on a built-in view, an outline button on a saved view) and, on a saved view only, a filled "Save" that writes the tweaks into the view. A chip is 28 px high, `rounded-md`, with a border, `bg-card` and 12 px text. Its parts are separated by dividers and each part has `hover:bg-accent`.

- **Facet the view does not hold.** `[icon Facet] [is | is not] [values] [×]`. The facet and the values open the value list. The op part flips the op, and in `text-destructive` it reads "is not". The values show up to two labels, then the first and "+N". × removes the condition.
- **Facet the view holds.** `[icon Facet: change] [×]`. The change says what the tweak shows or hides in plain words, for example "Snoozed shown" or "Idle hidden, Done shown". The text opens the value list. × gives back the condition of the view.
- **Same filter.** A change that gives the same threads as the view's own condition drops its tweak.

### Display popover

A ghost `icon-sm` button with the `SlidersHorizontal` icon, after fold all. Its label and tooltip are "Display". A 6 px primary dot shows at its top right when Group by is not None, Subgroup by is not Off or Ordering is not Manual. It opens a shadcn `Popover`, `w-80`, aligned to the end. The popover has three rows, each a label (14 px, muted) and a small `Select` (`w-40`):

- **Group by.** None, T3 project, Linear project, then the facets: Status, Stack, PR state, Checks, Review, Conflicts, Review thread and Watched label. Linear project is disabled unless the Linear key state is `ok`. Watched label shows only while the Settings hold one or more Watched labels, or while it is the saved choice. The choice is in `localStorage` under `thread-tree:group-by`. T3 project and Linear project show the tree. The other choices show the flat list.
- **Subgroup by.** It sits between Group by and Ordering. Items: Off, then each facet of Group by except the Group by facet. Watched label shows only while the Settings hold one or more Watched labels, or while it is the saved choice. The select is disabled with Group by None. The choice is in `localStorage` under `thread-tree:subgroup-by`. The page uses Off when Group by is None or has the same facet. When the user picks a Group by that equals the saved subgroup, or None, the page saves Off.
- **Ordering.** "Manual" and "Last updated". The choice is in `localStorage` under `thread-tree:sort`.

A footer, set apart by a top border, holds a ghost `xs` "Reset" button. It sets Group by to None, Subgroup by to Off and Ordering to Manual, and it is disabled when all three are at the default. A change runs through the same transition as a view switch.

"Last updated" sorts by the **Last run**, newest first (SPEC.md › "Row time"). A thread counts its counted subthreads. A group or PR stack counts its newest counted thread.

- Projects keep their order. Pins lead each list. A PR stack moves as one block and keeps its inner order. Subthreads keep their order. Ties keep the manual order.
- Drag is off: no row has a handle, and the empty handle space stays so rows line up. This holds in the flat list too.

### Flat view

Group by None or a facet shows the flat list. Fold all sits before the Display button. The flat list shows it only when it has a Lineage group or a Map label to fold. The page shows one card with one list. Drag works with "Manual" ordering and follows "Drag to reorder". In Needs input, Plan ready and Your turn, drag is off. The flat list has its own stored order (list key `flat`).

- **Thread row.** The status icon comes first. The Project column follows: the project icon and name (`w-32`, truncated). Under 720 px, only the icon shows. Then the issue key chip (a Linear link when set), then the teal `Eye` for a review thread (`text-review`), then the title. The Label pill, the PR chips, the Row menu and the details chevron stay as in the tree. The handle sits first, as in the tree. The row has a 3 px left edge in the project color. "Show project color on rows" hides it.
- **Subthreads.** They sit under the parent, indented, always open, in base order, with no Project column.
- **Stack block.** One block with the rail header and numbered rows. The header has the `Layers` icon with no chevron, then the Project column, then the stops. It is always open. Its left edge is solid, in the project color. "Show project color on rows" makes it dashed, as the rest of the border.
- **Section headers.** With Group by a facet, a fold button of 28 px with a chevron, as in a tree fold header: the label of the value (12 px, semibold, muted) and the count of matched rows, subthreads included, settled threads left out. A closed header adds the fold marks after the count, except under Group by status. The order is the order of the facet values (Watched label: the Settings order, then None). Empty sections are hidden. Idle, Snoozed and Done start closed.
- **Subsection headers.** With Subgroup by a facet, an open section holds one subsection header for each value of the subgroup facet. It has the same look as a section header, with one more indent step (`pl-6`). The units show under the subsections only. A section path key joins the keys of its parts with `/`, for example `status:working/checks:failing`. A section and a subsection fold by their own key in `thread-tree:sections`. A shut section shows no subsection headers. The flat Status subsections (`<section>/status:idle`) start open, because the default shut set names only the top-level Status keys. A unit shows in section S, subsection T only when one counted member has value S and value T. Its other members are context rows. A row drags only inside its subsection. A subsection of Needs input, Plan ready or Your turn sorts by Wait and has no drag.
- **A unit in several sections.** A unit shows in the section of each value that one of its counted members has. Its other members are context rows. The page pins and drags it by its unit id, so a pin shows in every section that shows the unit.
- **Motion.** One `Presence` holds headers and rows, so a row that changes section slides. Each header has a `view-transition-name`. A unit that shows twice is named once. A switch between a tree and the flat list cross-fades the headers, chevrons and fold buttons, and the Project column and key chips. The old and new snapshots keep their own size (`height: 100%; width: auto`), so a row does not stretch.

### Tree subsections

With Group by T3 project or Linear project and a Subgroup by, each innermost node holds subsections: a T3 project, a Linear milestone, or a top-level Linear group with no milestones (Reviews, No project). Loose top-level rows of the Linear tree stay outside. The header sits inside the node, below its own header. It has the look of a flat subsection header. Its fold key is the value key, for example `status:idle`, so one fold closes that value in every node. The same key also folds the flat top-level section of that value. The default shut set (`status:idle`, `status:snoozed`, `status:done`) closes the Status subsections of the tree.

- **Content.** A subsection holds a copy of its node with only the units that show there. The placement groups (a Reviews group, a stack key group) repeat in each subsection that holds one of their units, and drop when empty.
- **Count.** The count of a subsection is the matched rows of its units that are not context rows, settled threads left out. A shut subsection keeps its count and shows the fold marks of those rows, except under Subgroup by status.
- **Drag.** A row drags only inside its subsection list. The stored order of the node does not change. A waiting subsection (Needs input, Plan ready, Your turn) sorts the top-level items of its copy by Wait, pins first, and has no drag.
- **Find.** "Show in tree" opens the first subsection that shows the row.

### Settled list

With "Show settled threads" on, a card below the tree or flat list holds the Settled list. Its header reads "Settled" and the count (12 px, semibold, muted), with no fold. The rows are thread rows with the "Settled" chip, with no drag handle. While a page loads, five skeleton rows show after the rows, with `aria-busy` on the list.

### Drag to reorder

The user reorders projects, groups (a stack run is one block), Reviews, review groups and top-level threads. A list with fewer than two visible items has no handle. Subthreads and groups inside a stack rail have no handle. A drag stays inside the pinned part or the unpinned part of a list (SPEC.md › "Pins"). No drag crosses lists. The flat list is one list, or one list for each section when grouped; a row drags only inside its section, and all sections share one stored order. Needs input, Plan ready and Your turn have no drag.

- **Handle.** A quiet icon `Button` with the `GripVertical` icon, `cursor-grab`, label "Move <name>". It sits at the start of the row: before the status icon on a thread row, and before the chevron on a Lineage or Map header, before the chevron or icon on another group header, a stack rail label row and a project. It keeps its space, so nothing shifts on hover. A row with no handle keeps an empty space of the same size, so the status icons and titles line up.
- **Visibility.** The handle is hidden until the pointer is over its own row, or the handle has focus. It always shows on a touch screen. A hover on a parent does not show the handles of child rows.
- **Click.** A title link, a chevron and a chip are not handles. A click on a title still opens the thread.
- **Keyboard.** Tab reaches the handle. Space lifts the row, the arrow keys move it, Space drops it, Escape cancels.
- **Announcements.** "Picked up <name>. Position 2 of 5." while the user moves: "<name> is at position 3 of 5." On drop: "<name> dropped at position 3 of 5." On cancel: "Move canceled. <name> is back at position 2 of 5."
- **Swap point.** A row moves when the leading edge of the dragged row enters it by 12 px, or by half its height when it is lower than 24 px. A tall row thus moves as early as a short one. A row that is behind the center of the dragged row does not move, so a swap does not bounce back.
- **Motion.** Rows slide to make room. With reduced motion, the slide does not run.
- **Drag layer.** The dragged item has the card background and the page radius.

### Details block

The details button opens a block below the row, inside the same list item, indented to the title. It is a `Collapsible`. The page keeps the ids of open blocks in one Set outside the pushed tree, in memory only.

The block is a two-column list of label and value, 12 px. It shows a line only when the value is present. Paths, branches and ids of models are in mono.

| Line         | Value                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status       | The status icon tooltip text: "Approval 12m · approval".                                                                                                      |
| Request      | The raw request kind and its age: "command · 3m".                                                                                                             |
| Error        | `lastErrorClass`, `lastErrorCode`, then `lastError` as plain text.                                                                                            |
| Last message | The end of the newest complete assistant message, in a scroll box. It loads when the block opens.                                                             |
| Limit        | "resets 14:00" from `usageLimitResetAt` or `limitRecovery.resetAt`, and "auto-resume" when `limitRecovery.autoResume` is true.                                |
| Run          | "Stop requested" when `latestRunStopRequested` is true.                                                                                                       |
| Model        | `modelSelection.model`, and "plan mode" when `interactionMode` is `plan`.                                                                                     |
| Branch       | `branch`.                                                                                                                                                     |
| Worktree     | `worktreePath`, with the home folder as `~`. On Windows: `~\…`, and the home folder matches with case ignored.                                                |
| Launched by  | The title of the spawner, as a link to that thread in T3. Only when the thread has a spawner and does not nest under it.                                      |
| Origin       | "Fork of `<title>`" from `forkedFrom` when the source thread is known, "Delegated from `<title>`" from `delegatedFrom`, or "via `<label>`" from `linkOrigin`. |
| Started by   | `createdBy` and `creationSource`: "agent via mcp".                                                                                                            |
| Age          | The row age tooltip text, with the full time: "Last run 29/11/2026, 10:00:00". Only when the row shows an age.                                                |
| Updated      | Relative age of `updatedAt`.                                                                                                                                  |
| Last run     | Relative age of the **Last run** of the thread.                                                                                                               |
| Created      | Relative age of `createdAt`.                                                                                                                                  |
| Goal         | `goal.objective` and `goal.status`.                                                                                                                           |
| Tags         | `tags` as plain text. "Pinned in T3" when `pinnedAt` is set.                                                                                                  |
| PRs          | One line for each PR, all PRs of the row: number, title, state, checks, review, "+212 -40 · 9 files".                                                         |

### Catch-up row line

A thread row with a Catch-up has a line under the title. The title keeps its place, and the line sits in the same column. The line has `text-xs`, `leading-[18px]` and `--muted-foreground`, and it truncates to one line. Below 480 px, the line follows the title on its own line with `pl-5` (see "Narrow screens").

- **Ask:** the `did` text, "Asks:" in semibold in the status color, the ask in `--foreground`, then each option as an outline chip (`Badge size="chip"`, `h-[18px]`).
- **Loading:** a skeleton bar, `h-3 w-56`. It does not pulse with reduced motion.
- **No clear ask or failed call:** a dashed tag (`text-[10px]`, uppercase, `border-dashed`, no status color), then the first line of the raw question in italic and quotes.
- **Tooltip:** the line shows the last message of the thread. Like the "Updated" tooltip of the row, it does not open on touch.
- **No Catch-up:** one line, as before.

### Triage card

The card sits at the top of the list, inside the list scroller, before the tree. It is `sticky top-0 z-30 mb-3` on the page background, so it stays over the project headers. It has `rounded-lg border bg-card p-3 shadow-sm`.

- **Head row:** the status icon, the status title in the status color and semibold, the phrase, the Wait in the status color, then "N of M" (and "+K new" in the needs-input color) and a close button on the right.
- **Title:** a link, semibold, with the issue key in mono before it.
- **Catch-up:** as in the row line, without the options. A skeleton shows while it runs.
- **Chips:** outline `xs` buttons. Their number key is a key hint.
- **Reply:** a textarea with the Send button at its end.
- **Action row:** ghost `xs` buttons. Their keys are key hints: they show only while the user holds Alt/Option (Ctrl on Windows). "Skip" sits at the end.
- **Next line:** one truncated line under a top border.
- **End:** a centered check icon, "Nothing waits", the counts, and the buttons.
- **Below 720 px (`max-narrow:`):** the card is a bottom drawer (shadcn `Drawer`, vaul), not a sticky card. It floats `inset-x-2 bottom-2`, with `rounded-xl border bg-card` and a soft upward shadow. A grab handle sits at the top. It is non-modal: no overlay, no focus trap, and the tree still scrolls and takes clicks. From 720 px up the card stays as above.
- **Drawer height:** as tall as the card, at most `60dvh`; the content scrolls inside. The reply box and the actions always show. No snap points.
- **Fold:** a swipe down, a click on the handle or the `ChevronUp` button folds the drawer to a one-line strip: the status icon, the key and title (truncated, a button that unfolds), `pos/total`, `ChevronDown`, a Skip arrow and close. The End card folds to "Nothing waits". `r` unfolds the drawer and focuses the reply. The folded card stays mounted, so the draft and the keys stay. A swipe never closes Triage; close stays the X button, `Esc` and `t`.
- **Compact card in the drawer:** `gap-1.5`, the phrase truncates, "N of M" becomes `N/M`, the title clamps to 2 lines. The reply box is 1 row and grows; Send is an icon button (`size="icon"`, label "Send") on the same line. Settle, Snooze, Open in T3 and "Show last message" are ghost `icon-xs` buttons with a tooltip and an aria-label; their key hints stay. Skip keeps its text. The run card keeps its layout. No card shows the "Next:" line.
- **Revealed row:** the list scroller gets `padding-bottom` and `scroll-padding-bottom` equal to the drawer height + 12 px, kept current with a `ResizeObserver`, so the row the card shows lands above the drawer.
- **Keys:** vaul gives the drawer `role=dialog`. The drawer has `data-triage-drawer`, and the Triage keys and the page keys do not pause for it.
- **Phone:** the same drawer. On a coarse pointer, its icon buttons have a 44 px target.

### Up next second line

A row of the Up next window with a Catch-up has a second line under the top line. The top line stays 28 px. The second line has `pl-[20px]`, `text-[11px]` and `--muted-foreground`, and it truncates to one line.

- **Ask:** "Asks: <ask>", with the options as "A or B?". With no ask, what the thread did.
- **Loading:** a skeleton bar, `h-2.5 w-40`.
- **No clear ask or failed call:** a dashed tag, "No clear ask" or "Catch-up failed" (`text-[10px]`, uppercase, `border-dashed`, no status color), then the raw question in italic and quotes. With no raw question, what the thread did, else the thread title.
- **No Catch-up:** one line, as before.

### PR graph

The modal of SPEC.md › "PR graph". Variant A of the prototype of map `map-pr-graph` (ticket 05), with the scope picker and the bands of variant A of map `user-pr-graph` (ticket 02).

- **Group head button.** Quiet icon button, lucide `GitBranch`, the size of the group fold, after the count. Tooltip "PR graph". When it shows: SPEC.md › "PR graph" › Where it opens.
- **Top bar button.** Ghost icon button, lucide `GitBranch`, the size of the Settings button, before it. Tooltip "PR graph (G)".
- **Header.** The title with a 16 px `GitBranch` icon and "PR graph" in `text-lg`. Then the scope picker, a shadcn Combobox (`Popover` and `Command`) with a small outline trigger, `w-56`, that opens below the trigger with a search field. Then, at All, the graph sort as a small `Select` that opens below its trigger. A spacer, then the outline Refresh button. The row wraps on a phone.
- **Scope picker list.** "All projects", a separator, the "Projects" group, a separator, the "Groups" group. A group heading has a 14 px icon: lucide `FolderGit2` for Projects, lucide `Network` for Groups. A project item: `ProjectIcon`, the name, then "· N" in `--muted-foreground`. A map item: lucide `Map` in amber, then the map name. A lineage item: lucide `Network` in `--muted-foreground`, then the root title.
- **Band.** A `<section>` with a dashed bottom border; the last band has none. The label is `sticky top-0 left-0`, `w-fit`, `rounded-br-md`, `bg-background/85` with a backdrop blur, `px-4 pt-3 pb-1`, 12 px text: the `ProjectIcon` and the name in `font-semibold`, the repo in mono `--muted-foreground`, then "root `<branch>` · N PRs · M open · K anomalies" in `--muted-foreground`, the branch in mono.
- **Dialog.** The app `Dialog`, `max-w-[1200px]`, at most 860 px high, with a 1rem margin. On a phone it takes the full width minus 2rem.
- **Graph box.** It hides its scrollbars. The cursor is `grab`, and `grabbing` while a drag pans. The background is two soft gradients on `--background`: `--primary` at 10% from the top left and `--status-plan` at 6% from the bottom right.
- **Edges.** An SVG layer under the nodes, never a `<canvas>`. gh stack: `--primary`, solid. Plain base: `--status-needs-input`, dashed. Base root: `--muted-foreground`, solid. Closed or merged child: `--border`.
- **Node card.** 210 × 92 px, `bg-card`, `shadow-md`, radius 8 px, four lines with `justify-between`, 11 px text, the branch in mono. A draft or an outside stack mate has a dashed border. A closed or merged node has 55% opacity. A foreign base is a small dashed pill with the branch in mono.
- **State tones.** Open: `--status-done-fg`. Draft: `--muted-foreground`. Merged: `--pr-merged`. Closed, "conflicts" and "no thread": `--destructive`.
- **`!` badge.** A 16 px round badge, `--destructive` on white text, at the end of line 1. Its tooltip shows on hover and while its card has focus.
- **Focused card.** A 2 px `--ring` ring. With the key hints on, a hint chip floats over its top right corner, as on a thread row.
- **"review" mark.** A chip on line 1: lucide `Eye` 12 px and "review", 10 px sans text, `--status-plan` on `--status-plan` at 15%, radius 4 px.
- **Pile.** Up to 4 cards offset by 5 px, the lower ones at 75% brightness with a `--pr-merged` border at 40%. A "N merged" caption sits on the bottom right corner, in `--pr-merged`. On hover, or with a card of the pile in focus, the cards fan out in stack order, with a 2 px `--pr-merged` ring at 60%, a soft dark halo and a backdrop blur. With reduced motion, nothing animates.
- **Focus dim.** The cards and edges of other lanes go to 25% opacity.
- **Lists.** A fold under the graph, closed at first, with the counts in its button. Open, two columns, each with its own scroll, together at most 30% of the dialog height. One column on a phone. 12 px text, `#N` as a link button. At All, the line "N threads with no PR. Pick a project to list them." is 12 px `--muted-foreground`.
- **Themes.** Only theme tokens, so light and dark both work.

### Key list

The `?` dialog of SPEC.md › UI › Key list. Variant A of the prototype of map `keyboard-navigation` (ticket 06).

- **Dialog.** The app `Dialog`, `sm:max-w-3xl`, at most 90dvh high, and it scrolls when the groups do not fit. At 720 px and below it is full screen with no radius and no border, as Find is.
- **Header.** The default `DialogTitle` "Keys" and `DialogDescription` "Every key, by place. Where you are comes first.", with no class overrides.
- **Groups.** CSS columns: 1, 2 at `sm`, 3 at `lg`, with a 12 px gap. A group does not break across columns. Each group is a `<section>` with 8 px padding and a 12 px `font-semibold` heading, then a `dl` in two columns: the key caps (`Kbd` size `sm`, one cap for each space-separated key) and the action in 12 px `--muted-foreground`. Rows are dense (2 px row gap), so all eight groups fit at 1280×800 with no scroll.
- **Here.** The group of the current place comes first, on `--accent` at 60% with a 1 px `--ring` ring at 30%, radius 6 px. A `Badge` "Here" of size `chip` follows its heading.
- **Themes.** Only theme tokens, so light and dark both work.

### Typography and focus

- Sans: `Inter` when installed, else `system-ui`. Mono: `ui-monospace, "SF Mono", Menlo`.
- Sizes: page title 15 px; project name 14 px; row title 13 px; phrase, group headers and details 12 px; chips use the `text-meta` token (11 px); age 11 px. The Catch-up ask line keeps `h-[18px]`; its option chips have the 6 px chip radius.
- Radius: card 12 px, row 8 px, chip 6 px, toolbar button 2 px.
- Keep the nested `<ul>` lists. Do not add ARIA tree roles.
- Each link and button shows a 2 px `--ring` focus ring with a 2 px gap. A tooltip is never the only source of a label.

## Components

| Page part                                            | shadcn component               | State     |
| ---------------------------------------------------- | ------------------------------ | --------- |
| Project card                                         | `Card`                         | Add       |
| Project and group disclosure, details block          | `Collapsible`                  | Installed |
| Details button, "+N" button                          | `Button`                       | Add       |
| PR graph modal                                       | `Dialog`                       | Installed |
| View pills                                           | `ToggleGroup`, `type="single"` | Add       |
| Theme choice                                         | `Select`                       | Add       |
| First load                                           | `Skeleton`                     | Add       |
| "show settled"                                       | `Switch`, `Label`              | Installed |
| Workflow settings form                               | `Input`, `Textarea`, `Switch`  | Installed |
| Summary chips, key chip, stack chip, PR chips, notes | `Badge`                        | Installed |
| Raw status, exact time                               | `Tooltip`                      | Installed |
| Banner                                               | `Alert`                        | Installed |
| Key cap (Keys legend, key hints)                     | `Kbd`                          | Installed |
| Triage card below 720 px                             | `Drawer`                       | Installed |

Add components with the shadcn CLI. Status icons, washes, edges and the stack rail are plain Tailwind classes and the CSS in this spec.

**Key hints.** The header hints are `v` on the active pill or the view picker, `f` on Filter, `D` on Display, and `⌘S` and `⌘⇧S` on Save and Save as new. A key hint is a small, muted `Kbd` in the `sm` size: `h-4 min-w-4`, 10 px text, `text-muted-foreground`. It floats over the corner of its control, with a 1 px border, the popover background and a small shadow. The row pill uses the same border, background and shadow. The Find bar and the legend bar use the Find bar look instead: `bg-popover/95`, `shadow-md` and a backdrop blur. A hint takes no space. Every key cap is mono. The rules are in [SPEC.md](SPEC.md) › UI › Key hints.

## Windows signals

- **Taskbar badge.** An amber `#f59e0b` circle that fills a 32×32 px canvas. The count is `#141c1a` text in `Segoe UI`, weight 600: 26 px for one digit, 21 px for `9+`, so that it stays readable when Windows shows it at 16 px. These are the colors of the dot on the tab icon.
- **Tray icon.** The app icon with no empty margin, with 16, 20, 24 and 32 px frames. The dot variant adds the amber dot with a `#141c1a` ring at the top right, as on the tab icon.

## Data

All new stream fields are optional or nullable in the T3 shell schema (`OrchestrationV2ThreadShell` in `packages/contracts/src/orchestrationV2.ts` of T3 Code). Decode each one leniently: an absent value is null, not zero or false.

### New fields to decode from the stream

| For          | Thread fields                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status       | `activityRunStatus`, `blockedOnThreadWait`, `pendingBackgroundTasks` (`kind`, `awaited`, `needsUserAction`), `pendingRuntimeRequest.createdAt`, `pendingRuntimeRequest.blocking`, `pendingGuestMessageCount`, `hasActionableProposedPlan`, `interactionMode`, `latestRunCompletedAt`, `lastVisitedAt`                                                                                                                                                                                                                 |
| Elapsed time | `activityRunStartedAt`, `latestRunStartedAt`                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| PR marks     | `pullRequests[].snapshot`: `isDraft`, `checksState`, `reviewDecision`, `mergeability`                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Stack rail   | `pullRequests[].stack.base`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Details      | The newest complete assistant message (loaded when the block opens), `lastError`, `lastErrorClass`, `lastErrorCode`, `usageLimitResetAt`, `limitRecovery.resetAt`, `limitRecovery.autoResume`, `latestRunStopRequested`, `modelSelection.model`, `branch`, `worktreePath`, `forkedFrom`, `delegatedFrom.title`, `linkOrigin.label`, `createdBy`, `creationSource`, `createdAt`, `goal.objective`, `goal.status`, `tags`, `pinnedAt`, and `pullRequests[].snapshot`: `title`, `additions`, `deletions`, `changedFiles` |
| Project card | `repositoryIdentity.owner` and `repositoryIdentity.name` of the project                                                                                                                                                                                                                                                                                                                                                                                                                                               |

### Tree type

`src/shared/tree.ts` changes to this shape. Times are ISO strings; the page formats them.

```ts
export type Status =
  | "needs-input"
  | "working"
  | "starting"
  | "blocked"
  | "plan-ready"
  | "your-turn"
  | "done"
  | "failed"
  | "interrupted"
  | "snoozed"
  | "idle";

export type Label = { name: string; color: string | null };

export type PrNode = {
  n: number;
  url: string;
  state: string;
  draft: boolean;
  checks: "passing" | "failing" | "pending" | null;
  review: "approved" | "changes-requested" | "review-required" | null;
  conflicting: boolean;
  title: string | null;
  additions: number | null;
  deletions: number | null;
  changedFiles: number | null;
  /** Only the labels the connection watches. */
  labels: Label[];
};

export type Detail = {
  request: string | null;
  error: { class: string | null; code: string | null; text: string | null } | null;
  limitResetAt: string | null;
  autoResume: boolean;
  stopRequested: boolean;
  model: string | null;
  planMode: boolean;
  branch: string | null;
  worktreePath: string | null;
  launchedBy: { title: string; href: string } | null;
  origin: string | null;
  startedBy: string | null;
  createdAt: string | null;
  goal: { objective: string; status: string } | null;
  tags: string[];
  pinned: boolean;
};

/** The Linear project and milestone of one issue. Null means the issue has none. */
export type LinearIssue = {
  project: { id: string; name: string; url: string } | null;
  milestone: { id: string; name: string; targetDate: string | null } | null;
};

export type ThreadNode = {
  id: string;
  href: string;
  title: string;
  /** The issue key of the title, for the row chip. */
  key: string | null;
  /** Linear data of `key`. Null with no key, no answer yet, or no `linear=1`. */
  linear: LinearIssue | null;
  status: Status;
  phrase: string;
  /** Start of the elapsed time in the phrase. */
  since: string | null;
  /** Raw T3 status, for the icon tooltip. */
  raw: string;
  updatedAt: string;
  /** Newest of the working run start, the latest run start and the latest run end. Not `updatedAt`, which ticks while a thread works. */
  lastRun: string | null;
  settled: boolean;
  /** A request with `blocking: false` is pending. */
  input: boolean;
  snoozedUntil: string | null;
  stack: { pos: number | null; total: number } | null;
  prs: PrNode[];
  detail: Detail;
  children: ThreadNode[];
};

export type Group = {
  id: string;
  label: string;
  /** Project groups only: `owner/name`. */
  repo?: string;
  /** Groups in a PR stack. Adjacent groups with the same `id` share one rail. */
  stack?: { id: string; total: number; base: string | null };
  groups: Group[];
  threads: ThreadNode[];
};
```

`Conn` does not change. `Tree` gains `linearKey: "ok" | "no-key" | "rejected"`, the state of the Linear API key. No new push is necessary: the page computes elapsed time, age, the fold, the filter and the summary from the tree.

## Checks for each build key

- `bun test` and `bun run typecheck` pass.
- `bun run demo` in light and dark mode, at 1400 px and at 390 px wide. `scripts/demo.ts` has a thread for each status that the key draws.
- Keyboard: Tab reaches each link and button, and the focus ring is visible.
- Drag at each level (project, group, stack rail, review group, thread), by pointer and by keyboard. The order holds after a reload.
- Reduced motion: no animation runs.
- `PUSH=1 bun run demo` shows each change transition.
- A thread with absent optional fields shows no empty line, chip or mark.
- Triage card: it is sticky over the project headers from 720 px up, it is a bottom drawer below 720 px, and it shows the same in light and dark mode.
