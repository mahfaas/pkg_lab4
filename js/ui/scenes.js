import { RasterEngine } from '../core/rasterEngine.js';
import { VirtualGrid, RecordingTarget } from '../core/virtualGrid.js';
import { traceStepLine, traceDdaLine, traceBresenhamLine, traceBresenhamCircle } from '../core/trace.js';

export const RASTER = { size: 129, half: 64 };
export const LINE_IDS = ['step', 'dda', 'bresenham'];
export const HISTORY_COLOR = '#7387aa';
export const ALGORITHMS = {
  step: { name: 'Пошаговый', short: 'Пошаговый', color: '#ffd166' },
  dda: { name: 'ЦДА', short: 'ЦДА', color: '#7ee0a3' },
  bresenham: { name: 'Брезенхем', short: 'Брезенхем', color: '#4da3ff' }
};

export function newLayer(color, opacity = 1) {
  const grid = new VirtualGrid(RASTER.size, RASTER.size);
  const half = RASTER.half;
  const shift = { setPixel: (x, y, i) => grid.setPixel(x + half, y + half, i) };
  return { grid, color, opacity, offset: { x: half, y: half }, shift, record: null };
}

export function fillLayer(layer, fn) {
  const rec = new RecordingTarget(layer.shift);
  fn(rec);
  layer.record = rec;
  return layer;
}

export function limitLayer(layer, limit) {
  const n = layer.record ? layer.record.count : 0;
  if (limit >= n) return;
  layer.grid.clear();
  layer.record.replay(layer.shift, limit);
}

const DISCARD = { setPixel() {} };
const TIMING_RUNS = 200;

export function averageMicros(run) {
  run();
  const t0 = performance.now();
  for (let i = 0; i < TIMING_RUNS; i++) run();
  return ((performance.now() - t0) * 1000) / TIMING_RUNS;
}

export function marker(label, p, color = '#ffffff') {
  return { x: p.x, y: p.y, label, color };
}

export function segmentInfo(p1, p2) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  const octant = adx === 0 && ady === 0 ? '—' : String(octantIndex(dx, dy));
  return { dx, dy, adx, ady, octant, axis: adx >= ady ? 'X' : 'Y', pixels: Math.max(adx, ady) + 1 };
}

export function octantIndex(dx, dy) {
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  if (dx >= 0 && dy >= 0) return ady <= adx ? 1 : 2;
  if (dx < 0 && dy >= 0) return ady > adx ? 3 : 4;
  if (dx < 0 && dy < 0) return ady <= adx ? 5 : 6;
  return ady > adx ? 7 : 8;
}

export function buildLineScene({ p1, p2, ids, history = [] }) {
  const layers = [];
  if (history.length) {
    const layer = newLayer(HISTORY_COLOR, 0.5);
    for (const h of history) RasterEngine.drawLine(ids[0], h.p1.x, h.p1.y, h.p2.x, h.p2.y, layer.shift);
    layers.push(layer);
  }
  const algoLayers = {};
  for (const id of ids) {
    const layer = newLayer(ALGORITHMS[id].color);
    fillLayer(layer, (t) => RasterEngine.drawLine(id, p1.x, p1.y, p2.x, p2.y, t));
    algoLayers[id] = layer;
    layers.push(layer);
  }
  return {
    layers,
    markers: [marker(`A (${p1.x}; ${p1.y})`, p1), marker(`B (${p2.x}; ${p2.y})`, p2)],
    primary: algoLayers[ids[0]],
    algoLayers,
    info: segmentInfo(p1, p2),
    time: averageMicros(() => RasterEngine.drawLine(ids[0], p1.x, p1.y, p2.x, p2.y, DISCARD)),
    timeId: ids[0]
  };
}

export function lineTrace(id, p1, p2) {
  switch (id) {
    case 'step':
      return traceStepLine(p1.x, p1.y, p2.x, p2.y);
    case 'dda':
      return traceDdaLine(p1.x, p1.y, p2.x, p2.y);
    case 'bresenham':
      return traceBresenhamLine(p1.x, p1.y, p2.x, p2.y);
    default:
      throw new Error('unknown algorithm ' + id);
  }
}

export function buildCircleScene({ c, r }) {
  const main = newLayer(ALGORITHMS.bresenham.color);
  fillLayer(main, (t) => RasterEngine.bresenhamCircle(c.x, c.y, r, t));
  return {
    layers: [main],
    markers: [marker(`C (${c.x}; ${c.y})`, c), marker(`R = ${r}`, { x: c.x + r, y: c.y })],
    primary: main,
    trace: traceBresenhamCircle(c.x, c.y, r),
    info: { pixels: main.record.count, time: averageMicros(() => RasterEngine.bresenhamCircle(c.x, c.y, r, DISCARD)) }
  };
}
