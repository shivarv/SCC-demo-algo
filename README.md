# Graph Algorithm Demos

Interactive 3D (three.js) visualisations of graph cycle detection. Static site, no backend.

| Path | Demo |
| --- | --- |
| `/` | Home page listing all demos |
| `/sccs-demo/` | Tarjan's SCC: circular dependencies in a React import graph (React + three.js) |
| `/dfs-cycle-detection/` | DFS cycle detection: edge-list or random graph, back edges, cycles in red, rest in green (vanilla three.js) |

## Develop
```bash
npm install
npm run dev      # http://localhost:5173/  (demos at /sccs-demo/ and /dfs-cycle-detection/)
npm run build    # static site in dist/
```
Pushing to `main` deploys `dist/` to GitHub Pages (`.github/workflows/deploy.yml`).

## Layout
- `index.html`, `src/home/`: home page (the demo list lives in `src/home/main.js`)
- `sccs-demo/index.html`, `src/sccs-demo/`: SCC demo
- `dfs-cycle-detection/index.html`, `src/dfs-cycle-detection/`: DFS demo

To add a demo: create `<name>/index.html` + `src/<name>/`, add it to `build.rollupOptions.input` in `vite.config.js`, and add a card to `DEMOS` in `src/home/main.js`.
