// ---------- Parsing ----------
// Accepts one edge per line (or separated by , or ;):
//   A -> B     A - B     A B     A B C (chain A->B->C)     X (isolated node)
// Lines starting with # are comments.
export function parseGraph(text) {
  const ids = new Map();
  const edges = [];
  const add = (name) => {
    if (!ids.has(name)) ids.set(name, ids.size);
    return ids.get(name);
  };
  const chunks = text
    .split('\n')
    .map((l) => l.replace(/#.*$/, '')) // strip comments first
    .join('\n')
    .split(/[\n,;]+/);
  for (const raw of chunks) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/\s*(?:->|→|=>|--|-|\s)\s*/).filter(Boolean);
    if (parts.length === 1) {
      add(parts[0]);
      continue;
    }
    for (let i = 0; i < parts.length - 1; i++) {
      edges.push({ from: add(parts[i]), to: add(parts[i + 1]) });
    }
  }
  return { labels: [...ids.keys()], edges };
}

// Remove duplicate edges (direction-aware for directed graphs).
export function dedupeEdges(edges, directed) {
  const seen = new Set();
  const out = [];
  for (const e of edges) {
    const key = directed || e.from <= e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ from: e.from, to: e.to });
  }
  return out;
}

// ---------- Random graphs ----------
const NAMES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

export function randomGraphText(directed, acyclic) {
  const n = rand(7, 14);
  const names = NAMES.slice(0, n);
  // random topological order
  const order = [...names].sort(() => Math.random() - 0.5);
  const lines = [];
  const has = new Set();
  const push = (a, b) => {
    const k = directed ? a + b : [a, b].sort().join('');
    if (a === b || has.has(k)) return false;
    has.add(k);
    lines.push(`${a} ${directed ? '->' : '-'} ${b}`);
    return true;
  };

  // spanning tree / forest backbone (always acyclic)
  for (let i = 1; i < n; i++) {
    if (Math.random() < 0.9) push(order[rand(0, i - 1)], order[i]);
  }
  if (directed) {
    // extra forward edges keep a DAG
    const extra = rand(1, Math.ceil(n / 3));
    for (let k = 0; k < extra; k++) {
      const i = rand(0, n - 2);
      push(order[i], order[rand(i + 1, n - 1)]);
    }
  }
  if (!acyclic) {
    // add 1-3 edges that close cycles
    const c = rand(1, 3);
    for (let k = 0; k < c; k++) {
      const j = rand(1, n - 1);
      const i = rand(0, j - 1);
      // directed: backward edge (later -> earlier); undirected: any extra edge
      push(order[j], order[i]);
    }
  }
  // isolated nodes still show up
  for (const nm of names) if (!lines.some((l) => l.split(/\s+/).includes(nm))) lines.push(nm);
  return lines.join('\n');
}

// ---------- DFS (records every step for animation) ----------
// Step types: root, enter, tree, back (cycle found), skip (forward/cross/visited), exit
export function dfsSteps(n, edges, directed) {
  const adj = Array.from({ length: n }, () => []);
  edges.forEach((e, id) => {
    adj[e.from].push({ to: e.to, id });
    if (!directed && e.from !== e.to) adj[e.to].push({ to: e.from, id });
  });

  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Array(n).fill(WHITE);
  const parent = new Array(n).fill(-1);
  const parentEdge = new Array(n).fill(-1);
  const classified = new Set();
  const steps = [];

  for (let s = 0; s < n; s++) {
    if (color[s] !== WHITE) continue;
    steps.push({ type: 'root', node: s });
    color[s] = GRAY;
    steps.push({ type: 'enter', node: s });
    const stack = [{ u: s, i: 0 }];

    while (stack.length) {
      const top = stack[stack.length - 1];
      const u = top.u;
      if (top.i < adj[u].length) {
        const { to: v, id } = adj[u][top.i++];
        if (classified.has(id)) continue; // undirected: other side of an edge already seen
        if (!directed && id === parentEdge[u]) continue; // don't go back along the tree edge
        classified.add(id);

        if (color[v] === WHITE) {
          parent[v] = u;
          parentEdge[v] = id;
          steps.push({ type: 'tree', edge: id, from: u, to: v });
          color[v] = GRAY;
          steps.push({ type: 'enter', node: v });
          stack.push({ u: v, i: 0 });
        } else if (color[v] === GRAY) {
          // Back edge to a node on the current DFS stack => cycle v ~> u -> v
          const cycleNodes = [v];
          const cycleEdges = [id];
          const path = [];
          let x = u;
          while (x !== v) {
            path.push(x);
            cycleEdges.push(parentEdge[x]);
            x = parent[x];
          }
          cycleNodes.push(...path.reverse());
          steps.push({ type: 'back', edge: id, from: u, to: v, cycleNodes, cycleEdges });
        } else {
          steps.push({ type: 'skip', edge: id, from: u, to: v });
        }
      } else {
        color[u] = BLACK;
        steps.push({ type: 'exit', node: u });
        stack.pop();
      }
    }
  }
  return steps;
}

// ---------- Exact "cycle area" ----------
// Directed:   an edge lies on some cycle  <=> both ends are in the same SCC (Tarjan).
// Undirected: an edge lies on some cycle  <=> it is NOT a bridge (DFS low-link).
// Returns { nodes:Set, edges:Set } of everything that belongs to at least one cycle.
export function cycleRegion(n, edges, directed) {
  const cycEdges = new Set();
  if (directed) {
    const comp = tarjanSCC(n, edges);
    edges.forEach((e, id) => {
      if (comp[e.from] === comp[e.to]) cycEdges.add(id);
    });
  } else {
    const bridges = findBridges(n, edges);
    edges.forEach((_, id) => {
      if (!bridges.has(id)) cycEdges.add(id);
    });
  }
  const cycNodes = new Set();
  for (const id of cycEdges) {
    cycNodes.add(edges[id].from);
    cycNodes.add(edges[id].to);
  }
  return { nodes: cycNodes, edges: cycEdges };
}

function tarjanSCC(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  edges.forEach((e) => adj[e.from].push(e.to));
  let idx = 0, c = 0;
  const index = new Array(n).fill(-1), low = new Array(n).fill(0);
  const onStack = new Array(n).fill(false), comp = new Array(n).fill(-1);
  const st = [];
  const strong = (v) => {
    index[v] = low[v] = idx++;
    st.push(v);
    onStack[v] = true;
    for (const w of adj[v]) {
      if (index[w] === -1) {
        strong(w);
        low[v] = Math.min(low[v], low[w]);
      } else if (onStack[w]) low[v] = Math.min(low[v], index[w]);
    }
    if (low[v] === index[v]) {
      let w;
      do {
        w = st.pop();
        onStack[w] = false;
        comp[w] = c;
      } while (w !== v);
      c++;
    }
  };
  for (let v = 0; v < n; v++) if (index[v] === -1) strong(v);
  return comp;
}

function findBridges(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  edges.forEach((e, id) => {
    adj[e.from].push({ to: e.to, id });
    if (e.from !== e.to) adj[e.to].push({ to: e.from, id });
  });
  let t = 0;
  const disc = new Array(n).fill(-1), low = new Array(n).fill(0);
  const bridges = new Set();
  const go = (u, pe) => {
    disc[u] = low[u] = t++;
    for (const { to: v, id } of adj[u]) {
      if (id === pe) continue;
      if (disc[v] === -1) {
        go(v, id);
        low[u] = Math.min(low[u], low[v]);
        if (low[v] > disc[u]) bridges.add(id);
      } else low[u] = Math.min(low[u], disc[v]);
    }
  };
  for (let u = 0; u < n; u++) if (disc[u] === -1) go(u, -1);
  return bridges;
}
