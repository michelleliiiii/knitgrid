# KnitGrid

A web app (PWA) for designing colorwork knitting charts, especially double
knitting, and tracking progress while knitting from them.

## Status

- Phase 0 (touch spike): done. See [spike/README.md](spike/README.md).
- Phase 1 (foundation): done (iPhone test passed).
- Phase 2 (chart editor): steps 2.1–2.2 done; step 2.3 (new chart wizard) in testing.

Live app (after the first deploy): https://michelleliiiii.github.io/knitgrid/

## Setup

All tools are installed in the conda environment `knit`, never in `base`.
See [docs/SETUP.md](docs/SETUP.md).

## Commands

Run inside `knitgrid/` with `knit` active:

| Command | What it does |
|---|---|
| `npm install` | Install packages into `knitgrid/node_modules` |
| `npm run dev` | Dev server at http://localhost:5173 |
| `npm run build` | Type-check and build the app into `dist/` |
| `npm run preview` | Serve the built app at http://localhost:4173 (offline support works here) |
| `npm run check` | Typecheck, lint and unit tests |
| `npm test` | Unit tests only |

## Code layout (plan §4.3)

```
src/core/      pure TypeScript logic, no React/DOM/IndexedDB (enforced by lint)
src/storage/   IndexedDB, backup zip (from step 1.4)
src/state/     app stores (from step 1.4)
src/ui/        React screens; theme tokens in ui/theme/tokens.css
src/i18n/      en and zh-CN strings, one JSON file per namespace
src/pwa/       service-worker registration and update banner
tests/         Vitest tests, mirroring src/
scripts/       make-icons.mjs regenerates the icons in public/
```
