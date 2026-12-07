import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { RasterEngine } from '../js/core/rasterEngine.js';
import { VirtualGrid, RecordingTarget } from '../js/core/virtualGrid.js';
import { traceStepLine, traceDdaLine, traceBresenhamLine, traceBresenhamCircle } from '../js/core/trace.js';
import { generateSegments, generateCircles, octantOf, measureLines, measureCircles } from '../js/algo/timing.js';

let failures = 0;
let passed = 0;
function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`ok    ${name}${detail ? '  [' + detail + ']' : ''}`);
  } else {
    failures++;
    console.error(`FAIL  ${name}${detail ? '  [' + detail + ']' : ''}`);
  }
}

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20241206);
const R = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

function run(id, x0, y0, x1, y1) {
  const rec = new RecordingTarget();
  RasterEngine.drawLine(id, x0, y0, x1, y1, rec);
  return rec;
}
function keySet(xs, ys) {
  const s = new Set();
  for (let i = 0; i < xs.length; i++) s.add(xs[i] + ',' + ys[i]);
  return s;
}
function chainOk(xs, ys) {
  for (let i = 1; i < xs.length; i++) {
    const ddx = Math.abs(xs[i] - xs[i - 1]);
    const ddy = Math.abs(ys[i] - ys[i - 1]);
    if (ddx + ddy === 0 || ddx > 1 || ddy > 1) return false;
  }
  return true;
}
function maxDeviation(xs, ys, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len === 0) return 0;
  let m = 0;
  for (let i = 0; i < xs.length; i++) m = Math.max(m, Math.abs(dy * (xs[i] - x0) - dx * (ys[i] - y0)) / len);
  return m;
}
function exactPixels(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
  const n = Math.max(adx, ady);
  const xs = [], ys = [];
  const halfUp = (num, den) => Math.floor((2 * num + den) / (2 * den));
  for (let i = 0; i <= n; i++) {
    if (adx >= ady) {
      xs.push(x0 + sx * i);
      ys.push(y0 + sy * (adx === 0 ? 0 : halfUp(ady * i, adx)));
    } else {
      xs.push(x0 + sx * halfUp(adx * i, ady));
      ys.push(y0 + sy * i);
    }
  }
  return { xs, ys };
}
function ringOk(xs, ys) {
  const set = keySet(xs, ys);
  const ux = [], uy = [];
  for (const key of set) {
    const [a, b] = key.split(',').map(Number);
    ux.push(a);
    uy.push(b);
  }
  let minDeg = Infinity;
  for (const key of set) {
    const [x, y] = key.split(',').map(Number);
    let deg = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if ((dx || dy) && set.has((x + dx) + ',' + (y + dy))) deg++;
    }
    if (deg < minDeg) minDeg = deg;
  }
  if (minDeg < 2) return false;
  const seen = new Set([ux[0] + ',' + uy[0]]);
  const stack = [[ux[0], uy[0]]];
  while (stack.length) {
    const [x, y] = stack.pop();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const k = (x + dx) + ',' + (y + dy);
      if ((dx || dy) && set.has(k) && !seen.has(k)) {
        seen.add(k);
        stack.push([x + dx, y + dy]);
      }
    }
  }
  return seen.size === set.size;
}

// ---------- A. VirtualGrid ----------
{
  const g = new VirtualGrid(4, 3);
  check('VirtualGrid: пиксель внутри сетки', g.setPixel(1, 2, 1) === true && g.get(1, 2) === 1);
  check('VirtualGrid: пиксель за границей отбрасывается', g.setPixel(4, 0, 1) === false && g.setPixel(0, 3, 1) === false && g.setPixel(-1, 0, 1) === false);
  g.setPixel(1, 2, 0.25);
  check('VirtualGrid: повторная запись не ослабляет пиксель', g.get(1, 2) === 1);
  g.clear();
  check('VirtualGrid: сброс', g.get(1, 2) === 0 && g.litCount() === 0);
}

// ---------- B. Отрезки во всех 8 октантах ----------
const segments = [];
for (let i = 0; i < 4000; i++) {
  const octant = i % 8;
  const len = R(1, 60);
  const k = R(0, len);
  let dx, dy;
  if (octant === 0) { dx = len; dy = k; }
  else if (octant === 1) { dx = k; dy = len; }
  else if (octant === 2) { dx = -k; dy = len; }
  else if (octant === 3) { dx = -len; dy = k; }
  else if (octant === 4) { dx = -len; dy = -k; }
  else if (octant === 5) { dx = -k; dy = -len; }
  else if (octant === 6) { dx = k; dy = -len; }
  else { dx = len; dy = -k; }
  const x0 = R(-40, 40), y0 = R(-40, 40);
  segments.push([x0, y0, x0 + dx, y0 + dy, octant]);
}
segments.push([5, 5, 5, 5, 0], [3, 7, 3, 7, 4], [2, 9, 14, 9, 0], [9, 14, 2, 9, 4], [7, 2, 7, 15, 1], [7, 15, 7, 2, 5], [1, 1, 9, 9, 0], [9, 9, 1, 1, 4], [-3, -4, -3, 4, 1]);

{
  let endpointsOk = true, countOk = true, chainOkAll = true, devOk = true, maxDev = 0;
  let bresExact = true, tieOnly = true, stepPixels = 0, stepSegs = 0, ddaPixels = 0, ddaSegs = 0, totalPixels = 0;
  for (const [x0, y0, x1, y1] of segments) {
    const b = run('bresenham', x0, y0, x1, y1);
    const s = run('step', x0, y0, x1, y1);
    const d = run('dda', x0, y0, x1, y1);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    totalPixels += n + 1;
    if (!(b.xs[0] === x0 && b.ys[0] === y0 && b.xs[b.count - 1] === x1 && b.ys[b.count - 1] === y1)) endpointsOk = false;
    if (b.count !== n + 1) countOk = false;
    if (!chainOk(b.xs, b.ys)) chainOkAll = false;
    const dev = maxDeviation(b.xs, b.ys, x0, y0, x1, y1);
    if (dev > 0.5 + 1e-9) devOk = false;
    maxDev = Math.max(maxDev, dev);
    const ref = exactPixels(x0, y0, x1, y1);
    if (!sameSet(ref, b)) bresExact = false;
    const alongX = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
    const minorLen = alongX ? Math.abs(y1 - y0) : Math.abs(x1 - x0);
    for (const [rec, counter] of [[s, 'step'], [d, 'dda']]) {
      let differs = false;
      for (let i = 0; i < b.count; i++) {
        if (rec.xs[i] !== b.xs[i] || rec.ys[i] !== b.ys[i]) {
          differs = true;
          if (counter === 'step') stepPixels++; else ddaPixels++;
          if (n > 0 && (2 * minorLen * i) % (2 * n) !== n) tieOnly = false;
        }
      }
      if (differs) {
        if (counter === 'step') stepSegs++; else ddaSegs++;
      }
    }
  }
  function sameSet(ref, rec) {
    const set = keySet(rec.xs, rec.ys);
    if (set.size !== ref.xs.length) return false;
    for (let i = 0; i < ref.xs.length; i++) if (!set.has(ref.xs[i] + ',' + ref.ys[i])) return false;
    return true;
  }
  check('Брезенхем: отрезок начинается в A и заканчивается в B', endpointsOk);
  check('Брезенхем: число пикселей = max(|dx|,|dy|)+1 (нет пропусков и дублей)', countOk);
  check('Брезенхем: цепочка 8-связная во всех 8 октантах', chainOkAll);
  check('Брезенхем: отклонение от идеальной прямой ≤ 0,5 px', devOk, `max = ${maxDev.toFixed(4)}`);
  check('Брезенхем: совпадает с точным целочисленным округлением', bresExact);
  check('Пошаговый: отличается от Брезенхема только в точных «ничьих» (k+0,5)', tieOnly, `${stepPixels} пикселей в ${stepSegs} отрезках из ${segments.length} (всего ${totalPixels} пикселей)`);
  check('ЦДА: отличается от Брезенхема только в точных «ничьих» (k+0,5)', tieOnly, `${ddaPixels} пикселей в ${ddaSegs} отрезках из ${segments.length}`);
}

{
  let mirrorOk = true;
  for (let t = 0; t < 300; t++) {
    const dx = R(1, 40), dy = R(1, 40);
    const base = run('bresenham', 0, 0, dx, dy);
    const variants = [
      [dx, dy, 0, 0, 0], [-dx, dy, -1, 0, 0], [-dx, -dy, -1, 0, -1], [dx, -dy, 0, 0, -1],
      [dy, dx, 0, 1, 0], [-dy, dx, -1, 1, 0], [-dy, -dx, -1, 1, -1], [dy, -dx, 0, 1, -1]
    ];
    for (const [vx, vy, fx, swap, fy] of variants) {
      const v = run('bresenham', 0, 0, vx, vy);
      const set = new Set();
      for (let i = 0; i < v.count; i++) {
        let px = base.xs[i], py = base.ys[i];
        if (swap) { const tmp = px; px = py; py = tmp; }
        if (fx) px = -px;
        if (fy) py = -py;
        set.add(px + ',' + py);
      }
      if (set.size !== v.count) mirrorOk = false;
      for (let i = 0; i < v.count; i++) if (!set.has(v.xs[i] + ',' + v.ys[i])) mirrorOk = false;
    }
  }
  check('Все 8 октантов: результаты являются зеркальными отражениями первого октанта', mirrorOk);
}

// ---------- C. Окружность ----------
{
  let symOk = true, closedOk = true, radialOk = true, maxErr = 0, axisOk = true;
  for (let r = 1; r <= 150; r++) {
    const cx = 7, cy = -3;
    const rec = new RecordingTarget();
    RasterEngine.bresenhamCircle(cx, cy, r, rec);
    const set = keySet(rec.xs, rec.ys);
    for (const key of set) {
      const [x, y] = key.split(',').map(Number);
      const dx = x - cx, dy = y - cy;
      const mirrors = [[-dx, dy], [dx, -dy], [-dx, -dy], [dy, dx], [-dy, -dx], [dy, -dx], [-dy, dx]];
      for (const [mx, my] of mirrors) if (!set.has((cx + mx) + ',' + (cy + my))) symOk = false;
      const err = Math.abs(Math.hypot(dx, dy) - r);
      if (err > 0.5 + 1e-9) radialOk = false;
      maxErr = Math.max(maxErr, err);
    }
    if (!ringOk(rec.xs, rec.ys)) closedOk = false;
    if (!(set.has((cx + r) + ',' + cy) && set.has((cx - r) + ',' + cy) && set.has(cx + ',' + (cy + r)) && set.has(cx + ',' + (cy - r)))) axisOk = false;
  }
  check('Окружность Брезенхема: симметрия по всем 8 октантам (R = 1..150)', symOk);
  check('Окружность Брезенхема: замкнутое 8-связное кольцо', closedOk);
  check('Окружность Брезенхема: радиальная погрешность ≤ 0,5 px', radialOk, `max = ${maxErr.toFixed(4)}`);
  check('Окружность Брезенхема: содержит точки на осях (±R, 0), (0, ±R)', axisOk);
}

// ---------- D. Таблицы шагов = алгоритмы ----------
{
  let ok = true;
  const pairs = [[1, 2, 12, 9], [2, 3, 15, 11], [5, -4, -9, 7], [-6, -2, 4, -13], [3, 8, 3, -5], [1, 1, 12, 1]];
  const cmp = (name, rec, tr) => {
    if (tr.pixels.length !== rec.count) { ok = false; console.error('   длина', name); return; }
    for (let i = 0; i < rec.count; i++) {
      if (tr.pixels[i].x !== rec.xs[i] || tr.pixels[i].y !== rec.ys[i]) {
        ok = false;
        console.error('   пиксель', name, i);
        return;
      }
    }
  };
  for (const s of pairs) {
    cmp('step', run('step', ...s), traceStepLine(...s));
    cmp('dda', run('dda', ...s), traceDdaLine(...s));
    cmp('bresenham', run('bresenham', ...s), traceBresenhamLine(...s));
  }
  const rc = new RecordingTarget();
  RasterEngine.bresenhamCircle(2, -1, 10, rc);
  cmp('circle', rc, traceBresenhamCircle(2, -1, 10));
  check('Таблицы шагов воспроизводят пиксельные последовательности алгоритмов', ok);
}

// ---------- E. Генератор набора для замеров ----------
{
  const segs = generateSegments({ count: 8000, minLength: 8, maxLength: 64, width: 256, height: 256, seed: 1 });
  const hist = new Array(8).fill(0);
  let inside = true;
  for (let i = 0; i < 8000; i++) {
    hist[octantOf(segs[i * 4 + 2] - segs[i * 4], segs[i * 4 + 3] - segs[i * 4 + 1]) - 1]++;
    for (let k = 0; k < 4; k += 2) {
      if (segs[i * 4 + k] < 0 || segs[i * 4 + k] >= 256 || segs[i * 4 + k + 1] < 0 || segs[i * 4 + k + 1] >= 256) inside = false;
    }
  }
  check('Генератор отрезков: направления равномерно покрывают все 8 октантов', hist.every((h) => h === 1000), hist.join('/'));
  check('Генератор отрезков: все отрезки лежат внутри сетки', inside);
  const grid = new VirtualGrid(256, 256);
  const res = measureLines(['step', 'dda', 'bresenham'], segs, grid, { reps: 2, warmup: 1 });
  const arc = measureCircles(generateCircles({ count: 200, minRadius: 4, maxRadius: 40, width: 256, height: 256, seed: 2 }), grid, { reps: 2, warmup: 1 });
  check('Замер времени: возвращает медиану и число пикселей для каждого алгоритма',
    ['step', 'dda', 'bresenham'].every((id) => res[id].median >= 0 && res[id].pixels > 0 && res[id].times.length === 2) && arc.median >= 0 && arc.pixels > 0);
}

// ---------- F. Запрет примитивов рисования ----------
{
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (name.endsWith('.js')) files.push(p);
      else if (!name.includes('.')) walk(p);
    }
  };
  walk(join(root, 'js'));
  const banned = /ctx\w*\.(lineTo|moveTo|arc|arcTo|ellipse|stroke|strokeRect|strokeText|beginPath|closePath|bezierCurveTo|quadraticCurveTo|rect|roundRect|fill|clip|setLineDash)\s*\(/g;
  const bad = [];
  for (const f of files) {
    const m = readFileSync(f, 'utf8').match(banned);
    if (m) bad.push(f.replace(root, '') + ': ' + [...new Set(m)].join(', '));
  }
  check('Статическая проверка: в js/ нет функций рисования примитивов (lineTo, arc, stroke, …)', bad.length === 0, `${files.length} файлов` + (bad.length ? ' — ' + bad.join('; ') : ''));
}

console.log(`\n${passed} проверок пройдено, ${failures} провалено`);
if (failures > 0) process.exit(1);
