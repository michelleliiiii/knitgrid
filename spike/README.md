# Phase 0: touch spike

One throwaway page to check that drawing and zooming feel right on the real
iPhone before the full app is built. Nothing is saved: reloading clears it.

## Try it on the PC

Double-click `index.html`.

- Draw: left button. Pan: Space + drag, middle drag, or scroll.
- Zoom: Ctrl + wheel, or `+` / `-`. Fit: `0`.
- Pen `P`, eraser `E`, undo `Ctrl+Z`, redo `Ctrl+Y`.

## Try it on the iPhone

The phone and the PC must be on the same Wi-Fi. In Anaconda Prompt:

```bat
conda activate knit
cd /d C:\Users\surface\Documents\MyFiles\3-Coding\8_knitting\knitgrid
python -m http.server 8000 --directory spike
```

If Windows Firewall asks, allow it on **private** networks only. In a second
window, run `ipconfig` and find the Wi-Fi adapter's **IPv4 Address**. On the
iPhone open `http://THAT-ADDRESS:8000` in Safari. Press Ctrl+C on the PC when
finished.

## Checklist

Use 170 x 800 and press **Pattern** first.

| # | Check | OK? |
|---|---|---|
| 1 | Pinch zoom and two-finger pan are smooth | |
| 2 | One finger draws a line with no gaps | |
| 3 | Two fingers never leave a mark | |
| 4 | The page never scrolls, bounces, zooms or selects text | |
| 5 | Undo and redo are correct | |
| 6 | Single cells are easy to hit after zooming in | |
| 7 | Rotating the phone keeps the layout usable | |
| 8 | Repeat 1 to 3 on 15 x 15 and 45 x 45 | |

The line under the top buttons shows the frame rate of your last gesture.
About 60 fps is the target (plan section 8). Note the number you see.
