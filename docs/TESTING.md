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
| 1 | Library → Backup → **Back up everything**: the Share sheet opens; choose **Save to Files** and save the zip. If a "Your backup is ready" box appears instead, tap **Save** | |
| 2 | Backup now says "Last full backup: …" with today's time | |
| 3 | Settings → **Delete all data** → Continue → Delete all data: Yarns and Gauges are empty | |
| 4 | Library → Backup → **Choose a backup file…** → pick the zip from Files: the report says e.g. "3 added"; yarns and gauges are back | |
| 5 | Import the same zip again: the report says "… already here (skipped)"; nothing appears twice | |
| 6 | Settings → Language → 简体中文: the whole app switches at once; close and reopen the app: still Chinese. Switch back | |
| 7 | Settings → Units → Inches: chart sizes in the Library use inches | |
| 8 | Settings → Storage shows whether storage is protected and how much is used | |
| 9 | Open the app in a normal Safari tab (not the Home Screen icon): a banner suggests adding it to the Home Screen; "Not now" hides it for good | |
| 10 | Backup reminder: cannot be forced on the phone quickly; it was checked in the browser (appears 7 days after the last backup when data changed since) | |
| 11 | Airplane mode: the app still opens and backups still work | |
