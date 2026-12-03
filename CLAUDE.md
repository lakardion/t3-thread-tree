# CLAUDE.md

## Screenshots in PRs

When a PR changes what the user sees, add screenshots to the PR body that show the change.

- Show the changed part of the page in each screenshot.
- If a screenshot shows more than the changed part (for example, the full page), mark the change with arrows or rectangles.

## Prototypes

When you prototype more than one variant, put all variants in one app run, behind the harness in `src/page/prototype/`. This rule overrides the `prototype` skill where they differ.

- Each model writes its variants in `src/page/prototype/<model>.tsx` and registers them in `variants.ts`. All models share one branch and one run. Never start a separate instance per variant or per model.
- Mount `<PrototypeSlot>` where the variant UI goes. Do not write a new switcher.
- When the variants are ready, start one `bun start` and keep it running. Give the user one link per variant: `http://localhost:4773/?variant=<key>`. Screenshots are optional and never replace the links.
- When the prototype is done, keep the harness on main. Remove only the variant files and the `<PrototypeSlot>` calls. They stay on the `prototype/<slug>` branch.

## Planning docs and wayfinder maps

Wayfinder maps, research and issue notes for this repo live in the wiki, not in the repo. Read `~/repos/wiki/AGENTS.md` first.

- **Maps:** `~/repos/wiki/t3-thread-tree/issues/<map>/` (`map.md`, `tickets/`, `research/`, `assets/`). The tracker rules are in `~/repos/wiki/t3-thread-tree/wayfinder-tracker.md`.
- **Index:** `~/repos/wiki/t3-thread-tree/INDEX.md` lists every map and doc.
- **No wiki:** if `~/repos/wiki` does not exist, use the local-markdown tracker in `.wayfinder/` at the repo root.
- `SPEC.md`, `DESIGN-SPEC.md` and `GLOSSARY.md` stay in the repo. Update them in the same change as the code.
