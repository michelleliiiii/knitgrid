# Setup (Windows, conda environment `knit`)

Run these in **Anaconda Prompt**. It opens in `base`, so always activate
`knit` first.

```bat
conda activate knit
```

The prompt must now start with `(knit)`.

## Phase 0: only Python is needed

```bat
python --version
```

If Python is not found, install it into `knit`:

```bat
conda install -n knit python
```

## Phase 1 onward: Node.js

```bat
conda install -n knit -c conda-forge nodejs
conda activate knit
where node
node --version
npm --version
```

The first line printed by `where node` should be inside
`miniconda3\envs\knit`.

Installed: Node 26, npm 11.

## Install the app's packages

```bat
conda activate knit
cd /d C:\Users\surface\Documents\MyFiles\3-Coding\8_knitting\knitgrid
npm install
```

Then see the command table in [README.md](../README.md).

## Try the app on the iPhone over Wi-Fi (layout only)

```bat
npm run build
npm run preview:lan
```

Open the `Network:` address it prints (for example `http://192.168.x.x:4173`)
in Safari on the iPhone. Over plain `http://` to another device, iOS does not
run the service worker, so offline use and a proper Home Screen install
need the app to be served over HTTPS (for example GitHub Pages).

## Rules

- `-n knit` on every `conda install` keeps `base` untouched.
- The app's JavaScript packages are installed with `npm install` inside
  the `knitgrid` folder, into `knitgrid\node_modules`.
- Do not use `npm install -g`.

## Publish to GitHub Pages (HTTPS, for real iPhone testing)

`.github/workflows/deploy.yml` builds the app and publishes it to
**https://michelleliiiii.github.io/knitgrid/** on every push to `main`.

One-time setup on github.com:

1. GitHub Pages on a free account only works for **public** repositories
   (private ones need GitHub Pro). The published site is always public.
2. Repository **Settings → Pages → Build and deployment → Source:**
   choose **GitHub Actions**.
3. After a push, the **Actions** tab shows the "Deploy to GitHub Pages" run.
   When it is green the site is live. A run can also be started by hand there
   (Run workflow).

All data stays on the device (IndexedDB); the site only serves the app files.

## iPhone test: installed app (step 1.1)

1. In Safari open https://michelleliiiii.github.io/knitgrid/ and wait for
   "KnitGrid now works offline." Tap **OK**.
2. Share → **Add to Home Screen**. Open KnitGrid from the icon.
3. Check: the icon and name look right; the app opens full screen with no
   Safari bars; the tab bar sits above the home indicator; the title is
   below the notch / Dynamic Island.
4. Tap all four tabs. Reload-free switching; the selected tab is highlighted.
5. Try to scroll, bounce, double-tap-zoom or long-press text: nothing moves
   or gets selected.
6. Rotate to landscape: the tabs move to a left sidebar (if the screen is
   720 px or wider) or stay at the bottom; nothing is cut off.
7. Close the app (swipe it away), turn on **airplane mode**, open it again:
   it still loads.
8. With the iPhone set to Dark Mode, the app is dark; in Light Mode, light.
9. If the iPhone language is Chinese, the tabs show 资料库 / 设计 / 编织 / 设置.
