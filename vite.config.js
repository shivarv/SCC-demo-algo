import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Multi-page site:
//   /                      -> hub listing all demos
//   /sccs-demo/            -> Tarjan's SCC dependency-cycle demo (React)
//   /dfs-cycle-detection/  -> DFS cycle detection in 3D (vanilla three.js)
// base './' = relative asset paths, so dist/ works at https://<user>.github.io/<any-repo-name>/
const root = dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 700, // three.js is ~510 kB and shared by both demos
    rollupOptions: {
      input: {
        home: resolve(root, 'index.html'),
        sccs: resolve(root, 'sccs-demo/index.html'),
        dfs: resolve(root, 'dfs-cycle-detection/index.html'),
      },
    },
  },
});
