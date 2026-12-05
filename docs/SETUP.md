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

## Rules

- `-n knit` on every `conda install` keeps `base` untouched.
- The app's JavaScript packages will be installed with `npm install` inside
  the `knitgrid` folder, into `knitgrid\node_modules`. This starts in
  Phase 1, when `package.json` exists.
- Do not use `npm install -g`.
