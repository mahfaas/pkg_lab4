import { RasterEngine } from '../core/rasterEngine.js';
import { VirtualGrid } from '../core/virtualGrid.js';

export const LINE_ALGORITHMS = ['step', 'dda', 'bresenham'];

export const DEFAULT_TIMING = {
  lines: 50000,
  circles: 20000,
  width: 1024,
  height: 1024,
  minLength: 16,
  maxLength: 128,
  minRadius: 8,
  maxRadius: 200,
  reps: 15,
  warmup: 2
};

const OCTANT_SIGNS = [[1, 1, 0], [1, 1, 1], [-1, 1, 1], [-1, 1, 0], [-1, -1, 0], [-1, -1, 1], [1, -1, 1], [1, -1, 0]];

export function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function octantOf(dx, dy) {
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  if (dx >= 0 && dy >= 0) return ady <= adx ? 1 : 2;
  if (dx < 0 && dy >= 0) return ady > adx ? 3 : 4;
  if (dx < 0 && dy < 0) return ady <= adx ? 5 : 6;
  return ady > adx ? 7 : 8;
}

export function generateSegments({ count, minLength, maxLength, width, height, seed }) {
  const rnd = mulberry32(seed);
  const segs = new Int32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const oct = i % 8;
    const n = Math.floor(minLength + rnd() * (maxLength - minLength + 1));
    const m = n > 1 ? 1 + Math.floor(rnd() * (n - 1)) : 0;
    const [fx, fy, swap] = OCTANT_SIGNS[oct];
    const dx = (swap ? m : n) * fx;
    const dy = (swap ? n : m) * fy;
    const loX = dx < 0 ? -dx : 0;
    const loY = dy < 0 ? -dy : 0;
    const x0 = loX + Math.floor(rnd() * (width - loX - (dx > 0 ? dx : 0)));
    const y0 = loY + Math.floor(rnd() * (height - loY - (dy > 0 ? dy : 0)));
    segs[i * 4] = x0;
    segs[i * 4 + 1] = y0;
    segs[i * 4 + 2] = x0 + dx;
    segs[i * 4 + 3] = y0 + dy;
  }
  return segs;
}

export function generateCircles({ count, minRadius, maxRadius, width, height, seed }) {
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const circles = new Int32Array(count * 3);
  for (let i = 0; i < count; i++) {
    circles[i * 3] = Math.floor(rnd() * width);
    circles[i * 3 + 1] = Math.floor(rnd() * height);
    circles[i * 3 + 2] = Math.floor(minRadius + rnd() * (maxRadius - minRadius + 1));
  }
  return circles;
}

export function segmentStats(segs) {
  const octants = new Array(8).fill(0);
  let pixels = 0;
  let minLen = Infinity;
  let maxLen = 0;
  const n = segs.length / 4;
  for (let i = 0; i < n; i++) {
    const dx = segs[i * 4 + 2] - segs[i * 4];
    const dy = segs[i * 4 + 3] - segs[i * 4 + 1];
    octants[octantOf(dx, dy) - 1]++;
    const len = Math.max(Math.abs(dx), Math.abs(dy)) + 1;
    pixels += len;
    if (len < minLen) minLen = len;
    if (len > maxLen) maxLen = len;
  }
  return { count: n, octants, pixels, minLen, maxLen, avgLen: pixels / n };
}

export function circleStats(circles) {
  let pixels = 0;
  let minR = Infinity;
  let maxR = 0;
  const n = circles.length / 3;
  for (let i = 0; i < n; i++) {
    const r = circles[i * 3 + 2];
    pixels += Math.round(2 * Math.PI * r);
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
  }
  return { count: n, pixels, minR, maxR };
}

function summarize(times, primitives, pixels) {
  const sorted = times.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return {
    times,
    median,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    primitives,
    pixels,
    nsPerPrimitive: (median * 1e6) / primitives,
    nsPerPixel: (median * 1e6) / pixels
  };
}

function interleave(items, run, { reps = 7, warmup = 2 } = {}) {
  const times = items.map(() => []);
  const pixels = items.map(() => 0);
  for (let w = 0; w < warmup; w++) {
    for (const item of items) run(item, null);
  }
  for (let r = 0; r < reps; r++) {
    items.forEach((item, i) => {
      const rec = {};
      run(item, rec);
      times[i].push(rec.time);
      pixels[i] = rec.pixels;
    });
  }
  return items.map((item, i) => summarize(times[i], item.count, pixels[i]));
}

export function measureLines(ids, segs, grid, { reps = 7, warmup = 2 } = {}) {
  const items = ids.map((id) => ({ id, count: segs.length / 4 }));
  const result = interleave(items, (item, rec) => {
    grid.clear();
    const t0 = performance.now();
    RasterEngine.drawLines(item.id, segs, grid);
    const t1 = performance.now();
    if (rec) {
      rec.time = t1 - t0;
      rec.pixels = grid.writes;
    }
  }, { reps, warmup });
  const out = {};
  items.forEach((item, i) => {
    out[item.id] = result[i];
  });
  return out;
}

export function measureCircles(circles, grid, { reps = 7, warmup = 2 } = {}) {
  const item = { count: circles.length / 3 };
  return interleave([item], (it, rec) => {
    grid.clear();
    const t0 = performance.now();
    RasterEngine.drawCircles(circles, grid);
    const t1 = performance.now();
    if (rec) {
      rec.time = t1 - t0;
      rec.pixels = grid.writes;
    }
  }, { reps, warmup })[0];
}

export function runTiming(cfg, progress = () => {}) {
  const grid = new VirtualGrid(cfg.width, cfg.height);
  const segs = generateSegments({
    count: cfg.lines, minLength: cfg.minLength, maxLength: cfg.maxLength, width: cfg.width, height: cfg.height, seed: 20241206
  });
  const circles = generateCircles({
    count: cfg.circles, minRadius: cfg.minRadius, maxRadius: cfg.maxRadius, width: cfg.width, height: cfg.height, seed: 20241206
  });
  progress({ stage: 'Отрезки: пошаговый, ЦДА, Брезенхем поочерёдно' });
  const lines = measureLines(cfg.lineAlgorithms ?? LINE_ALGORITHMS, segs, grid, cfg);
  progress({ stage: 'Окружности: Брезенхем' });
  const arcs = measureCircles(circles, grid, cfg);
  return { config: { ...cfg }, segments: segmentStats(segs), circles: circleStats(circles), lines, arcs };
}
