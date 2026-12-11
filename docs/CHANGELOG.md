# Changelog

## Phase 5: extras (in progress)

### Owner's seventh review (2026-12-11)

- **Reverse colors** (ED-09) now also moves the background to the other color, so the
  reversed chart looks like the back side.
- **"Leave site?" warning removed** (it never showed for the owner; browsers cannot show
  a custom dialog on exit). The reminder banner stays. Core `hasUnbackedChanges` became
  `changedSinceBackup` (used by the automatic backup).
- **Folder navigation** (LIB-05, Design and Knit): search and sort at the top, then a bar
  that stays at the top while scrolling: large "‹ Folder above" and the folder name as a
  big title on the phone, the clickable path "Charts › A › B" on wide screens. Each
  folder is a browser history step (`#/design?folder=<id>`), so browser/Android/mouse
  back and Safari's edge swipe go up one folder. Swiping the list to the right goes back
  (`ui/components/useSwipeBack.ts`). Tapping the Design/Knit tab you are on goes to the
  main list. Switching tabs or closing a chart/project returns to the folder. The Knit
  list gained search and sort (last opened / name).
- **Backup folder on a computer** (Chrome/Edge, File System Access API): Settings → Backup
  → "Backup folder on this computer": choose a folder; Back up everything saves there.
  **Back up automatically**: a minute after each change and when the page is hidden, a
  full backup `knitgrid-auto-YYYYMMDD-HHMM.zip` is written (counts as a backup); the
  newest 10 automatic files are kept, hand-made backups are never deleted. The folder
  handle is kept in a new Dexie version 4 table `device` (this device only, not in
  backups, kept by Delete all data). Safari, Firefox, iPhone, Android: no change.
- **Flat double knitting:** on even (wrong-side) rows the unit strip shows the colors as
  seen from the back (reversed), with the note "Wrong-side row…"; the chart stays as drawn.
- **Double-sided projects:** New project → "Double-sided (two charts)": a front chart and
  a back chart (drawn as seen from the back; same size, no missing stitches), optionally
  **Reverse the back chart's colors** (only for a DK chart or one with exactly two
  colors). The back is mirrored and merged column by column into a chart twice as wide
  that is knitted as is (flat rows not reversed). Tracker: Front / Together / Back switch;
  the unit strip shows stitch pairs as two-color swatches (AB, BA, AA, BB) with counts;
  a unit is unitSize pairs. Update chart re-reads both charts. KnitProject optional
  `sides` (no schema bump; in backups and the fingerprint).

### Owner's sixth review (2026-12-09)

- **Reverse colors** for double knitting (ED-09 "swap", core already had it): Transform
  tool, one undo step; every stitch takes the other color.
- **Clear chart** (ED-13) moved from Transform to the Pen options (still asks first).
- **Messages inside dialogs:** a color that is already in the palette (Add/Edit color, and
  the New chart colors step) is now said inside the open sheet, and Save is disabled.
  Every toast shown while a dialog is open is put inside that dialog, so it is no longer
  hidden behind it.
- **Insert → Chart:** "Add chart…" has a search by name; the banner has **Delete** for the
  chosen inserted chart (one undo step).
- **New chart everywhere:** the New chart button is also inside folders, and the chart is
  made in the open folder. New chart first asks: **Blank chart** or **From a pixel-art
  picture** (the separate Import pixel art button is gone).
- **Closing the browser page** with changes made after the last backup asks first
  (BKP-04, `hasUnbackedChanges`). Browsers show their own "Leave site?" text; iPhone
  Safari and Home Screen apps never ask (the reminder banner still works there).
  527 tests.

### Owner's fifth review (2026-12-06)

- **Recently deleted** (Settings): deleted charts, projects, yarns and gauges go to a bin
  for 7 days (Dexie version 3 adds the `trash` table; no data-shape change, not in
  backups, cleared by Delete all data). Restore, Delete now, Empty. Restoring a yarn or
  gauge links it again to the chart colors, gauges and projects that used it, where the
  color or numbers are unchanged; links to folders, yarns or gauges deleted since are
  dropped. Expired entries are purged at start-up; their images then go with the unused
  image clean-up. Delete still asks first; the text names the bin.
- **Default gauge in New chart and Import pixel art:** when every yarn chosen for the
  colors leads to the same gauge (same stitches, rows, needle; gauges of the chart's kind
  preferred), the Gauge step starts with it selected and says why; the user can change it
  (`suggestGauge` in core/gauge/choice.ts).
- **Saving files on a computer:** backups and PNG pictures download straight away; the
  Share sheet is used only on iPhone, iPad and Android. Desktop browsers that support
  sharing (e.g. Edge/Chrome on Windows) showed nothing and the backup was never saved.
  523 tests.

### Owner's fourth review (2026-12-06)

- **Folders inside folders** (LIB-05), up to 10 levels, in Design and in Knit.
  `Folder.parentId` is optional (no schema bump). Names must differ only among folders
  next to each other. Folder ⋯ → Move to folder… shows a tree; folders that cannot be
  chosen are greyed with the reason (into itself, more than 10 levels, name used there).
  "+ New folder" works inside a folder; at level 10 a note says it is the last level.
  Deleting a folder moves its charts/projects and folders up one level. Back goes to
  the folder above. Search results say where a chart is ("In folder Hats › Winter").
  Import: folders are taken parents first; a folder merges only with the same name under
  the same parent; renames clash only with siblings. Exporting selected charts also takes
  the folders above them. A missing parent or a loop (bad data) shows the folder at the top.
- **Multiple selection** in the chart list (Design) and the project list (Knit): Select →
  tap rows → Move… / Delete / Done (with a confirmation for Delete).
- **Delete** in chart settings (editor gear) and in project settings, with a confirmation;
  the chart or project is saved and closed first, then deleted.
- **Finished project notes** are shown at the top of the tracker (tap to edit in settings).
- **Auto-advance removed** (KNT-09 setting): ticking the last unit no longer moves on;
  `AppSettings.autoAdvance` stays in the data, unused.
- **Pixel-art import:** width, height and the number of colors start empty; the user types
  them (Next stays off until they are valid). "Use the detected size" is still offered.
  511 tests.

### Owner's third review (2026-12-06)

- Design: inside a folder the New chart / Import pixel art buttons are hidden.
- Tracker: the stitch counter is labelled "Stitches".
- **Project folders** in Knit, like the chart folders in Design (separate lists): folders
  first, then projects in no folder; in every list the finished projects are at the
  bottom. Project ⋯ → Move to folder…. `Folder.scope` ('project'; absent = chart folder)
  and `KnitProject.folderId` are optional (no schema bump); folder name checks, import
  renames and fingerprints are per list.
- **Yarns with several colors — SCHEMA_VERSION 2.** `Yarn.colors: {id, hex, name?}[]`
  replaces colorHex / colorName; `PaletteColor.yarnColorId` and
  `KnitProject.yarnColorIds` link to one color. Migration 1 → 2 (core
  `MIGRATIONS[1]`; the old color becomes the only color with id = yarn id) runs on
  backups and, through Dexie version 2, on the data stored in the browser. Every color
  picker (new chart, palette, pixel-art import, new project) lists each color as
  "Yarn · Color"; statistics and PNG use the same label. Removing a color in use asks
  first; charts keep the hex and lose only the color link. Import maps the colors of a
  merged yarn by hex. 500 tests.

### Owner's second review (2026-12-06)

- Pixel-art crop: two fingers always zoom the page (in and out), also when they start on
  the picture; a second finger stops the frame drag (`touch-action: pinch-zoom`).
- Charts moved from the Library to the **Design** tab (the full list with folders replaces
  "Recent charts"); the Library keeps Yarns and Gauges. Tab order Design, Knit, Library,
  Settings; the app opens on Design.
- **Tags & notes** (D-23 extension): one + Add for "Note at row N" or "Tag from row N",
  one list sorted by row; notes on the current row show in the tracker. Row-counter
  projects show the list under the big counter. Project notes moved to project settings.
  KnitProject gained optional `rowNotes` (no schema bump; left out of the fingerprint like
  `notes`). Core `core/knit/rowNotes.ts`.
- Finishing a project asks whether to add a note to the project. 491 tests.

### Owner's review after the build (2026-12-06)

- Pixel-art crop: large round corner handles drawn outside the picture, so all four are
  visible when the frame first covers the whole picture; thicker frame line.
- Preview: "Stitches upside down" (was Flip vertical) turns only each V; the cells stay
  where they are.
- Design's recent charts use the Library chart row (picture, type, size, last edited).
- Library charts work like a file system (LIB-05): main list = folders (chart count, last
  edited = newest of the folder and its charts) then charts in no folder; tap a folder to
  open it, "‹ Charts" back; New folder, folder ⋯ = Open / Rename / Delete; a search from
  the main list looks in every folder. The folder filter and the Folders… sheet are gone.
  Core `folderEntries`.
- Project settings: Update chart, **Finish project** (new) and Restart progress are three
  equal buttons with a line each, a confirmation and a toast. Core `finishProject`
  (row counter without a total: total = current row).
- Knit list: finished projects in their own "Finished" list at the bottom.
- New row-counter project: no "Row 1 starts at" choice. 484 tests.

### Step 5.1: core row tags and statistics

- `core/knit/tags.ts` (D-23, KNT-17): add / edit / delete tags with a check (label 1–40
  characters, rows 1…total, from ≤ to, #RRGGBB color), kept sorted by first row;
  "start tag at current row" makes an open tag (`open: true`, toRow = fromRow) that reaches
  the current row until it is closed; `tagsAtRow` for the chip and highlight (KNT-14).
- `core/chart/stats.ts` (ED-21, NS-06): stitches per color of the flattened chart, most
  used first, missing cells counted apart; rounded percentages that add up to 100.
- RowTag gained optional `open` (no schema bump). 460 tests.

### Step 5.2: tracker extras

- Tag button in the tracker header opens **Row tags** (KNT-17): "Start a tag at row N"
  (open tag, closed later with "Close at row N"), "Add a tag with rows…" (name, optional
  color, from / to row), tap a tag to edit or delete it. Tags at the current row show as
  chips under the row counter (KNT-14); every tag is a bar beside the chart (open tags
  reach the current row), up to 3 side by side.
- Row-counter projects (KNT-16): big − Row +, "of 40" when a total is set, Finished
  state, yarns and gauge, notes (autosaved). Total rows is set in project settings
  (`setTotalRows`, current row kept within total + 1).

### Step 5.3: stockinette preview

- Preview button in the editor (PRV-01–04, NS-08): every stitch drawn as a V in its
  color with true stitch proportions, flattened chart (inserted charts included);
  plain blocks when a stitch is under 6 px on screen (LOD). Pan with one finger, pinch
  or wheel to zoom, Fit. Flip vertical / flip horizontal (A-09: flip vertical turns the V
  upside down, checked against the plan's two example pictures). Missing stitches show
  as an empty dotted outline. A scale bar (cm or in, from Settings) follows the zoom
  when the chart has a gauge.
  Core geometry in `core/view/stitchPreview.ts`; only visible rows are drawn.

### Step 5.4: core pixel-art import

- `core/importexport/pixelArt.ts` (IMP-03–05, 07): region clamp, block sampling
  (centre pixel or most common color), detected size when the art is scaled by whole
  pixels, median-cut color reduction to N colors (exact colors kept when there are few),
  merge colors, change a color; transparent pixels become the background.

### Step 5.5: pixel-art wizard

- Design → **Import pixel art** (IMP-01–07): choose a PNG / JPEG / GIF / WebP; drag the
  frame over the artwork (corner handles resize it); chart type, width × height (with
  "Use the detected size"), sampling, colors at most (DK: 2); compare picture and result,
  tap two colors to merge, link colors to yarns, choose the background, start again;
  gauge (or skip); name and "keep the picture as the reference image" (PNG / JPEG).
  The reference image covers the chart's width; with non-square cells it keeps its
  shape and is centred vertically.

### Step 5.6: library thumbnails and folders

- Chart list rows show a thumbnail of the flattened chart with true stitch proportions
  (LIB-03); project list thumbnails use the project gauge.
- Folders, one level (LIB-05): "Folders…" creates, renames and deletes folders (charts
  in a deleted folder go back to Unfiled); exact-name repeats are refused with the reason
  (capital letters count). Chart ⋯ → "Move to folder…". Folder filter: All charts,
  Unfiled, each folder.

### Step 5.7: statistics and PNG export

- Chart settings → **Statistics** (ED-21, NS-06): stitches per color (count and %),
  yarn names when linked, missing stitches apart; uses the chart as knitted.
- Chart settings → **Export PNG** (ED-22): grid, guide lines, row/column numbers, color
  key (each on/off), true stitch proportions, up to 4000 px. iPhone: Share sheet (Save
  Image, AirDrop…); elsewhere a download. `core/view/pngLayout.ts`.
- Small fixes found in the browser test: color swatches in the import wizard, Folders…
  button aligned with the filter. The backup speed test (50 × 170 × 800, plan §8) now
  has a 20 s Vitest limit around its own 10 s check (it was cut at 5 s). 481 tests.

## Phase 4: row tracker (done 2026-12-06)

Owner's Phase 4 test passed (iPhone checks 4.4, 4.5 and S3). The screen lock (KNT-11)
was removed after the test: the owner found it awkward to use.

### Step 4.5: screen lock, keep awake, landscape and PC layout

- Lock button in the tracker header (KNT-11): a see-through layer catches every tap,
  drag, pinch and wheel; only holding "Hold to unlock" for 1 second unlocks (the pill
  fills while held; letting go early does nothing; Space/Enter held also works).
- Keep the screen on while a project is open (KNT-12, Settings → "Keep the screen on
  while knitting", default on): Screen Wake Lock, asked again when the app comes back
  to the front; ignored silently when the browser does not allow it.
- 720 px and wider (phone landscape, tablet, PC; plan §7.2): unit strip on top, chart on
  the left, side panel on the right with the stitch counter, project info (Flat/Loop and
  start side, % done, unit size) and the row controls. Phone portrait unchanged.

### Owner's second tracker review (2026-12-06)

- Unit strip runs in the knitting direction of the row: a row knitted from the right has
  unit 1 as the rightmost box and the runs read right to left with ← arrows (from the
  left: unit 1 on the left, →). Same for the whole-row box with units off.
- Project settings: Flat / Loop (clears the ticks; core `setConstruction`) and Update chart
  (KNT-03; disabled with a note when the source chart is gone).
- Project list: the same line for chart and row-counter projects, e.g. "Flat · Row 12 / 40 ·
  28 %" (no total: "Flat · Row 12"), then "Opened …". The ⋯ menu keeps Rename, Duplicate,
  Delete; Restart and Update chart moved to the tracker settings. 451 tests.

### Owner's tracker review after 4.4 (2026-12-06)

- No undo toast on row changes (KNT-10 dropped): ‹ goes back a row.
- No square-cell button (KNT-05 toggle dropped); cells keep the true stitch shape.
- Eye button = show only the current row: other rows are hidden, zoom and position stay
  (`viewMode` 'working'); new projects start with the whole chart ('whole').
- Unit strip shows color runs (swatch + count, → in knitting order), one box per unit,
  centred on wide screens. Units can be turned off (`unitsOff`): one box with the whole
  row, nothing to tick, Next always highlighted.
- Gear button in the header opens Project settings: split rows into units, unit size
  2–50 (clears ticks), stitch counter on/off (default off with a chart, on for row
  counters), go to row, restart progress. The ⋯ row menu is gone.
- Core: `colorRuns`, `rowRuns`, `setUnitSize`, `setUnitsOff` (450 tests).

### Step 4.4: unit strip and controls

- Unit strip at the top (KNT-08): the current row's real stitches in units, unit 1 where
  the row starts (the strip runs the same way as the chart), each unit showing its
  colors; tap = done (✓, dimmed), first open unit kept in view and outlined. Row menu (⋯):
  Mark all done, Reset row, stitch counter on/off.
- Bottom bar (KNT-09): ‹ / row counter (tap = jump to a row) with "23 stitches (−2)"
  under it (NS-09) / Next › (highlighted when all units are done) / eye.
- Auto-advance setting in Settings → General (off by default).
- Undo toast for 5 s after every row change (KNT-10); toasts can now carry an action.
- Stitch counter (KNT-13): − value +, tap the value to type; limited to the row's real
  stitches; back to 0 on a new row.

### Step 4.3: tracker chart view

- Own canvas for the tracker (`ui/knit/TrackerCanvas.tsx`, same renderer): one finger
  pans, two fingers pan and pinch.
- Working view (KNT-04): cells at least 100 % (larger when the chart fits), the current
  row in the middle (a tall chart never shows empty space below row 1), knitted rows
  dimmed, the current unit kept in view (KNT-05 auto-scroll). Whole view: the full width
  fits; the eye button in the bottom bar switches (saved in the project).
- True stitch shape from the project's gauge, or square cells (header button; saved).
- Guide lines every unit size from the start side; row numbers on both sides, column
  numbers top and bottom (KNT-06). The current row's number is an accent tag on the side
  where the row starts, pointing along the row (KNT-07). Missing cells hatched (NS-09).
- Current row outlined; done units faded and the current unit outlined (ready for 4.4).
- `core/view/trackerView.ts` (zoom and following the row), with tests.

### Step 4.2: projects in the Knit tab

- Knit tab: project list (KNT-02) with a small picture, "Row 12 of 40 · 28 %" (or
  "Finished"), last opened; tap opens, hold or ⋯ shows Rename, Duplicate, Restart
  progress, Update chart (KNT-03, only while the chart is still in the Library;
  explains a size change) and Delete.
- New project form (KNT-01): chart or none (row counter), name, Flat/Loop, start side,
  yarns (ticked from the chart's color links; "New yarn…" inside the form), gauge (the
  chart's, or chosen/typed; counter-only: optional), unit size or total rows.
- "Start knitting" in the Library chart actions and in the editor's Chart settings.
- Tracker screen (full screen) with the row counter only for now; progress is saved
  0.3 s after each change and when the app is hidden (KNT-15); opening sets lastOpenedAt.

### Step 4.1: core tracker logic

- `core/knit/tracker.ts`: create a project with a flattened chart snapshot (KNT-01,
  D-24; unit size from the chart's guide interval, else 5); units of the current row in
  knitting order, missing stitches skipped, last unit shorter (D-18, D-34, NS-09);
  toggle / mark all / reset (KNT-08); next / previous / jump with the Finished state
  (currentRow = total + 1) and the row state for undo (KNT-09, KNT-10, D-22); stitch
  counter limited to the row's real stitches (KNT-13); row stitch count and change;
  Update chart (KNT-03); restart and duplicate (KNT-02).
- `KnitProject.squareCells` (optional, KNT-05 view choice); no schema change.

## Phase 3: composition (done, owner's test passed 2026-12-06)

### Settings wording (owner's text)

- Storage: one paragraph for the browser (not saved permanently, back up when
  you finish, add to Home Screen) or for the Home Screen app (kept in the app,
  separate from the browser and other devices), plus the space used.
- Backup: one sentence, Back up everything / Back up selected charts…, a
  divider, "Import backup files", one sentence, Choose a backup file. The
  reminder interval and the "last backup" line are no longer shown; the
  reminder banner still uses the stored interval (default 7 days).
- Install box renamed "Add KnitGrid to the Home Screen on iPhone".

### Owner's review after Phase 3 (2026-12-06)

- Insert → Chart keeps almost everything on the main screen: row 1 Add chart…,
  the chosen chart, Layers; row 2 ← ↑ ↓ →, rotate, flip ↔, flip ↕; row 3
  **Modify** (shows the palette; one finger paints the chosen chart, the
  background color makes cells see-through) and **Merge into chart** (with a
  confirmation, one undo step).
- Layers is simpler: drag the ≡ handle to change the order; each row has
  show/hide, duplicate and delete; the chosen one can be renamed. Removed:
  order buttons, lock, rotate/flip, Repeat (to be looked at later), Merge all.
- The "Draw on it" mode and its bar are replaced by Modify.
- Follow-up: **Merge all** (shown ones; hidden stay; confirmation, one undo step)
  next to Merge into chart on phone and PC; on PC (≥ 720 px) the arrows /
  rotate / flips and Modify / Merge share one line.
- Conflict marks and the conflict bar are removed (the layer order decides).
  Core functions (`conflictCells`, `tileObject`, `mergeDown`, lock) are kept.

### Step 3.4: conflicts, merge, speed

- Conflict cells (visible inserted charts with different colors on the same
  cell) are crossed and outlined in black and white on the chart; in
  Insert → Chart a bar counts them and **Next** centres the view on the next
  one, zooming in to at least 100 % (CMP-10).
- Layers → "Merge into the chart": **Merge all shown** (hidden ones stay) and
  **Merge this one**, each with a confirmation and one undo step; missing
  stitches stay missing (CMP-11, CMP-12, A-18).
- Speed (170 × 800, 150 inserted charts, in the browser): dragging an inserted
  chart ≈ 0.2 ms per move; Pen over the chart ≈ 0.05 ms per move (only the
  changed cells are redrawn, with the inserted charts kept on top); merge
  < 1 ms.
- Phase 3 test steps in TESTING.md.

### Step 3.3: layers and edit target

- Insert → Chart has a **Layers** button (owner): the list of inserted charts,
  topmost first, with a thumbnail, Hide/Show and Lock/Unlock. For the chosen
  one: rename, order (To front / Forward / Backward / To back), rotate and
  flip (CMP-06), Repeat across × down with gaps (CMP-09), Duplicate (beside the
  original), Delete (CMP-07). Each change is one undo step.
- **Draw on it** (next to the nudge buttons) makes the chosen inserted chart the
  edit target (CMP-08): Pen, Fill, Pick and Insert shapes then act on its cells;
  the background color makes cells see-through; no mirror drawing there. A bar
  "Drawing on “Name”" with "Draw on main chart" stays above the tool options
  for every tool. Locked charts cannot be drawn on, moved or turned.

### Step 3.2: Insert → Chart and moving

- Insert has a switch on top: Shapes | Image | Chart (five options did not fit
  on a phone); Shapes keeps rectangle / ellipse / triangle in a second row.
- Insert → Chart: "Add chart…" opens the library picker (charts with missing
  stitches disabled with the reason, NS-07); a check step shows the gauge
  warning (CMP-03) and the colors that will be added (Simple) or lets you map
  each color to one of the two (double knitting) (CMP-02). The copy lands at
  the centre of the view and is chosen (CMP-01).
- A dropdown lists the inserted charts by name (newest first) to choose the one
  being worked on; it gets a dashed frame. Tapping an inserted chart chooses
  it, dragging moves it (one undo step); four large nudge buttons repeat while
  held; arrow keys move it (Shift = 5) (CMP-04, CMP-05).
- The editor shows the flattened result (base plus visible inserted charts),
  also while drawing on the base (CMP-13).

### Step 3.1: core composition

- `core/compose/insert.ts`: insert a chart as an object (CMP-01): copy at the
  view centre, source background → transparent, charts with missing stitches
  refused (NS-07, D-35), at most 200 objects; color matching by yarn link then
  hex, Simple host adds the rest (limit 64), double knitting needs a user
  mapping (CMP-02, D-28); gauge warning above 5 % (CMP-03); copies named
  "Name (1)", "Name (2)"….
- `core/compose/arrange.ts`: move with at least one cell inside, nudge
  (CMP-04/05); rotate/flip (CMP-06); show/hide, lock, rename, restack,
  duplicate (placed beside the original, owner), delete (CMP-07); tile with gaps (CMP-09); tap picks the topmost
  colored object cell; painting an object with the background makes it
  transparent (CMP-08, owner's rule).
- `core/compose/flatten.ts`: flatten (topmost visible wins, clipped, missing
  base cells stay missing, CMP-11, A-18); conflict cells and Next conflict
  (CMP-10); merge down and merge one object (CMP-12, D-13).

## Phase 2: chart editor (done)

Owner phone test passed on 2026-12-05: scenario S1 (15 × 15 double knitting),
a 45 × 45 Simple chart through every tool, and Settings (21 checks).

### Settings: Storage and Backup (owner's request)

- Order: General, Storage, Backup, Install (browser only), About, Danger zone.
- Storage (BKP-05) explains where the data is: in a browser tab (kept in this
  browser on this device; may be deleted by browser clean-up, back up at least
  weekly, current reminder setting, add to Home Screen) or in the Home Screen
  app (kept until the app is removed; separate from Safari). Shows the space
  used. The "Ask to protect storage" button is gone (the app still asks on
  first run and after the first chart).
- Backup is one box: reminder, Back up, Restore or import.
- "Install on iPhone" only shows when not already installed.

### Owner's review after step 2.7

- Color palette shows only for tools that paint: Pen, Fill/Pick and Insert
  shapes (not Select, Mirror, Transform or Insert → Image).
- Insert → Image actions on two rows (Hide, size, rotate, flip / opacity,
  Replace, Delete), nothing off screen.
- Chart list (LIB-04): a tap opens the chart; press and hold, or the ⋯
  button, shows Rename, Duplicate, Restore and Delete ("Open" removed).
- Design → recent charts show the type (Simple / Double knitting) and date,
  not the size.
- Backup and restore (BKP-01, BKP-02) moved from Library to Settings → Backup
  (Library now has Charts, Yarns, Gauges).

### Step 2.7: reference image

- Insert → Image (REF-01): choose a PNG or JPEG; it is shrunk so the longest
  side is at most 2048 px (PNG over 5 MB becomes JPEG), stored once per
  content hash (SHA-256), fitted inside the chart and centred.
- Drawn above the cells at 40 % opacity, below grid and guide lines (REF-02);
  it can sit partly outside the chart. Not in previews or thumbnails.
- Adjust (REF-03), only while Insert → Image is chosen: drag the image to move
  it, drag a corner handle to resize; buttons for smaller/larger, rotate ⟳,
  flip ↔, opacity −/+ in 10 % steps, Replace. One change = one undo step; the
  cells are never touched. Whole-chart rotate/flip turns the image too.
- Hide/Show and Delete (REF-04). A deleted or replaced picture is removed from
  storage when the editor closes (or at the next start) if no chart and no
  saved previous version uses it, so Undo can still bring it back.

### Toolbar rework (owner's request after step 2.6)

- Tool bar is now Pen, Fill / Pick, Insert, Select, Mirror, Transform. Every
  option sits in the row above the tool bar, so the chart stays visible; the
  ⋯ menu is gone.
- Eraser removed: the background swatch is a pen color, and painting with it
  erases (ED-02 now = pen with the background). Fill, shapes and "fill
  selection" can use it too. Pick takes any color, background included.
- Fill and Pick share a button, with a Fill | Pick switch above it.
- Insert (was Shapes, ED-05/06): rectangle, ellipse, triangle, outline only
  (no filled or square option). Reference image and small charts will go here.
- Mirror tool (ED-08): Vertical / Horizontal on/off, copy across (→ ← ↓ ↑);
  drag on the chart to move the nearer axis in half-cell steps (handles shown).
  Opening it with no axis on turns on the vertical centre axis. Mirror stays on
  with other tools; a dot on the Mirror button shows it.
- Transform tool: rotate ⟳ ⟲ 180°, flip ↔ ↕, Missing → background (NS-04,
  Simple charts with missing stitches), Clear chart (asks first).
- Resize or crop and Chart type moved to Chart settings ("Size and type").
- Removed from the UI: Replace a color (ED-09), Swap the two colors, Rows and
  columns insert/delete (ED-11). The core functions and tests are kept.

### Step 2.6: more editing

- Select tool (ED-07): drag to select, drag inside to move (one undo step);
  selection bar with All, Copy, Cut, Paste (at the selection, then selected),
  Rotate, Flip ↔/↕, Fill, Erase, Deselect, and "Background see-through"
  (on by default). Selection drawn as a black-and-white dashed box.
- ⋯ menu:
  - Mirror drawing (ED-08): vertical and/or horizontal axis, moved in half-cell
    steps (cell edge or cell centre), Centre; axes drawn dashed on the chart;
    pen, eraser, fill and shapes are mirrored; copy left↔right, top↔bottom.
    Mirror switches off when another chart is opened.
  - Replace a color (ED-09; background and Missing allowed), Swap the two
    colors (double knitting), Turn missing stitches into background (NS-04).
  - Whole chart: rotate ⟳ ⟲ 180°, flip ↔ ↕ (ED-10).
  - Rows and columns (ED-11): insert above/below/left/right or delete a range,
    in knitting numbers (row 1 at the bottom, column 1 on the start side);
    new cells can be missing stitches (A-20).
  - Resize or crop (ED-12): new size and one of nine anchors; option to save as
    a new chart and leave this one unchanged. (A nine-point anchor instead of
    the plan's draggable window.)
  - Chart type (ED-15, NS-05, A-19): to Simple at once; to Double knitting
    keeps the background plus one chosen color and maps the others; missing
    stitches must be turned into background first.
  - Clear chart with confirmation (ED-13).
- Checked in the browser: select/move, copy/paste/rotate/flip/undo, mirror,
  whole-chart rotate, insert rows as missing, type switch, resize as new.
  383 tests.

### Step 2.5: drawing tools

- Tools (ED-01–05): pen and eraser with square brush 1–9 (a stroke shows
  live and is one undo step; a second finger cancels it), bucket fill,
  eyedropper (background picks the eraser, a missing cell picks Missing),
  shapes (rectangle, ellipse, triangle; outline or filled; square/circle
  option) with a live preview while dragging.
- Palette strip (ED-14, D-05, NS-03): one tap picks a pen color; the
  background swatch is locked (tapping it picks the eraser); Simple charts
  have a hatched Missing swatch. Palette panel: add a color from a yarn or a
  hex value, edit a color, make an unused color the background, remove a
  color with a replacement when used. Each change is one undo step.
- Undo and redo buttons in the top bar; keys Ctrl/Cmd+Z, Ctrl+Y or
  Ctrl/Cmd+Shift+Z, P E F I S for tools, [ ] for brush size (ED-17, §7.3).
  Autosave status in the top bar (ED-18).
- `core/chart/tools.ts` (pen and eyedropper rules), `state/toolStore.ts`,
  `ui/design/cellTool.ts` (touch → edits), live cell updates in the renderer.
- Checked in the browser: stroke, undo, redo, fill (105 cells exactly),
  missing stitches, filled shape, eyedropper, palette add / background /
  undo. 383 tests.

### Step 2.4: chart canvas

- `core/view/viewport.ts`: zoom (cell height in px; 100 % = 24 px), pan, zoom
  around the pinch point, fit, hit test with rectangular cells, visible-cell
  range for culling, keeping the chart on screen, and thinning guide lines
  when zoomed out (multiples of the interval, so counts stay right).
- `ui/canvas`: renderer with a one-pixel-per-cell bitmap drawn scaled
  without smoothing, only the visible part; hatched missing stitches (NS-02);
  thin grid from 8 px cells; two-tone guide lines; chart outline; row and
  column numbers at guide lines and edges in fixed margin bands (ED-19).
  Gestures: one finger = tool, two fingers = pan + pinch (a stroke in progress
  is cancelled; after a pinch nothing happens until all fingers lift); mouse
  wheel pans, Ctrl/Cmd + wheel zooms, middle button or Space + drag pans;
  keys + − 0 1 (ED-16, plan §4.6, §7.3).
- Editor is full screen (tab bar hidden): top bar, canvas, bottom bar with
  size, physical size, the tapped cell's knitting row/column and that row's
  stitch count with its change (ED-20, NS-06), and − / Fit / 100 % / +.
  In this step one finger only selects a cell; drawing tools come in 2.5.
- Checked in the browser on 170 × 800 and a shaped 21 × 12 chart. 371 tests.

### Step 2.4 review (owner iPhone test passed)

- Guide lines are one solid color (canvas and preview), chosen automatically
  so they do not blend in: black or white when one is clearly different from
  every color used in the chart, otherwise the clear color farthest from all
  of them (e.g. red on navy + cream). `core/view/guideColor.ts`,
  `core/view/chartColors.ts`. Thickness still from Settings.
- Freeze fixes (the page sometimes stopped responding until the app was
  restarted): the canvas forgets touches whose lift iOS never reported
  (edge swipes, notifications, app switch), on a new first finger, on lost
  pointer capture, and when the app is hidden; modal dialogs always close when
  removed, so none can be left invisibly blocking taps. 379 tests.

### Step 2.3: new chart wizard and chart settings

- Design tab: start screen with New chart and recent charts; Library → Open
  opens a chart in Design (`#/design/<id>`).
- New chart wizard in six steps (CR-01–05): name; Simple or Double knitting;
  colors from yarns or custom (exactly 2 for double knitting, 2–64 for
  Simple, no repeats); background (the lightest color is suggested); gauge
  from a saved gauge, typed stitches and rows, a typed cell ratio, or Skip
  (1.25, marked as an estimate; A-11); size in cells or in cm/in, showing
  both, up to 500 × 2000. Persistent storage is requested after the first
  chart (BKP-05).
- Chart screen: still preview with true cell proportions, type, size, cell
  shape, colors, and a Saved / Saving… / Not saved! status. Drawing comes in
  steps 2.4 and 2.5.
- Chart settings (CR-06): name (not undoable), gauge, guide-line interval
  (2–50) and row-1 side (one undo step).
- `core/gauge/choice.ts` (gauge choices), `state/editorStore.ts` (open chart,
  undo/redo, autosave 500 ms and on page hide).
- Checked in the browser: wizard to a 22 × 15 chart from 10 × 5 cm with a
  22 × 30 gauge; settings changes survive a reload. 357 tests.
- Owner review: the chart preview now draws the thick guide lines every N
  stitches and rows (light line with a dark edge, thickness from Settings),
  counted from column 1 on the start side and row 1 at the bottom
  (`core/knit/guides.ts`, D-20, ED-19). 361 tests.

### Step 2.2: core chart operations

- `src/core/chart`, pure with tests:
  - `transform.ts`: rotate 90° either way, 180°, flip horizontal/vertical for
    the whole chart (placed objects move with it) and for single objects
    around their centre (ED-10, CMP-06, D-12).
  - `structure.ts`: insert/delete rows and columns, resize/crop to a window
    with anchors, clear; new cells are background or, in Simple charts,
    missing stitches on request; size limits enforced (ED-11–13, A-20, D-09).
  - `palette.ts`: add, remove (replacement required when used), edit hex,
    change background (only to an unused color), replace color (also with
    Missing), convert missing to background, double-knitting swap
    (§5.4, ED-09, ED-14, NS-04).
  - `chartType.ts`: Simple ↔ Double knitting with a keep-two-and-map plan, a
    suggested plan, and the missing-stitch rule (ED-15, NS-05, A-19).
  - `selection.ts`: copy, cut, paste, move, fill, erase, rotate/flip in place;
    background transparent while moving/pasting by default (ED-07, A-17).
  - Refused operations return a stable error code for translated messages.
- 339 tests.

### Reference image transforms (owner decision)

- `ReferenceImage` gains its pixel size and an orientation (quarter-turn
  rotation and mirror). `core/chart/referenceImage.ts`: move, scale around the
  centre, rotate and flip around the centre — image only, the drawing is never
  touched; whole-chart rotate/flip turns the image too so it stays over the
  same part of the design. 350 tests.

### Step 2.1: core drawing

- `src/core/chart`, pure with tests:
  - `edits.ts`, `history.ts`: every change is an Edit — painted cells as a diff
    (positions, old and new values), structural changes as the chart content
    before and after; undo/redo with at most 200 steps, a new edit clears redo
    (plan §4.7, ED-17).
  - `geometry.ts`, `stroke.ts`: lines between pointer samples so drags have
    no gaps; square brush 1–9; a stroke paints live into a copy and becomes
    one undo step when the finger lifts, or is dropped if cancelled (ED-01/02).
  - `fill.ts`: 4-connected bucket fill, no-op when already filled (ED-04).
  - `shapes.ts`: rectangle, ellipse/circle and triangle, outline or filled,
    symmetric, square constraint (ED-05/06).
  - `mirror.ts`: vertical and/or horizontal axis on a cell boundary or through
    a cell centre; mirrored painting; copy left↔right and top↔bottom (ED-08).
  - `stitches.ts`: real stitches per row and change from the row below (NS-06).
- 299 tests (a 500 × 2000 fill takes well under 2 s in Node).

## Phase 1: foundation (done)

Owner iPhone test passed on 2026-12-05: back up to Files, delete all data,
import, import again with no duplicates (exit criterion, S4 so far),
language switch, units, storage status, install banner, airplane mode.

### Step 1.7: backup screens and settings

- Library → Backup (LIB-08): back up everything or selected charts (with
  related projects); the iPhone Share sheet saves the zip to Files or
  iCloud Drive, other browsers download it (BKP-01). If iOS refuses the
  Share sheet because preparing took too long, a "Your backup is ready /
  Save" box asks for one more tap.
- Import a backup zip or a chart file; report of added, updated, kept,
  merged, skipped, renamed and unreadable items; one-tap Merge for possible
  duplicates (BKP-02). Clear messages for foreign, newer or damaged files.
- Charts: "Restore previous version" when an import kept one (BKP-03).
- Backup reminder banner with "Back up now" and "Later" (BKP-04): shows when
  data changed since the last full backup and the chosen interval (default
  7 days) has passed, counted from the last backup, "Later" or first run.
  New settings fields `firstRunAt`, `backupReminderDismissedAt`.
- "Add to Home Screen" banner in iOS Safari (BKP-06).
- Settings: language (switches at once, remembered), units cm/in,
  guide-line thickness, keep screen awake, backup reminder interval,
  storage protection and usage with "Ask to protect storage" (BKP-05),
  install help, version, and Delete all data with two confirmations, the
  first offering a backup (SET-01, SET-03 to SET-05).
- i18n: plural forms (`_one`/`_other`) supported; the parity test compares
  base keys.
- Checked in the browser: back up → delete all → import → import again
  ("3 already here"), Chinese switch, reminder banner. 264 tests.

### Step 1.6: Library screens

- Library tab with three sections: Charts, Yarns, Gauges (section kept in
  the URL, e.g. `#/library/yarns`).
- Yarns (LIB-01): add, edit, delete; weight picker (stored as codes, shown
  translated) or free text; color picker plus hex input; color name; notes.
  Deleting warns with what links to the yarn; links are removed, colors and
  numbers stay (LIB-06).
- Gauges (LIB-02): add, edit, delete; stitch type (stockinette, double
  knitting in "pairs", other with a name); optional yarn; needle size; counts
  per 10 cm or per 4 inches, always stored per 10 cm; live cell-shape
  preview. Deleting keeps the numbers on charts and projects.
- Charts (LIB-03, LIB-04): list with type, size in cells and in cm/in, last
  edited; search; sort by last edited or name; open, rename, duplicate
  ("… copy", new id, derivedFromId), delete with confirmation (a reference
  image is removed when no other chart uses it). Thumbnails come in Phase 5.
- Shared parts: modal sheet (full screen on phones, centered on wide
  screens), confirm dialog, form fields, toast for errors.
- State with Zustand: settings and library stores load at startup; every
  change is written to IndexedDB before the screen updates; a visible
  message if storage cannot be opened.
- New ids fall back to `crypto.getRandomValues` where `crypto.randomUUID`
  is missing (plain-http testing on the LAN).
- Gauge number entry (owner review): needle size is typed as a number of
  millimetres with at most 2 decimals; "mm" is shown after the box and added
  by the app (stored as "3.5 mm"). Stitch and row counts take at most 1
  decimal and are stored per 10 cm rounded to 1 decimal. Letters, spaces and
  extra decimals are removed while typing or pasting; a comma works as the
  decimal point. Rules in `core/library/gaugeInput.ts`.
- Yarn label length and weight (owner review): optional "length / grams"
  fields (metres or yards) stored on the yarn as `skeinLength`,
  `skeinLengthUnit`, `skeinGrams` (all three or none), for reference only.
  The yarn list shows e.g. "380 m / 100 g". (An automatic yarn-weight guess
  from these numbers was tried and removed: standards differ too much.)
- Chinese weight names show the English name too, e.g. "Fingering 极细线".
- 253 tests. iPhone checklist in `docs/TESTING.md`.

### Step 1.5: backup format

- `src/core/importexport/backupFormat.ts` (pure): the plan §5.5 layout
  (`manifest.json`, `yarns.json`, `gauges.json`, `folders.json`,
  `charts/<id>.json`, `projects/<id>.json`, `assets/<hash>.png|jpg`), cells
  as `cellsBase64`; file name `knitgrid-backup-YYYYMMDD-HHMM.zip` in local
  time; "Selected charts" export with the yarns, gauges, folders and images
  they use and optionally related projects (BKP-01); reading migrates older
  data and refuses newer or foreign files with a code the UI will translate
  (`notABackup`, `newerVersion`, `invalidVersion`, `damagedFile`); a single
  chart file can be imported on its own.
- Damaged parts (bad JSON, bad base64, wrong cell count) are listed in the
  import report; the rest of the backup still imports.
- `src/storage/backup.ts`: zip with fflate (JSON compressed, images stored),
  export from the database, import of a picked zip or chart file through the
  atomic importer.
- Tested: export → wipe → import gives identical data; importing again adds
  nothing (Phase 1 exit criterion, S4); 50 charts of 170 × 800 export and
  import well under 10 s (plan §8). 220 tests.

### Step 1.4: storage

- Dexie 4 (IndexedDB) with one table per entity type plus settings and
  previous versions (plan §5.1). Cells and image bytes stored as Uint8Array.
- `src/storage`: validated reads and writes (`repositories.ts`); atomic import
  that reads, merges and writes in one transaction and rolls back on any
  failure (`importer.ts`, BKP-02); one-tap duplicate merge; previous-version
  restore that swaps with the current version (`previousVersions.ts`, BKP-03);
  settings with first-run defaults and repair of damaged fields
  (`settings.ts`); persistent-storage request and usage status
  (`persistence.ts`, BKP-05); delete all data, keeping preferences
  (`maintenance.ts`, SET-05).
- `src/state/autosave.ts`: debounced autosave per key (500 ms charts, 300 ms
  progress), flush on page hide, no overlapping saves, failed saves kept,
  retried and shown as an error until one succeeds (plan §4.8).
- Import: an imported folder rename that clashes with another folder's name
  is renamed "Name (2)" and listed in the report (owner decision).
- Tests use fake-indexeddb (test-only). 200 tests.
- Not yet connected to the screens; that happens in steps 1.6 and 1.7.

### Step 1.3: core import logic

- `src/core/importexport`, all pure and synchronous:
  - `sha256.ts`: SHA-256 and UTF-8 in plain TypeScript (checked against the
    FIPS vectors and WebCrypto).
  - `canonical.ts`: canonical JSON (sorted keys, no whitespace, bytes as base64).
  - `references.ts`: rewriting yarn, gauge, folder and chart references.
  - `fingerprint.ts`: `contentKey` (all content except id, createdAt,
    updatedAt, lastOpenedAt) for same-id imports; the narrow §5.6 fingerprint
    for different ids (projects without viewMode and lastOpenedAt); near-match
    keys for possible duplicates (A-07).
  - `mergeImport.ts`: the §5.6 algorithm. Returns a plan (records to write,
    previous versions, id remap, report) that storage applies in one
    transaction. lastOpenedAt is never compared; the later value is kept.
  - `mergeDuplicate.ts`: the one-tap Merge for a possible duplicate.
- Folder names are case-sensitive and must be unique: `core/model/folders.ts`
  (`checkFolderName`) refuses creating or renaming a folder to a name that
  already exists exactly (outer spaces ignored). On import (folders are not in
  the §5.6 table) a folder with exactly the same name is the same folder;
  "Scarf" and "scarf" stay separate.
- References to entities that are in neither the zip nor the device are kept
  as they are; the UI treats them as unlinked (like LIB-06).
- 173 tests.

### Step 1.2: core data model

- `src/core/model`: entity types from plan §5.2 plus the agreed
  `KnitProject.lastOpenedAt` and `AppSettings.autoAdvance` (default off);
  reserved cell values, limits and defaults (§8, §13.1); UUID, date and hex
  checks; pure base64 for `cellsBase64`; validators for every entity
  (palette rules §5.4, size limits D-09, NO_STITCH only in Simple charts
  D-32, never in objects D-35); schema-version check and migration
  framework (§4.4, §5.5); factories that take ids and timestamps as input.
- `src/core/gauge/aspect.ts`: cell aspect, physical size, cells from a
  length, per-4-inch and inch conversions.
- `src/core/knit/coords.ts`: storage ↔ knitting row/column numbers, row
  start side for flat/loop, knitting order (§2.2).
- Appendix A chart kept as a test fixture. 109 tests.
- `AppSettings` also carries `schemaVersion`, like all persisted data.

### Step 1.1: app scaffold (done)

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
