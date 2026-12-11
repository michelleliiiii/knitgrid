# iPhone test checklists

Open https://michelleliiiii.github.io/knitgrid/ from the **Home Screen icon**
(the installed app keeps its own storage, separate from Safari tabs). If the
"new version is ready" banner appears, tap **Update now** first.

## Step 1.6: Library (yarns, gauges, chart list)

| # | Check | OK? |
|---|---|---|
| 1 | Library shows three sections: Charts, Yarns, Gauges | |
| 2 | Yarns → Add yarn. Tap Save with no name: "Enter a name." appears | |
| 3 | Fill in a name, pick a weight, pick a color with the color button, Save: the yarn appears with its color | |
| 3a | New yarn: type 380, keep "m", type 100 grams; the yarn weight does not change by itself | |
| 3b | Save: the list shows e.g. "DK · 380 m / 100 g"; fill only one of the two numbers: Save shows a message asking for both or neither | |
| 4 | Type a hex color by hand (e.g. `#d96c4f`): it is accepted and shown in capitals | |
| 5 | Weight → Other…: type your own weight; it shows in the list as typed | |
| 6 | Gauges → Add gauge: choose Double knitting, link the yarn, needle 3.5 (the "mm" is already shown), 22 pairs × 30 rows per 10 cm. The cell shape shows about 1.36 wide for 1 tall | |
| 6a | Needle size: letters and a third decimal cannot be typed (3.755 stays 3.75); the list shows "3.5 mm" | |
| 6b | Stitches and rows: a second decimal cannot be typed (21.55 stays 21.5); a comma works as the decimal point | |
| 7 | Switch "Measured over" to 4 inches: the numbers convert; Save. The list shows the count per 10 cm | |
| 8 | **Swipe the app away completely, open it again**: yarns and gauges are still there | |
| 9 | Open the yarn → Delete yarn: the warning says it is linked to 1 gauge. Delete. The gauge stays, without the yarn name | |
| 10 | Forms: the keyboard does not hide the field you are typing in; the page does not zoom in when a field is focused | |
| 11 | Rotate to landscape and back: the forms and lists stay usable | |
| 12 | Charts section says there are no charts yet (charts arrive with import in step 1.7) | |

## Step 1.7 and the Phase 1 test (backup, restore, settings)

Start in the Home Screen app. Have at least one yarn and one gauge.

| # | Check | OK? |
|---|---|---|
| 1 | Settings → Backup → **Back up everything**: the Share sheet opens; choose **Save to Files** and save the zip. If a "Your backup is ready" box appears instead, tap **Save** | |
| 2 | Backup now says "Last full backup: …" with today's time | |
| 3 | Settings → **Delete all data** → Continue → Delete all data: Yarns and Gauges are empty | |
| 4 | Settings → Backup → **Choose a backup file…** → pick the zip from Files: the report says e.g. "3 added"; yarns and gauges are back | |
| 5 | Import the same zip again: the report says "… already here (skipped)"; nothing appears twice | |
| 6 | Settings → Language → 简体中文: the whole app switches at once; close and reopen the app: still Chinese. Switch back | |
| 7 | Settings → Units → Inches: chart sizes in the Library use inches | |
| 8 | Settings → Storage shows whether storage is protected and how much is used | |
| 9 | Open the app in a normal Safari tab (not the Home Screen icon): a banner suggests adding it to the Home Screen; "Not now" hides it for good | |
| 10 | Backup reminder: cannot be forced on the phone quickly; it was checked in the browser (appears 7 days after the last backup when data changed since) | |
| 11 | Airplane mode: the app still opens and backups still work | |

## Step 2.3: new chart wizard

Have at least two yarns and one double-knitting gauge in the Library.

| # | Check | OK? |
|---|---|---|
| 1 | Design → **New chart**: six steps with Back and Next; Next stays off until a step is complete | |
| 2 | Name "Test"; Double knitting; tap two yarns as colors; a third cannot be added | |
| 3 | Background: the lighter color is pre-selected; you can pick the other one | |
| 4 | Gauge: choose your saved gauge; the cell shape preview matches it | |
| 5 | Size: 15 × 15 cells shows the size in cm; switch to "Size in cm", type 10 × 5: the cell count updates | |
| 6 | Create: the chart opens with a preview of rectangular cells in the background color, and shows "Saved" | |
| 7 | Chart settings: rename, guide lines every 10, row 1 on the Left, Save; close the app completely and reopen: still changed | |
| 8 | Library → Charts → the chart → Open: it opens in Design | |
| 9 | New chart with Simple, three custom colors, and gauge "Skip": the chart says "no real size (estimated cell shape)" | |
| 10 | Guide lines: on a 22 × 15 chart, thick lines every 5 stitches counted from the right (2 columns left over on the left) and every 5 rows counted from the bottom; Chart settings → row 1 on the Left moves the leftover to the right; Settings → Guide line thickness changes them | |

## Step 2.4: chart canvas (feel and speed)

Make a Double-knitting chart of 170 × 800 (the scarf size) and a small 15 × 15 one.

| # | Check | OK? |
|---|---|---|
| 1 | Opening a chart hides the tab bar; Back returns to Design and the tab bar is back | |
| 2 | The whole chart fits the screen at first; cells are wider than tall (gauge shape) | |
| 3 | Two-finger pinch zoom and pan on 170 × 800 are smooth (no stutter) | |
| 4 | Zooming happens around your fingers; the chart cannot be lost off screen | |
| 5 | Zoomed out, guide lines thin out (every 25, 50 …) instead of covering the chart | |
| 6 | Zoomed in: thin grid, thick guide lines every 5 counted from the bottom right, numbers in the top and left margins | |
| 7 | Tap a cell: it is outlined and the bottom bar shows "Row …, column … · … stitches" | |
| 8 | Pinch with two fingers, lift one, move the other: nothing is selected or moved by the last finger | |
| 9 | Fit, 100 % and + / − buttons work | |
| 10 | The page never scrolls, bounces, zooms or selects text while touching the chart | |
| 11 | Rotate the phone: the chart area resizes and stays usable | |

## Step 2.4 review: guide color and freezes

| # | Check | OK? |
|---|---|---|
| 1 | Navy + cream chart: guide lines are a single solid color (red), clearly visible | |
| 2 | A chart with only light colors has black lines; only dark colors, white lines | |
| 3 | Settings → Guide line thickness 1 and 6: the single line gets thinner / thicker | |
| 4 | Freeze: use the app as before for a while (pinching, switching apps, notifications, opening and closing Chart settings). If it still freezes, note what you did just before and which screen it was | |

## Step 2.5: drawing tools

Use a Simple 15 × 15 chart with three colors, and a Double-knitting 45 × 45 chart.

| # | Check | OK? |
|---|---|---|
| 1 | Pen: one finger draws; a fast drag leaves no gaps; the line appears while drawing | |
| 2 | Brush − / +: sizes 1 to 9; a big brush paints a square | |
| 3 | A second finger during a stroke cancels it (nothing is painted) and pinches instead | |
| 4 | Eraser paints the background; tapping the locked background swatch also picks the eraser | |
| 5 | Fill: tap an area, it fills up to its edges (not through diagonal gaps) | |
| 6 | Pick: tap a colored cell → pen with that color; tap a background cell → eraser | |
| 7 | Shapes: rectangle, ellipse, triangle; outline and filled; Square / circle keeps it square; you see it while dragging | |
| 8 | Simple chart: the hatched Missing swatch paints hatched cells; the bottom line shows the row's stitch count change | |
| 9 | Undo / Redo buttons step back and forward; one stroke = one step | |
| 10 | Edit (palette): add a color, edit a color (its cells change), make an unused color the background, remove a used color with a replacement; Undo reverses each | |
| 11 | Double knitting: no Missing swatch, no Add/Remove (exactly two colors) | |
| 12 | "Saved" appears shortly after drawing; close the app completely and reopen: the drawing is there | |
| 13 | Drawing on 170 × 800 still feels smooth | |

## Step 2.6: more editing (after the toolbar rework)

| # | Check | OK? |
|---|---|---|
| 1 | Tool bar shows Pen, Fill, Insert, Select, Mirror, Transform; no ⋯ button at the top | |
| 2 | Tap the background swatch (lock icon) and draw: it erases. Fill with it erases an area | |
| 3 | Fill → switch to Pick above the tool bar; tap a cell: its color (background too) becomes the pen and the Pen tool is back | |
| 4 | Insert: rectangle, ellipse, triangle are outlines; no filled / square options | |
| 5 | Select: drag a box; drag inside to move; Copy, Paste, Cut, Rotate, Flip, Fill, Erase; each can be undone | |
| 6 | Mirror: the vertical centre axis appears with round handles; drag anywhere on the chart to move the nearer axis (half-cell steps); the chart stays visible | |
| 7 | Mirror: turn Horizontal on, drag it too; switch to Pen and draw: four corners follow. The Mirror button has a dot while an axis is on | |
| 8 | Mirror: copy → / ← / ↓ / ↑ copies one side to the other; Undo works | |
| 9 | Transform: rotate ⟳ ⟲ 180°, flip ↔ ↕ act at once; Clear chart asks first; Undo brings the drawing back | |
| 10 | Simple chart with missing stitches: Transform shows "Missing → background" | |
| 11 | Chart settings (gear) → Size and type → Resize or crop: Cancel comes back to settings; Resize applies and closes | |
| 12 | Chart settings → Chart type on a Simple chart with 3 colors: asks which color to keep; result has 2 colors | |

## Step 2.7: reference image

| # | Check | OK? |
|---|---|---|
| 1 | Insert → Image → Choose an image…: the iPhone photo picker opens; pick a photo. It appears over the chart, see-through, fitted inside it | |
| 2 | Drag the photo with one finger: it moves; drag a round corner handle: it gets bigger or smaller. Two fingers still zoom the chart | |
| 3 | − / + , rotate ⟳, flip ↔, opacity − / +: each works; Undo undoes one at a time; the drawing never changes | |
| 4 | Switch to Pen and draw over the photo: drawing works as usual; the photo stays put | |
| 5 | Hide: the photo disappears from the chart; Show brings it back | |
| 6 | Close the app completely and reopen the chart: the photo is still there in the same place | |
| 7 | Transform → rotate ⟳: the photo turns with the chart and stays over the same part | |
| 8 | Replace… with another photo; then Delete; Undo brings it back | |
| 9 | A large photo (taken with the camera) loads within a few seconds | |

## Owner's review after step 2.7

| # | Check | OK? |
|---|---|---|
| 1 | Colors show under Pen, Fill, Pick and Insert shapes; not under Select, Mirror, Transform or Insert → Image | |
| 2 | Insert → Image: every button is visible without scrolling sideways | |
| 3 | Library → Charts: a tap opens the chart; press and hold shows Rename / Duplicate / Delete and does not open it; ⋯ does the same | |
| 4 | Holding a chart does not select text or show the iPhone's copy menu; scrolling the list does not open the menu | |
| 5 | Design → recent charts show "Simple" or "Double knitting" and the date | |
| 6 | Library has Charts, Yarns, Gauges; Settings → Backup has the reminder, Back up and Restore; a backup and an import still work | |

## Phase 2 test (S1; exit: 15 × 15 and 45 × 45 on the phone)

Do this on the iPhone, from the Home Screen app, after updating it. Use real
fingers, not a desktop browser.

**A. Scenario S1: a 15 × 15 double-knitting chart**

| # | Step | Expected | OK? |
|---|---|---|---|
| 1 | Design → New chart: name "S1 heart", Double knitting, two colors (one from your yarns if you have any), a light background, gauge 20 stitch pairs and 26 rows per 10 cm, size 15 × 15 cells | Size step shows "15 × 15 cells · 7.5 × 5.8 cm"; the chart opens in the editor | |
| 2 | Mirror → keep the vertical centre axis; Pen; draw half a heart on the left | The right half follows as you draw | |
| 3 | Pinch to zoom in and out, two-finger drag to move; Fit; the % button | Smooth; the drawing never changes during a pinch | |
| 4 | Info line under the chart | "15 × 15 cells · 7.5 × 5.8 cm"; tapping a cell shows its row and column (row 1 at the bottom) | |
| 5 | Undo a few times, then Redo | One stroke per step; the heart comes back | |
| 6 | Close KnitGrid completely (swipe it away), reopen, Design → the chart | The heart is exactly as drawn; "Saved" shows; nothing lost | |

**B. A 45 × 45 Simple chart**

| # | Step | Expected | OK? |
|---|---|---|---|
| 7 | New chart: Simple, 4 colors, any gauge, 45 × 45 | Chart opens fitted to the screen | |
| 8 | Zoom in until cells are easy to hit; Pen with brush 3: draw a long diagonal line | Line follows your finger without gaps | |
| 9 | Insert → Ellipse in another color; then Fill inside it with a third color | Outline ellipse; the fill stays inside it | |
| 10 | Pen with the hatched Missing swatch along the bottom row; tap a cell in that row | Hatched cells; info shows that row with fewer stitches | |
| 11 | Select a block, drag it somewhere else; Copy → Paste; Rotate | Moves and copies as expected; each one undoes in one step | |
| 12 | Transform → rotate ⟳, then flip ↔ | Whole chart turns; 45 × 45 stays 45 × 45 | |
| 13 | Insert → Image: add a photo, move and resize it, lower the opacity, then draw over it with Pen | Photo stays see-through; drawing works; the photo never changes the cells | |
| 14 | Gear → Size and type → Resize to 50 × 45 keeping the centre | New columns are background on both sides | |
| 15 | Gear → Size and type → Chart type → Double knitting | Asks to turn missing stitches into background and which color to keep | |
| 16 | Library → Charts: tap the chart | Opens it; hold → Rename / Duplicate / Delete | |
| 17 | Settings → Backup → Back up everything; then delete the 45 × 45 chart; Restore from the zip | The chart comes back with its photo | |

**C. Overall**

| # | Check | OK? |
|---|---|---|
| 18 | Nothing froze during the whole test (if it did: what were you doing just before?) | |
| 19 | Any tool that felt awkward or hard to find | |
| 20 | Settings (Home Screen app): Storage comes before Backup and says the data stays in the app until you remove it; no "Install on iPhone" box; Backup is one box with reminder, Back up and Restore | |
| 21 | Settings in Safari (not the Home Screen app): Storage explains browser clean-up, weekly backups and shows your reminder setting | |


## Phase 3 test (S2, revised after the owner's review 2026-12-06)

**A. On the PC (scenario S2)**

| # | Do | Expect | OK? |
|---|---|---|---|
| 1 | Design → New chart: Simple, 170 × 800 | Opens; zoom and pan are smooth | |
| 2 | Make three small charts without missing stitches | They appear in the Library | |
| 3 | Open the big chart → Insert → Chart → Add chart…, insert each small chart two or three times | Each copy lands in the middle of the view; names get " (1)", " (2)" | |
| 4 | Drag copies; use the arrow keys (Shift = 5) and the ← ↑ ↓ → buttons | Moves cell by cell; never leaves the chart completely | |
| 5 | Rotate, flip ↔ and flip ↕ on the main bar | The chosen chart turns in place | |
| 6 | Layers → drag ≡ to move a chart to the top / bottom | The order changes; the top one is drawn over the others | |
| 7 | Layers → hide, duplicate, delete, rename | Each works; Undo brings it back | |
| 8 | Modify → pick a color → draw on the chosen chart; draw with the background color; Done modifying | Only that chart changes; background makes see-through cells; the big chart is untouched | |
| 9 | Merge into chart → Merge | The chart looks the same; the inserted chart is gone from the list | |
| 10 | Undo once | It is back as before the merge | |
| 10b | Merge all → Merge, then Undo | Every shown inserted chart is merged (hidden ones stay); Undo brings them all back | |
| 10c | PC: arrows, rotate, flips, Modify and Merge buttons | All on one line under Add chart… | |
| 11 | Pen: draw an extra pattern on the big chart | Smooth; inserted charts stay on top | |

**B. On the phone**

| # | Do | Expect | OK? |
|---|---|---|---|
| 12 | Insert → Chart: all three rows fit without sideways scrolling | | |
| 13 | Drag an inserted chart with one finger; pinch to zoom | Drag moves it; two fingers still zoom | |
| 14 | Hold an arrow button | Keeps moving | |
| 15 | Layers: drag ≡ up and down with a finger | The row follows the finger; order changes on release | |
| 16 | Modify: palette appears; drawing paints the chosen chart | | |
| 17 | Merge into chart, then Undo | Merges; Undo brings it back | |

## Step 4.2 check (iPhone): projects in the Knit tab

1. Library → Charts → ⋯ on a chart → **Start knitting**. The Knit tab opens with the
   "New project" form; the chart, its name and its start side are filled in.
2. Tap **New yarn…**, add a yarn, save: it appears ticked in the form.
3. Tap **Start**. The tracker opens full screen (no tab bar). Tap **Next row** twice:
   "Row 3 / …".
4. Close the app completely (swipe it away), open it again, go to Knit: the project shows
   "Row 3 of … · …%" and "Opened …". Open it: still row 3.
5. Back to projects → hold the project (or ⋯): Rename, Duplicate, Restart progress, Update
   chart, Delete all work. Restart asks first and goes back to row 1.
6. Design → open a chart → gear (Chart settings) → **Start knitting with this chart**:
   the form opens in the Knit tab with that chart.
7. **New project** with "No chart (row counter only)", total rows 3: Next three times
   shows **Finished!**; Start works without a gauge ("Add a gauge" off).

## Step 4.3 check (iPhone): tracker chart view

Use a big chart (for example the 170 × 800 one) and a small one (15 × 15).
1. Start a project from the big chart (Flat, start side right, unit size 10). The tracker
   shows the bottom rows: row 1 near the bottom, outlined, with an accent tag "1" on the
   **right** pointing left. The first 10 stitches from the right are outlined.
2. Guide lines every 10 stitches counted from the right and every 10 rows from the
   bottom; row numbers on both sides, column numbers on top and bottom.
3. **Next row**: row 2's tag is on the **left** pointing right, the view jumps to the left
   edge, row 1 is dimmed.
4. One finger drags the chart around; two fingers pinch-zoom. Next row brings the view
   back to the current row.
5. Eye button (bottom right): the whole width fits; the current row is still outlined.
   Tap again: back to the working view.
6. Grid button (top right): cells turn square; tap again: true stitch shape. Close and
   reopen the project: view and cell shape are kept.
7. A shaped chart (missing stitches): missing cells are hatched; the outlined unit skips
   them.
8. Small chart (15 × 15): cells fill the width, the whole chart is centred.
9. Turn the phone sideways and back: the current row stays in view.

## Step 4.5 check (iPhone): keep awake, landscape

(The screen lock was removed after the owner's test.)

1. Settings → "Keep the screen on while knitting" on (default). Open the project as the
   Home Screen app and leave the phone alone longer than its auto-lock time: the screen
   stays on. Switch to another app and back: it still stays on. (Needs iOS 18.4+.)
   Close the project: the phone locks normally again.
2. Turn the phone to landscape: strip on top, chart on the left, panel on the right with
   the stitch counter (if on), Knitting / Done / Units info and ‹ Row Next › eye. Nothing
   needs pinching to reach. Back to portrait: the usual layout.

## Phase 4 test (S3)

1. On the PC: Settings → Back up everything.
2. On the iPhone: Settings → Choose a backup file → the PC zip. No duplicates appear.
3. Knit → New project on the 170 × 800 chart, Flat, start Right.
4. Work several rows: tick all units, Next; repeat 3–4 times. On a row, tick a few units
   and turn on the stitch counter (gear) and count a few stitches.
5. Check: row 1 and other odd rows run right → left (unit 1 on the right, ← arrows);
   even rows left → right. Guide lines every unit size; the row tag sits on the side the
   row starts.
6. Close the app fully (swipe it away) and open it again: Knit → the project shows
   "Flat · Row N / 800 · x %". Open it: the same row, ticked units and stitch count.

## Step 4.4 check (iPhone): unit strip and controls (after the owner's review)

1. Open a chart project. Top line: ← Back to projects, the name, a **gear** (no ⋯, no
   square-cell button).
2. Under it, the unit strip: one box per unit, each showing color runs like
   "■ 1 → □ 3 → ■ 1" in knitting order. The strip runs like the knitting: for a row
   started on the right, unit 1 is the rightmost box and the arrows point ←; on the next
   flat row unit 1 is on the left and arrows point →. Unit 1 is outlined. On a computer the boxes are
   centred; on the phone the strip scrolls and keeps the open unit in view.
3. Tap units: ✓, dimmed, same stitches fade on the chart. When all are done, **Next ›** is
   highlighted. Tap it: row 2, **no toast**. ‹ goes back to row 1.
4. Under the row counter: "23 stitches" and on a shaped chart the change "(−2)".
5. Eye button: every row except the current one disappears; the cell size and position
   do **not** change. Tap again: the whole chart is back.
6. Gear → Project settings:
   - Unit size 3 → Save: more, smaller boxes; ticks cleared.
   - "Show the stitch counter" on → Save: − 0 + appears at the top (off by default for
     chart projects; on by default for a new row-counter project).
   - "Split rows into units" off → Save: one box with the whole row's runs, nothing to
     tick, Next always highlighted.
   - Go to row 7 → Go: the tracker jumps there.
   - Restart progress → confirm: back to row 1.
   - Knitting Flat ↔ Loop → Save: on row 2 the strip flips direction (loop rows all start
     on the start side).
   - Update chart (after changing the source chart in Design) → confirm: the tracker shows
     the new chart. If the source chart was deleted, the button is greyed with a note.
7. (Removed in the fourth review: there is no auto-advance any more; tick the last unit,
   then tap Next yourself.)
8. Close and reopen the app: row, ticked units, unit settings and counter are restored.
9. Knit tab list: every project (chart or row counter) shows "Flat/Loop · Row 3 / 40 · 5 %"
   (row counters without a total: "Flat · Row 3") and "Opened …". ⋯ shows only Rename,
   Duplicate, Delete.

## Phase 5 test (all extras; iPhone unless noted)

Tags and row counter (5.2)
1. Open a chart project. Tag button (next to the gear) opens **Tags & notes** → + Add →
   "Tag from row N" → type "Heart" → Save. Close the sheet, tap Next a few times: a "Heart"
   chip sits under the row counter and a bar beside the chart grows with each row.
2. Tag button again: "Heart · Rows 1–4 (open)" → "Close at row 4". Tap the tag: change
   its name, give it a color, change the rows, Save; the bar follows. Try "Add a tag with
   rows…" for rows 8–12. Delete one tag.
3. Knit → New project with "No chart": big − Row +, and under it **Tags & notes** with
   + Add. Add → "Note at row 1" → "Cast on 64" → Save: the note is in the list and shown
   as a highlighted line while you are on row 1; tap + and it disappears, − brings it back.
   Add a tag the same way. Tap a note: change its text or row, or delete it.
   Gear → Total rows 40 → Save: "of 40" appears. Gear → Project notes: write something,
   Save, reopen the gear: it is kept. Close and reopen the app: row, total, tags and notes
   are kept. The project list shows "Flat · Row 3 / 40 · 5 %".

Stockinette preview (5.3)
4. Open a chart in Design → Preview button (top right): V stitches in true proportions.
   Pinch to zoom, one finger to pan, Fit. Zoomed far out the V's become plain blocks.
5. "Stitches upside down": every V points up, but the picture itself stays the same way
   up (the heart is not turned over). Flip horizontal mirrors it. With a gauge there is a scale bar.
   Try it on the 170 × 800 chart: panning and zooming stay smooth.

Pixel art (5.4, 5.5)
6. Design → Import pixel art → choose a small pixel-art picture from Photos.
7. The frame starts around the whole picture with four large round corner handles, all
   fully visible. Pinch to zoom the page in, drag a corner, then pinch out again: two
   fingers always zoom (also when they start on the picture); one finger moves the frame. Drag the frame over the artwork; drag a corner to resize. Next: the detected size is
   offered ("Use the detected size"). Try "the most common color" and fewer colors.
8. Colors: tap one color, then another → they merge. Link a color to a yarn, choose the
   background. Gauge (or Skip), name, keep the reference image → Create chart: the chart
   opens in the editor with the picture faintly over it.

Library (5.6)
9. The bottom bar reads Design, Knit, Library, Settings, and the app opens on Design.
   Design lists every chart (the Library now has only Yarns and Gauges); every row has a
   small picture of the chart in true proportions.
10. The chart list in Design works like folders on a computer: + New folder → "Hats"; try "Hats"
    again (refused with the reason); "hats" is allowed. The main list shows the folders
    (folder icon, "1 chart", "Edited …") and then only the charts in no folder.
    Chart ⋯ → Move to folder… → Hats: the chart leaves the main list. Tap Hats: "‹ Charts",
    the name and ⋯ on top, its charts below; ‹ Charts goes back. Searching from the main
    list also finds charts inside folders ("In folder Hats"). Folder ⋯ (or hold) → Rename,
    Delete (its charts go back to the main list).

Statistics and PNG (5.7)
11. In the editor: gear → Statistics: stitches and % per color (yarn names when linked).
12. Gear → Export PNG → keep all four on → Export: the Share sheet opens → Save Image.
    In Photos the picture has the grid, guide lines, numbers on all sides and the color
    key, with stitches in their true shape. Try again with everything off.
13. (PC) Export PNG downloads a file named after the chart.

Project actions and finished projects (owner's review after the Phase 5 build)
14. Open a chart project → gear: under "Project" three buttons look and work the same:
    Update chart, Finish project, Restart progress, each with a line saying what it does
    and a confirmation. Finish → confirm → "Project finished", the tracker shows Finished!
    and Finish is greyed. Restart → confirm → row 1 again.
15. Knit list: projects being knitted on top; finished ones under "Finished" at the bottom.
16. New project with "No chart": there is no "Row 1 starts at" choice. A row counter
    without a total can be finished too: it ends at the row shown (e.g. Finished 3 / 3).
17. Finish a project (gear → Finish, or + / Next past the last row): "Project finished"
    asks for a note to the project. Write one → Save note: it is in gear → Project notes.
    Cancel also works and asks nothing more.
Third review (folders for projects, yarn colors)
18. Open the app after updating: every chart, yarn and project from before is still there
    (the stored data is upgraded to shape 2). Library → Yarns: each yarn shows "1 color".
19. Edit a yarn → + Add color → a second color and a name (e.g. Red) → Save: "2 colors"
    and two swatches. New chart → colors: "Yarn · White" and "Yarn · Red" are separate
    choices. Same in the editor's palette (From yarn), the pixel-art import and New project.
20. Remove a color that a chart uses → Save asks first; the chart keeps the color.
21. Design → open a folder: no New chart / Import buttons; ‹ Charts brings them back.
22. Knit → + New folder → "Socks"; project ⋯ → Move to folder… → Socks. The main list
    shows the folder (2 projects, Edited …) then the projects in no folder. Inside the
    folder: projects being knitted first, "Finished" at the bottom. Folder ⋯ → Rename,
    Delete (its projects go back to the main list). Design does not show "Socks".
23. In a project with the stitch counter on, the counter reads "Stitches − 0 +".
Fourth review (folders in folders, selection, delete, notes)
24. Design → open a folder → + New folder "Winter": it appears inside. Open it: the back
    button says "‹ <the folder above>". Ten levels deep, the New folder button is replaced
    by a note.
25. Folder ⋯ → Move to folder…: a tree of folders; the folder itself and folders inside it
    are greyed ("Not into itself"). Move it to the main list and back.
26. Delete a folder that holds a folder and charts: they all move up one level.
27. Design → Select → tick two charts → Move… → pick a folder: both move. Select → tick →
    Delete → confirm: both are gone. Same in Knit with projects.
28. Editor gear → Delete chart → confirm: back on the Design list, the chart is gone.
    Tracker gear → Delete project → confirm: back on the Knit list, the project is gone.
29. Finish a project with project notes: the notes show at the top of the tracker; tap
    them to edit in the settings.
30. Tick every unit of a row: the tracker stays on that row (no auto-advance); Settings
    has no "Go to the next row" switch.
31. Import pixel art → after the crop step: width, height and "Colors at most" are empty
    and Next is off until all three are filled in (colors 2 to 64).
Fifth review (bin, default gauge, saving on a computer)
32. Library: a yarn with one gauge (e.g. DK, 3.5 mm). New chart → pick two colors of that
    yarn → the Gauge step shows that gauge chosen, with a line saying why; change it to
    Stitches & rows and the line goes. A yarn with two different gauges: nothing chosen.
33. On the PC: Settings → Back up everything → the zip lands in Downloads (no dialog).
    Editor gear → Export PNG → Export → the picture lands in Downloads.
34. On the iPhone the Share sheet still opens for both.
35. Delete a chart, a project, a yarn used by a chart, and a gauge: each confirmation says
    it goes to Recently deleted. Settings → Recently deleted → Open: all four, "Removed
    for good in 7 days". Restore the yarn: the chart's color shows the yarn again.
    Delete now / Empty Recently deleted ask first, then remove for good.

Owner's sixth review (2026-12-09):

36. Double-knitting chart → Transform → **Reverse colors**: every stitch swaps color;
    Undo brings it back. Simple charts do not show the button.
37. Pen → **Clear chart** (right end of the options row) asks, then clears. Transform no
    longer has Clear.
38. Palette → Edit a color → type a color already in the palette: the message appears
    inside the sheet, Save is grey. New chart → Colors → add the same color twice: the
    message appears in that step.
39. Insert → Chart → Add chart…: type part of a name, the list narrows; a name that no
    chart has says so. Choose an inserted chart → **Delete** removes it; Undo restores it.
40. Open a folder in Design → **New chart** → choose Blank chart or From a pixel-art
    picture; the new chart is in that folder.
41. PC browser: make a change, then close the tab → the browser asks "Leave site?".
    After Settings → Back up everything, closing does not ask. (iPhone: never asks.)

## Owner's seventh review check (2026-12-11; iPhone unless noted)

Reverse colors
1. Open a double-knitting chart → Transform → **Reverse colors**: the stitches swap and the
   palette's locked **Background** swatch is now the other color. Undo brings both back.

Folders (Design and Knit)
2. Design: search and "Sort by" are at the very top. Make a folder with a folder inside it;
   open both. Under the search there is a bar with a large "‹ <folder above>" and ⋯; the
   folder name is a big title below it. The bar stays at the top when the list scrolls.
3. Slide the list from left to right with one finger: it follows the finger and goes up one
   folder; a short or mostly up-down slide does nothing. In Safari (not the Home Screen app)
   the swipe from the very left edge is Safari's own back, which also goes up one folder.
4. Open a chart inside a folder, go Back: you are in the same folder. Switch to Knit and
   back to Design: same folder. Tap **Design** in the tab bar while on Design: main list.
5. Knit: the same bar, swipe and search/sort (Last opened / Name); searching from the main
   list finds projects in every folder ("In …" under each).
6. **PC (Chrome or Edge, window wider than 720 px):** the bar shows ‹ and the path
   "Charts › A › B"; click "Charts" or "A" to jump there. The browser's back button and the
   mouse back button go up one folder.

Backup folder (PC only: Chrome or Edge)
7. Settings → Backup → "Backup folder on this computer" → **Choose folder…** → pick a folder,
   allow editing. Back up everything: the toast says "Saved … in “<folder>”" and the zip is
   in that folder (no download).
8. Tick **Back up automatically**. Change something in a chart, wait about a minute (or
   switch to another tab): a `knitgrid-auto-…zip` appears; "Last automatic backup" shows the
   time. Only the newest 10 automatic files stay.
9. Close the browser, open KnitGrid again: the folder is still named. If the browser asks
   again, the card shows **Allow**; choose "Allow on every visit" when the browser offers it.
10. On the iPhone this card is not shown (Safari cannot save into folders); backups still go
    to the Share sheet.

Flat double knitting
11. Knit → New project from a double-knitting chart, Flat. Row 1: the strip shows the chart's
    colors. Next → row 2: "Wrong-side row: colors as you see them from the back" and every
    color in the strip is the other one; the chart itself is unchanged. Loop projects never
    show this.

Double-sided projects
12. Knit → New project → pick the front chart → Project: **Double-sided (two charts)** → Back
    chart. With a DK or two-color back chart, "Reverse the back chart's colors" is offered
    (on by default); with a 3-color chart a line says it cannot be reversed. A chart of
    another size or with missing stitches shows the reason and Start stays off.
13. Start: the chart is twice as wide (each front stitch next to its back stitch). The strip
    shows stitch pairs as two-color swatches with counts, e.g. [white|pink] 4 ← [white|white] 1;
    a unit of 5 covers 10 stitches; "16 stitches" counts real stitches.
14. **Front / Together / Back** under the strip: Front shows the front chart, Back the back
    chart as drawn (reversed if chosen), each with the current row and unit marked.
15. Gear → Update chart after editing the front or back chart in Design: both are read again.
