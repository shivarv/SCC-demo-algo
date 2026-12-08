import './style.css';
import { GraphView, COLORS } from './view.js';
import { parseGraph, dedupeEdges, randomGraphText, dfsSteps, cycleRegion } from './graph.js';

const $ = (id) => document.getElementById(id);
const input = $('graphInput');
const directedBox = $('directed');
const stepModeBox = $('stepMode');
const speed = $('speed');
const status = $('status');
const logEl = $('log');
const playBtn = $('play');
const explainEl = $('explain');
const counterEl = $('counter');
const chipsEl = $('chips');
const stackEl = $('stack');

const view = new GraphView($('canvas'));

const SAMPLE = `# one edge per line:  A -> B   (or A - B, A B, A B C for a chain)
A -> B
B -> C
C -> D
D -> B
A -> E
E -> F
F -> G
G -> H
H -> F
C -> I
I -> J`;
input.value = SAMPLE;

// state.i = number of steps applied so far (0 = nothing yet, steps.length = finished)
let state = null;
let playing = true;

function setStatus(text, kind = '') {
  status.textContent = text;
  status.className = 'status ' + kind;
}

function setPlaying(p) {
  playing = p;
  playBtn.textContent = p ? '❚❚ Pause' : '▶ Play';
}

function start() {
  const directed = directedBox.checked;
  const parsed = parseGraph(input.value);
  if (!parsed.labels.length) {
    setStatus('Enter at least one node or edge.', 'warn');
    return;
  }
  const edges = dedupeEdges(parsed.edges, directed);
  view.setGraph(parsed.labels, edges, directed);
  view.controls.autoRotate = $('rotate').checked;
  const n = parsed.labels.length;
  state = {
    phase: 'layout',
    labels: parsed.labels,
    edges,
    directed,
    steps: [...dfsSteps(n, edges, directed), { type: 'final', region: cycleRegion(n, edges, directed) }],
    i: 0,
    acc: 0,
  };
  setPlaying(!stepModeBox.checked);
  setStatus(`Drawing graph: ${n} nodes, ${edges.length} edges…`);
  show(0);
}

// ---------- replay model ----------
// Rebuild the DFS state after the first k steps. Replaying from scratch makes
// stepping backwards trivial and keeps the picture exactly in sync with the log.
function modelAt(k) {
  const n = state.labels.length;
  const m = {
    color: new Array(n).fill('W'),
    stack: [],
    edgeKind: new Map(),
    cycNodes: new Set(),
    cycEdges: new Set(),
    cycles: 0,
    final: null,
    log: [],
  };
  for (let s = 0; s < k; s++) {
    const st = state.steps[s];
    switch (st.type) {
      case 'enter':
        m.color[st.node] = 'G';
        m.stack.push(st.node);
        break;
      case 'exit':
        m.color[st.node] = 'B';
        m.stack.pop();
        break;
      case 'tree':
      case 'skip':
        m.edgeKind.set(st.edge, st.type);
        break;
      case 'back':
        m.edgeKind.set(st.edge, 'back');
        m.cycles++;
        st.cycleNodes.forEach((x) => m.cycNodes.add(x));
        st.cycleEdges.forEach((x) => m.cycEdges.add(x));
        break;
      case 'final':
        m.final = st.region;
        break;
    }
    const line = logLine(st);
    if (line) m.log.push(line);
  }
  return m;
}

// ---------- text ----------
const L = (i) => `<b>${escapeHtml(state.labels[i])}</b>`;
const arrow = () => (state.directed ? '→' : '—');
const W = '<span class="c-w">WHITE</span>', G = '<span class="c-g">GRAY</span>', B = '<span class="c-b">BLACK</span>';
const cyclePath = (st) => [...st.cycleNodes, st.cycleNodes[0]].map(L).join(` ${arrow()} `);

function logLine(st) {
  switch (st.type) {
    case 'root': return [`Start DFS at ${L(st.node)}`, 'root'];
    case 'enter': return [`${L(st.node)}: white → gray (push)`, 'dim'];
    case 'tree': return [`Edge ${L(st.from)} ${arrow()} ${L(st.to)}: tree edge, go deeper`, ''];
    case 'skip': return [`Edge ${L(st.from)} ${arrow()} ${L(st.to)}: ${L(st.to)} is black, skip`, 'dim'];
    case 'back': return [`Back edge ${L(st.from)} ${arrow()} ${L(st.to)} ⇒ <span class="red">cycle</span> ${cyclePath(st)}`, 'cycle'];
    case 'exit': return [`${L(st.node)}: gray → black (pop)`, 'dim'];
    case 'final': return [`<b>Done.</b> Cycles <span class="red">red</span>, everything else <span class="green">green</span>.`, 'end'];
  }
}

function explain(st) {
  if (!st) {
    return `Every node starts ${W} (not visited yet). Press <b>Next ▶</b> to take the first step.`;
  }
  switch (st.type) {
    case 'root':
      return `${L(st.node)} is still ${W}, so DFS starts a new search from it.`;
    case 'enter':
      return `${L(st.node)} turns ${W} → ${G}. Gray means "discovered but not finished": it is on the DFS stack and DFS now looks at its edges one by one.`;
    case 'tree':
      return `Look at edge ${L(st.from)} ${arrow()} ${L(st.to)}. ${L(st.to)} is ${W} (never seen), so this is a <b>tree edge</b>: DFS goes deeper into ${L(st.to)}.`;
    case 'skip':
      return `Look at edge ${L(st.from)} ${arrow()} ${L(st.to)}. ${L(st.to)} is ${B}: it was already fully explored and is not on the current path, so this edge can't close a cycle. Skip it.`;
    case 'back':
      return `Look at edge ${L(st.from)} ${arrow()} ${L(st.to)}. ${L(st.to)} is ${G}, so it is still on the stack, an ancestor of ${L(st.from)}. That makes it a <b class="red">back edge</b>, and back edges mean a cycle: ${cyclePath(st)}.`;
    case 'exit':
      return `${L(st.node)} has no unexplored edges left. It turns ${G} → ${B} and is popped from the stack; DFS backtracks.`;
    case 'final':
      return st.region.edges.size
        ? `DFS is done and every node is ${B}. Now the result: every node and edge that lies on <i>any</i> cycle turns <b class="red">red</b>, everything else <b class="green">green</b>.`
        : `DFS is done and every node is ${B}. No back edge was found, so the graph has no cycle. Everything turns <b class="green">green</b>.`;
  }
}

// ---------- paint ----------
function show(k, pulse = false) {
  const m = modelAt(k);
  const st = k > 0 ? state.steps[k - 1] : null;
  const { labels, edges } = state;

  if (m.final) {
    const r = m.final;
    labels.forEach((_, i) => {
      view.setNode(i, r.nodes.has(i) ? COLORS.cycle : COLORS.ok, pulse);
      view.setRing(i, COLORS.ring);
    });
    edges.forEach((_, id) => view.setEdge(id, r.edges.has(id) ? COLORS.cycle : COLORS.ok, r.edges.has(id) ? 2 : 1.3));
  } else {
    const current = m.stack[m.stack.length - 1];
    labels.forEach((_, i) => {
      const c = m.color[i];
      view.setNode(i, c === 'W' ? COLORS.white : c === 'G' ? COLORS.gray : COLORS.black, false, c === 'W' ? 0.08 : c === 'G' ? 0.2 : 0);
      if (i === current) view.setRing(i, COLORS.ringCurrent, 1.24);
      else if (m.cycNodes.has(i)) view.setRing(i, COLORS.ringCycle, 1.22);
      else view.setRing(i, COLORS.ring);
    });
    edges.forEach((_, id) => {
      const kind = m.edgeKind.get(id);
      const hot = st && st.edge === id;
      if (m.cycEdges.has(id)) view.setEdge(id, COLORS.cycle, hot ? 2.8 : 2);
      else if (kind === 'tree') view.setEdge(id, COLORS.tree, hot ? 2.6 : 1.6);
      else if (kind === 'skip') view.setEdge(id, COLORS.skip, hot ? 2.4 : 1);
      else view.setEdge(id, COLORS.edge, 1);
    });
    if (pulse && st && st.node !== undefined) view.pulses.set(view.nodes[st.node].mesh, 0);
    if (pulse && st && st.type === 'back') st.cycleNodes.forEach((x) => view.pulses.set(view.nodes[x].mesh, 0));
  }

  // side panel
  explainEl.innerHTML = explain(st);
  counterEl.textContent = `Step ${k} / ${state.steps.length}`;
  chipsEl.innerHTML = labels
    .map((lb, i) => {
      const cls = m.final ? (m.final.nodes.has(i) ? 'red' : 'green') : { W: 'w', G: 'g', B: 'b' }[m.color[i]];
      const extra = !m.final && m.cycNodes.has(i) ? ' cyc' : '';
      return `<span class="chip ${cls}${extra}">${escapeHtml(lb)}</span>`;
    })
    .join('');
  stackEl.innerHTML = m.stack.length
    ? m.stack.map((x, j) => `<span class="${j === m.stack.length - 1 ? 'top' : ''}">${escapeHtml(labels[x])}</span>`).join('<i>›</i>')
    : '<em>empty</em>';
  logEl.innerHTML = m.log.map(([h, c], j) => `<li class="${c}${j === m.log.length - 1 ? ' last' : ''}">${h}</li>`).join('');
  logEl.scrollTop = logEl.scrollHeight;

  if (m.final) {
    const r = m.final;
    if (r.edges.size) {
      const names = [...r.nodes].map((i) => labels[i]).join(', ');
      setStatus(`Cycle detected — ${r.nodes.size} node(s), ${r.edges.size} edge(s) in cycles: ${names}`, 'bad');
    } else setStatus('No cycle — the graph is acyclic. All green ✓', 'good');
  } else if (state.phase !== 'layout') {
    setStatus(m.cycles ? `Running DFS… ${m.cycles} cycle(s) found so far` : 'Running DFS…', m.cycles ? 'bad' : '');
  }
}

function go(k) {
  if (!state) return;
  finishLayout();
  k = Math.max(0, Math.min(state.steps.length, k));
  const forward = k === state.i + 1;
  state.i = k;
  show(k, forward);
}

function finishLayout() {
  if (state.phase !== 'layout') return;
  while (!view.tickLayout(0.05));
  view.fitCamera();
  state.phase = 'dfs';
  show(state.i);
}

// ---------- main loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (state) {
    if (state.phase === 'layout') {
      if (view.tickLayout(dt)) {
        view.fitCamera();
        state.phase = 'dfs';
        show(state.i);
      }
    } else if (playing && state.i < state.steps.length) {
      // speed slider: 1 (slow) .. 10 (fast)
      state.acc += dt * Math.pow(1.6, Number(speed.value));
      if (state.acc >= 1) {
        state.acc = 0;
        go(state.i + 1);
      }
    } else if (playing) setPlaying(false);
  }
  view.render(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------- UI ----------
$('run').onclick = start;
$('random').onclick = () => {
  input.value = randomGraphText(directedBox.checked, false);
  start();
};
$('randomAcyclic').onclick = () => {
  input.value = randomGraphText(directedBox.checked, true);
  start();
};
playBtn.onclick = () => {
  if (!state) return;
  if (state.i >= state.steps.length) go(0); // replay from the start
  setPlaying(!playing);
};
$('next').onclick = () => {
  setPlaying(false);
  go(state.i + 1);
};
$('prev').onclick = () => {
  setPlaying(false);
  go(state.i - 1);
};
$('restart').onclick = () => {
  setPlaying(false);
  go(0);
};
$('skip').onclick = () => {
  setPlaying(false);
  go(state.steps.length);
};
stepModeBox.onchange = () => {
  if (stepModeBox.checked) setPlaying(false);
};
$('rotate').onchange = (e) => (view.controls.autoRotate = e.target.checked);
$('togglePanel').onclick = () => {
  document.body.classList.toggle('collapsed');
  view.resize();
};
directedBox.onchange = () => start();
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) start();
});
addEventListener('keydown', (e) => {
  if (!state || e.target === input) return;
  if (e.key === 'ArrowRight') $('next').click();
  else if (e.key === 'ArrowLeft') $('prev').click();
  else if (e.key === ' ') {
    e.preventDefault();
    playBtn.click();
  }
});

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

start();
