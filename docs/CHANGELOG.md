# Changelog

## Phase 1: foundation (in progress)

### Step 1.1: app scaffold (in testing)

- Vite 8 + React 19 + TypeScript 6 (strict) project, Vitest, ESLint.
  TypeScript stays on 6.0 because typescript-eslint does not support 7 yet.
- Folder layout from plan §4.3. Lint rules enforce the layers: `src/core`
  cannot import React, the DOM, IndexedDB or higher layers (plan §4.1, §4.4).
- Theme tokens for light and dark (DM-01); the dark set follows the system
  for now, the theme switch comes in Phase 6.
- i18n with i18next: namespaces common, library, design, knit, settings;
  language picked from the browser; key-parity test (I18N-01, -02, -04, -05).
  Chinese strings are drafts for review in Phase 6 (I18N-06).
- App shell: Library, Design, Knit, Settings tabs. Bottom tab bar on phones,
  left sidebar at 720 px and wider (plan §7.1, §7.2). Safe-area insets, no
  page bounce, no text selection or long-press callout on app chrome.
- PWA: manifest, icons, service worker with offline caching; a banner offers
  updates instead of reloading by itself (D-01).
- GitHub Pages deploy workflow (typecheck, lint, tests, build under /knitgrid/).

## Phase 0: touch spike (done)

- `spike/index.html`: rectangular-cell canvas (15x15, 45x45, 170x800),
  one-finger paint, two-finger pan and pinch zoom, palette with locked
  background, custom colors, eraser, undo and redo, two-tone guide lines.
- Setup notes for the `knit` conda environment.
- App name changed from the working name "DK Editor" to **KnitGrid**.
- iPhone result: all checks passed; 56 to 61 fps while zooming and panning
  170 x 800, slowest frame 28 ms, draw 1.0 ms.
