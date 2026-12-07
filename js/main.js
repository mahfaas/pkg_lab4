import { RasterView } from './ui/rasterView.js';
import { RASTER, LINE_IDS, ALGORITHMS, buildLineScene, lineTrace, buildCircleScene, limitLayer, marker } from './ui/scenes.js';

const $ = (id) => document.getElementById(id);
const HALF = RASTER.half;
const TAB_PANELS = { lines: 'panel-lines', circles: 'panel-circles' };

const state = {
  tab: 'lines',
  lines: { p1: { x: 1, y: 2 }, p2: { x: 12, y: 9 }, ids: ['bresenham'], traceId: 'bresenham', history: [] },
  circles: { c: { x: 0, y: 0 }, r: 10 }
};

const anim = { k: -1, timer: 0 };
let view = null;
let currentScene = null;
let trace = null;
let drag = null;

function clampInt(v) {
  return Math.max(-HALF, Math.min(HALF, v));
}

function clampCell(cell) {
  return { x: clampInt(cell.x), y: clampInt(cell.y) };
}

function intInput(id, apply) {
  $(id).addEventListener('input', () => {
    const v = parseInt($(id).value, 10);
    if (Number.isNaN(v)) return;
    apply(v);
  });
}

function fmtCell(v) {
  if (typeof v !== 'number') return v;
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(3).replace('.', ',');
}

function setStatus(text) {
  $('statusText').textContent = text;
}

function traceUnit() {
  if (!trace || !trace.rows.length) return 1;
  return trace.pixels.length / trace.rows.length;
}

function applyAnim() {
  if (!trace) return;
  const n = trace.rows.length;
  const k = anim.k < 0 ? n : Math.min(anim.k, n);
  if (currentScene) limitLayer(currentScene.primary, Math.round(k * traceUnit()));
  const rows = $('traceTable').querySelectorAll('tbody tr');
  const cur = anim.k < 0 ? -1 : k - 1;
  rows.forEach((r, i) => r.classList.toggle('current', i === cur));
  if (cur >= 0 && rows[cur]) rows[cur].scrollIntoView({ block: 'nearest' });
  $('animSlider').value = String(k);
  $('animLabel').textContent = anim.k < 0 ? `показаны все ${n} шагов` : `шаг ${k} из ${n}`;
  view.requestDraw();
}

function setTrace(tr, title) {
  trace = tr;
  const table = $('traceTable');
  table.innerHTML = '';
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const c of tr.columns) {
    const th = document.createElement('th');
    th.textContent = c.label;
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const row of tr.rows) {
    const r = document.createElement('tr');
    for (const c of tr.columns) {
      const td = document.createElement('td');
      td.textContent = fmtCell(row[c.key]);
      r.appendChild(td);
    }
    tbody.appendChild(r);
  }
  table.appendChild(tbody);
  $('animSlider').max = String(Math.max(1, tr.rows.length));
  $('traceCaption').textContent = `${title} · шагов: ${tr.rows.length} · пикселей: ${tr.pixels.length}`;
  applyAnim();
}

function stopAnim() {
  if (anim.timer) clearInterval(anim.timer);
  anim.timer = 0;
  $('animPlay').textContent = '▶ Пошагово';
}

function resetAnim() {
  stopAnim();
  anim.k = -1;
}

function toggleAnim() {
  if (anim.timer) {
    stopAnim();
    return;
  }
  if (!trace) return;
  if (anim.k < 0 || anim.k >= trace.rows.length) anim.k = 0;
  const speed = +$('animSpeed').value;
  $('animPlay').textContent = '❚❚ Пауза';
  anim.timer = setInterval(() => {
    anim.k += Math.max(1, Math.round(speed / traceUnit()));
    if (anim.k >= trace.rows.length) {
      anim.k = trace.rows.length;
      stopAnim();
    }
    applyAnim();
  }, 45);
}

function fillTraceSelect(ids, selected) {
  const sel = $('traceAlgo');
  sel.innerHTML = '';
  for (const id of ids) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = ALGORITHMS[id].name;
    sel.appendChild(opt);
  }
  sel.value = selected;
  sel.disabled = ids.length <= 1;
}

function syncLineInputs() {
  const s = state.lines;
  $('lineAx').value = s.p1.x;
  $('lineAy').value = s.p1.y;
  $('lineBx').value = s.p2.x;
  $('lineBy').value = s.p2.y;
}

function rebuildLines() {
  const s = state.lines;
  const ids = s.ids;
  const scene = buildLineScene({ p1: s.p1, p2: s.p2, ids, history: s.history });
  if (!ids.includes(s.traceId)) s.traceId = ids[0];
  scene.primary = scene.algoLayers[s.traceId];
  currentScene = scene;
  view.setLayers(scene.layers);
  view.setMarkers(scene.markers);
  const info = scene.info;
  setStatus(`${ids.map((id) => ALGORITHMS[id].short).join(' + ')} · Δx = ${info.dx}, Δy = ${info.dy} · октант ${info.octant} · ведущая ось ${info.axis} · пикселей: ${scene.algoLayers[s.traceId].record.count} · время: ${scene.time.toFixed(2)} мкс на отрезок (среднее по 200 запускам, алгоритм ${ALGORITHMS[scene.timeId].short})`);
  fillTraceSelect(ids, s.traceId);
  setTrace(lineTrace(s.traceId, s.p1, s.p2), `Отрезок A(${s.p1.x}; ${s.p1.y}) → B(${s.p2.x}; ${s.p2.y}) · ${ALGORITHMS[s.traceId].name}`);
}

function onLineGesture(type, cell) {
  const s = state.lines;
  cell = clampCell(cell);
  if (type === 'press') {
    if (cell.x === s.p1.x && cell.y === s.p1.y) drag = 'p1';
    else if (cell.x === s.p2.x && cell.y === s.p2.y) drag = 'p2';
    else {
      if (s.p1.x !== s.p2.x || s.p1.y !== s.p2.y) s.history.push({ p1: { ...s.p1 }, p2: { ...s.p2 } });
      s.p1 = { ...cell };
      s.p2 = { ...cell };
      drag = 'p2';
    }
  } else if (type === 'drag') {
    if (drag) s[drag] = { ...cell };
  } else if (type === 'release') {
    if (drag) s[drag] = { ...cell };
    drag = null;
  }
  syncLineInputs();
  resetAnim();
  rebuildLines();
}

function initLinesPanel() {
  const box = $('lineAlgos');
  for (const id of LINE_IDS) {
    const label = document.createElement('label');
    label.className = 'check algo';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = id;
    cb.checked = state.lines.ids.includes(id);
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = ALGORITHMS[id].color;
    label.append(cb, sw, document.createTextNode(ALGORITHMS[id].name));
    box.appendChild(label);
    cb.addEventListener('change', () => {
      const ids = LINE_IDS.filter((x) => box.querySelector(`input[value="${x}"]`).checked);
      if (ids.length) state.lines.ids = ids;
      else cb.checked = true;
      rebuildLines();
    });
  }
  const bind = (id, key, axis) => intInput(id, (v) => {
    state.lines[key][axis] = clampInt(v);
    resetAnim();
    rebuildLines();
  });
  bind('lineAx', 'p1', 'x');
  bind('lineAy', 'p1', 'y');
  bind('lineBx', 'p2', 'x');
  bind('lineBy', 'p2', 'y');
  $('lineSwap').addEventListener('click', () => {
    const s = state.lines;
    [s.p1, s.p2] = [s.p2, s.p1];
    syncLineInputs();
    rebuildLines();
  });
  $('lineClear').addEventListener('click', () => {
    state.lines.history = [];
    rebuildLines();
  });
  syncLineInputs();
}

function syncCircleInputs() {
  $('circCx').value = state.circles.c.x;
  $('circCy').value = state.circles.c.y;
  $('circR').value = state.circles.r;
}

function rebuildCircles() {
  const s = state.circles;
  const scene = buildCircleScene({ c: s.c, r: s.r });
  currentScene = scene;
  view.setLayers(scene.layers);
  view.setMarkers(scene.markers);
  setStatus(`Брезенхем (окружность) · центр (${s.c.x}; ${s.c.y}), R = ${s.r} · пикселей: ${scene.info.pixels} · время: ${scene.info.time.toFixed(2)} мкс на окружность (среднее по 200 запускам)`);
  fillTraceSelect(['bresenham'], 'bresenham');
  setTrace(scene.trace, `Окружность с центром (${s.c.x}; ${s.c.y}), R = ${s.r} · алгоритм Брезенхема, d₀ = 1 − R`);
}

function onCircleGesture(type, cell) {
  const s = state.circles;
  cell = clampCell(cell);
  if (type === 'press') {
    if (cell.x === s.c.x && cell.y === s.c.y) drag = 'c';
    else if (cell.x === s.c.x + s.r && cell.y === s.c.y) drag = 'r';
    else {
      s.c = { ...cell };
      drag = 'r';
    }
  } else if (type === 'drag') {
    if (drag === 'c') s.c = { ...cell };
    else if (drag === 'r') s.r = Math.round(Math.hypot(cell.x - s.c.x, cell.y - s.c.y));
  } else if (type === 'release') {
    drag = null;
  }
  syncCircleInputs();
  resetAnim();
  rebuildCircles();
}

function initCirclesPanel() {
  intInput('circCx', (v) => {
    state.circles.c.x = clampInt(v);
    rebuildCircles();
  });
  intInput('circCy', (v) => {
    state.circles.c.y = clampInt(v);
    rebuildCircles();
  });
  intInput('circR', (v) => {
    state.circles.r = Math.max(0, Math.min(HALF, v));
    rebuildCircles();
  });
  syncCircleInputs();
}

function initTraceControls() {
  $('traceAlgo').addEventListener('change', (e) => {
    if (state.tab !== 'lines') return;
    const s = state.lines;
    s.traceId = e.target.value;
    currentScene.primary = currentScene.algoLayers[s.traceId];
    setTrace(lineTrace(s.traceId, s.p1, s.p2), `Отрезок A(${s.p1.x}; ${s.p1.y}) → B(${s.p2.x}; ${s.p2.y}) · ${ALGORITHMS[s.traceId].name}`);
  });
  $('animPlay').addEventListener('click', toggleAnim);
  $('animReset').addEventListener('click', () => {
    resetAnim();
    applyAnim();
  });
  $('animSlider').addEventListener('input', (e) => {
    stopAnim();
    anim.k = +e.target.value >= +e.target.max ? -1 : +e.target.value;
    applyAnim();
  });
}

function rebuild() {
  if (state.tab === 'lines') rebuildLines();
  else if (state.tab === 'circles') rebuildCircles();
}

function fitCurrent() {
  if (!view) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const layer of view.layers) {
    const g = layer.grid;
    const lo = layer.offset || { x: 0, y: 0 };
    for (let ly = 0; ly < g.height; ly++) {
      for (let lx = 0; lx < g.width; lx++) {
        if (g.data[ly * g.width + lx] <= 0) continue;
        const x = lx - lo.x;
        const y = ly - lo.y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!Number.isFinite(minX)) {
    minX = -14;
    minY = -12;
    maxX = 14;
    maxY = 12;
  }
  const hw = Math.max(12, (maxX - minX) / 2);
  const hh = Math.max(10, (maxY - minY) / 2);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  view.fit(cx - hw, cy - hh, cx + hw, cy + hh, 0);
}

function switchTab(name) {
  stopAnim();
  anim.k = -1;
  state.tab = name;
  for (const b of $('tabs').querySelectorAll('button')) b.classList.toggle('active', b.dataset.tab === name);
  const work = name in TAB_PANELS;
  $('workArea').hidden = !work;
  $('docsTab').hidden = name !== 'docs';
  for (const [tab, id] of Object.entries(TAB_PANELS)) $(id).hidden = tab !== name;
  if (work) requestAnimationFrame(() => rebuild());
}

function initView() {
  const gesture = (type, cell) => {
    if (state.tab === 'lines') onLineGesture(type, cell);
    else if (state.tab === 'circles') onCircleGesture(type, cell);
  };
  view = new RasterView($('rasterCanvas'), {
    onGesture: gesture,
    onHover: (cell, world) => {
      $('cursorInfo').textContent = cell ? `курсор: (${world.x.toFixed(2)}; ${world.y.toFixed(2)}) → пиксель (${cell.x}; ${cell.y})` : '';
    },
    onView: (v) => {
      $('zoomLabel').textContent = `${v.cell < 10 ? v.cell.toFixed(1) : Math.round(v.cell)} px`;
    }
  });
  view.setOptions({ raster: { width: RASTER.size, height: RASTER.size, offsetX: HALF, offsetY: HALF } });
}

function initToolbar() {
  $('zoomIn').addEventListener('click', () => view.zoomCentered(1.3));
  $('zoomOut').addEventListener('click', () => view.zoomCentered(1 / 1.3));
  $('zoomFit').addEventListener('click', fitCurrent);
  const opt = (id, key) => $(id).addEventListener('change', (e) => {
    view.setOptions({ [key]: e.target.checked });
  });
  opt('optGrid', 'grid');
  opt('optAxes', 'axes');
  opt('optLabels', 'labels');
  window.addEventListener('resize', () => view.requestDraw());
  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === '+' || e.key === '=') view.zoomCentered(1.3);
    else if (e.key === '-' || e.key === '_') view.zoomCentered(1 / 1.3);
    else if (e.key === '0') fitCurrent();
    else if (e.code === 'Space') view.spaceDown = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') view.spaceDown = false;
  });
}

function init() {
  initView();
  initToolbar();
  initLinesPanel();
  initCirclesPanel();
  initTraceControls();
  for (const b of $('tabs').querySelectorAll('button')) {
    b.addEventListener('click', () => switchTab(b.dataset.tab));
  }
  switchTab('lines');
  rebuildLines();
  fitCurrent();
}

init();
