import './style.css';
import { GraphView, COLORS } from './view.js';
import { parseGraph, dedupeEdges, randomGraphText, dfsSteps, cycleRegion } from './graph.js';

const $ = (id) => document.getElementById(id);
const input = $('graphInput');
const directedBox = $('directed');
const speed = $('speed');
const status = $('status');
const logEl = $('log');
const pauseBtn = $('pause');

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

let state = null; // { phase, labels, edges, directed, steps, i, acc, cycleRed... }
let paused = false;

function setStatus(text, kind = '') {
  status.textContent = text;
  status.className = 'status ' + kind;
}

function log(html, kind = '') {
  const li = document.createElement('li');
  li.innerHTML = html;
  if (kind) li.className = kind;
  logEl.appendChild(li);
  logEl.scrollTop = logEl.scrollHeight;
}

function start() {
  const directed = directedBox.checked;
  const parsed = parseGraph(input.value);
  if (!parsed.labels.length) {
    setStatus('Enter at least one node or edge.', 'warn');
    return;
  }
  const edges = dedupeEdges(parsed.edges, directed);
  logEl.innerHTML = '';
  view.setGraph(parsed.labels, edges, directed);
  view.controls.autoRotate = true;
  state = {
    phase: 'layout',
    labels: parsed.labels,
    edges,
    directed,
    steps: dfsSteps(parsed.labels.length, edges, directed),
    i: 0,
    acc: 0,
    red: { nodes: new Set(), edges: new Set() },
    cyclesFound: 0,
  };
  paused = false;
  pauseBtn.textContent = 'Pause';
  setStatus(`Drawing graph: ${parsed.labels.length} nodes, ${edges.length} edges…`);
}

const L = (i) => `<b>${escapeHtml(state.labels[i])}</b>`;
const arrow = () => (state.directed ? '→' : '—');

function applyStep(step) {
  const red = state.red;
  switch (step.type) {
    case 'root':
      log(`Start DFS at ${L(step.node)}`, 'root');
      break;
    case 'enter':
      if (!red.nodes.has(step.node)) view.setNode(step.node, COLORS.active, true);
      else view.setNode(step.node, COLORS.cycle, true);
      break;
    case 'tree':
      if (!red.edges.has(step.edge)) view.setEdge(step.edge, COLORS.tree, 1.6);
      log(`Visit ${L(step.from)} ${arrow()} ${L(step.to)}`);
      break;
    case 'skip':
      if (!red.edges.has(step.edge)) view.setEdge(step.edge, COLORS.skip, 1);
      log(`${L(step.from)} ${arrow()} ${L(step.to)}: already finished, skip`, 'dim');
      break;
    case 'back': {
      state.cyclesFound++;
      for (const n of step.cycleNodes) {
        red.nodes.add(n);
        view.setNode(n, COLORS.cycle, true);
      }
      for (const e of step.cycleEdges) {
        red.edges.add(e);
        view.setEdge(e, COLORS.cycle, 2);
      }
      const path = [...step.cycleNodes, step.cycleNodes[0]].map(L).join(` ${arrow()} `);
      log(`Back edge ${L(step.from)} ${arrow()} ${L(step.to)} → <span class="red">cycle</span>: ${path}`, 'cycle');
      setStatus(`Cycle found (${state.cyclesFound})… continuing DFS`, 'bad');
      break;
    }
    case 'exit':
      if (!red.nodes.has(step.node)) view.setNode(step.node, COLORS.done);
      break;
  }
}

function finish() {
  const { labels, edges, directed } = state;
  const region = cycleRegion(labels.length, edges, directed);
  labels.forEach((_, i) => view.setNode(i, region.nodes.has(i) ? COLORS.cycle : COLORS.ok, true));
  edges.forEach((_, id) => view.setEdge(id, region.edges.has(id) ? COLORS.cycle : COLORS.ok, region.edges.has(id) ? 2 : 1.3));
  if (region.edges.size) {
    const names = [...region.nodes].map((i) => labels[i]).join(', ');
    setStatus(`Cycle detected — ${region.nodes.size} node(s), ${region.edges.size} edge(s) in cycles: ${names}`, 'bad');
    log(`<b>Done.</b> Everything on a cycle is <span class="red">red</span>; the rest is <span class="green">green</span>.`, 'end');
  } else {
    setStatus('No cycle — the graph is acyclic. All green ✓', 'good');
    log(`<b>Done.</b> No back edges found — <span class="green">acyclic</span>.`, 'end');
  }
  state.phase = 'done';
}

// ---------- main loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (state && !paused) {
    if (state.phase === 'layout') {
      if (view.tickLayout(dt)) {
        view.fitCamera();
        state.phase = 'dfs';
        setStatus('Running DFS…');
      }
    } else if (state.phase === 'dfs') {
      // speed slider: 1 (slow) .. 10 (fast) steps per second scale
      const perSec = Math.pow(1.6, Number(speed.value));
      state.acc += dt * perSec;
      while (state.acc >= 1 && state.i < state.steps.length) {
        state.acc -= 1;
        applyStep(state.steps[state.i++]);
      }
      if (state.i >= state.steps.length) finish();
    }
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
pauseBtn.onclick = () => {
  paused = !paused;
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
};
$('step').onclick = () => {
  if (!state || state.phase !== 'dfs') return;
  paused = true;
  pauseBtn.textContent = 'Resume';
  if (state.i < state.steps.length) applyStep(state.steps[state.i++]);
  if (state.i >= state.steps.length) finish();
};
$('skip').onclick = () => {
  if (!state) return;
  if (state.phase === 'layout') {
    while (!view.tickLayout(0.05));
    view.fitCamera();
    state.phase = 'dfs';
  }
  if (state.phase === 'dfs') {
    while (state.i < state.steps.length) applyStep(state.steps[state.i++]);
    finish();
  }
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

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

start();
