import './style.css';

// Add a new demo here: it gets a card on the home page.
const DEMOS = [
  {
    href: './sccs-demo/',
    title: "SCCs — Tarjan's Algorithm",
    tagline: 'Find circular dependencies in a React project',
    description:
      'Edit a small React codebase in the browser. Its import graph is drawn in 3D, then Tarjan’s algorithm walks it step by step and groups files into strongly connected components. Every component with more than one file is a circular dependency and is coloured red. You can also collapse the graph into its condensed DAG.',
    tags: ['Tarjan', 'SCC', 'Directed graph', 'React', 'three.js'],
    art: sccArt,
    accent: '#ff3b5c',
  },
  {
    href: './dfs-cycle-detection/',
    title: 'DFS Cycle Detection',
    tagline: 'Back edges, live in 3D',
    description:
      'Type an edge list or generate a random graph (with or without cycles). The graph settles into a 3D layout, then depth-first search runs with the classic colouring: every node goes white (unvisited) → gray (on the stack) → black (finished). Turn on step-by-step to walk through it one move at a time, forwards and backwards, with an explanation of each step. A back edge to a node still on the stack means a cycle. At the end every node and edge on a cycle is red and the rest is green. Works for directed and undirected graphs.',
    tags: ['DFS', 'White / Gray / Black', 'Back edges', 'Directed / Undirected', 'three.js'],
    art: dfsArt,
    accent: '#2fd27a',
  },
];

// ---------- card illustrations (animated SVG) ----------
function node(x, y, cls = '', delay = 0, r = 11) {
  return `<circle class="n ${cls}" cx="${x}" cy="${y}" r="${r}" style="animation-delay:${delay}s"/>`;
}
function edge(x1, y1, x2, y2, cls = '', delay = 0, arrow = true) {
  // shorten so the line ends at the circle rim
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), k = 13 / L;
  return `<line class="e ${cls}" x1="${x1 + dx * k}" y1="${y1 + dy * k}" x2="${x2 - dx * (k + 0.02)}" y2="${y2 - dy * (k + 0.02)}" ${arrow ? 'marker-end="url(#arr-' + (cls.includes('hot') ? 'hot' : 'cool') + ')"' : ''} style="animation-delay:${delay}s"/>`;
}
const defs = `
  <defs>
    <marker id="arr-cool" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#5b6b8c"/></marker>
    <marker id="arr-hot" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#ff3b5c"/></marker>
    <radialGradient id="glow"><stop offset="0" stop-color="#ff3b5c" stop-opacity=".45"/><stop offset="1" stop-color="#ff3b5c" stop-opacity="0"/></radialGradient>
    <radialGradient id="glow2"><stop offset="0" stop-color="#5b9dff" stop-opacity=".35"/><stop offset="1" stop-color="#5b9dff" stop-opacity="0"/></radialGradient>
  </defs>`;

function sccArt() {
  // three components: a red 3-cycle, a red 2-cycle, and blue singletons in a DAG
  const P = { a: [80, 60], b: [140, 45], c: [118, 110], d: [240, 70], e: [290, 120], f: [215, 150], g: [330, 50], h: [175, 185] };
  const E = (u, v, cls, d) => edge(...P[u], ...P[v], cls, d);
  return `<svg viewBox="0 0 400 220" class="scc">${defs}
    <ellipse cx="113" cy="72" rx="70" ry="60" fill="url(#glow)" class="halo"/>
    <ellipse cx="265" cy="95" rx="62" ry="52" fill="url(#glow)" class="halo" style="animation-delay:.6s"/>
    <ellipse cx="300" cy="140" rx="90" ry="80" fill="url(#glow2)"/>
    ${E('a', 'b', 'hot spin')}${E('b', 'c', 'hot spin')}${E('c', 'a', 'hot spin')}
    ${E('d', 'e', 'hot spin')}${E('e', 'd', 'hot spin', 0.3)}
    ${E('c', 'f', '')}${E('b', 'd', '')}${E('d', 'g', '')}${E('f', 'h', '')}${E('e', 'f', '')}
    ${node(...P.a, 'hot', 0)}${node(...P.b, 'hot', 0.2)}${node(...P.c, 'hot', 0.4)}
    ${node(...P.d, 'hot2', 0.1)}${node(...P.e, 'hot2', 0.3)}
    ${node(...P.f, 'cool')}${node(...P.g, 'cool')}${node(...P.h, 'cool')}
    <text x="113" y="18" class="lbl">SCC #1</text><text x="265" y="30" class="lbl">SCC #2</text>
  </svg>`;
}

function dfsArt() {
  // DFS visits nodes in order, then a back edge (E -> B) flashes red; final colours stick
  const P = { A: [60, 110], B: [140, 60], C: [230, 45], D: [300, 95], E: [215, 135], F: [140, 170], G: [320, 175] };
  const order = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const red = new Set(['B', 'C', 'D', 'E']);
  const t = (k) => 0.5 + k * 0.55;
  const tree = [['A', 'B'], ['B', 'C'], ['C', 'D'], ['D', 'E'], ['A', 'F'], ['D', 'G']];
  return `<svg viewBox="0 0 400 220" class="dfs">${defs}
    ${tree.map(([u, v], k) => edge(...P[u], ...P[v], `tree ${red.has(u) && red.has(v) ? 'end-red' : 'end-green'}`, t(order.indexOf(v)) - 0.1)).join('')}
    ${edge(...P.E, ...P.B, 'back hot', t(4) + 0.35)}
    ${edge(...P.F, ...P.E, 'tree end-green', t(5) + 0.2)}
    ${order.map((k, i) => node(...P[k], `visit ${red.has(k) ? 'end-red' : 'end-green'}`, t(i), 12)).join('')}
    ${order.map((k) => `<text x="${P[k][0]}" y="${P[k][1] + 4}" class="nl">${k}</text>`).join('')}
    <text x="200" y="210" class="cap">back edge E → B ⇒ cycle B → C → D → E</text>
  </svg>`;
}

// ---------- cards ----------
const cards = document.getElementById('cards');
cards.innerHTML = DEMOS.map(
  (d, i) => `
  <a class="card" href="${d.href}" style="--accent:${d.accent}; animation-delay:${0.1 + i * 0.12}s">
    <div class="art">${d.art()}</div>
    <div class="body">
      <h2>${d.title}</h2>
      <div class="tagline">${d.tagline}</div>
      <p>${d.description}</p>
      <div class="tags">${d.tags.map((t) => `<span>${t}</span>`).join('')}</div>
      <div class="open">Open demo <b>→</b></div>
    </div>
  </a>`,
).join('');

// ---------- animated background: drifting graph ----------
const cv = document.getElementById('bg');
const ctx = cv.getContext('2d');
let W, H, pts;
function resize() {
  const dpr = Math.min(devicePixelRatio, 2);
  W = innerWidth;
  H = innerHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const n = Math.round(Math.min(90, (W * H) / 16000));
  pts = Array.from({ length: n }, () => ({
    x: Math.random() * W, y: Math.random() * H,
    vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
    hot: Math.random() < 0.12,
  }));
}
addEventListener('resize', resize);
resize();
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame() {
  ctx.clearRect(0, 0, W, H);
  for (const p of pts) {
    if (!reduce) {
      p.x += p.vx;
      p.y += p.vy;
    }
    if (p.x < 0 || p.x > W) p.vx *= -1;
    if (p.y < 0 || p.y > H) p.vy *= -1;
  }
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 140) {
        const hot = a.hot && b.hot;
        ctx.strokeStyle = hot ? `rgba(255,59,92,${0.5 * (1 - d / 140)})` : `rgba(109,139,255,${0.22 * (1 - d / 140)})`;
        ctx.lineWidth = hot ? 1.4 : 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  for (const p of pts) {
    ctx.fillStyle = p.hot ? '#ff3b5c' : '#6d8bff';
    ctx.globalAlpha = p.hot ? 0.9 : 0.55;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.hot ? 2.6 : 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (!reduce) requestAnimationFrame(frame);
}
frame();
