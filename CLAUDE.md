# CLAUDE.md

## Screenshots in PRs

When a PR changes what the user sees, add screenshots to the PR body that show the change.

- Show the changed part of the page in each screenshot.
- If a screenshot shows more than the changed part (for example, the full page), mark the change with arrows or rectangles.

## Planning docs and wayfinder maps

Wayfinder maps, research and issue notes for this repo live in the wiki, not in the repo. Read `~/repos/wiki/AGENTS.md` first.

- **Maps:** `~/repos/wiki/t3-thread-tree/issues/<map>/` (`map.md`, `tickets/`, `research/`, `assets/`). The tracker rules are in `~/repos/wiki/t3-thread-tree/wayfinder-tracker.md`.
- **Index:** `~/repos/wiki/t3-thread-tree/INDEX.md` lists every map and doc.
- **No wiki:** if `~/repos/wiki` does not exist, use the local-markdown tracker in `.wayfinder/` at the repo root.
- `SPEC.md`, `DESIGN-SPEC.md` and `GLOSSARY.md` stay in the repo. Update them in the same change as the code.
