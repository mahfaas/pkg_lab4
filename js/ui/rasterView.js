import { GridPainter } from '../core/gridPainter.js';

const MIN_CELL = 1;
const MAX_CELL = 96;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export class RasterView {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.painter = new GridPainter(canvas);
    this.view = { cell: 16, ox: 300, oy: 300 };
    this.layers = [];
    this.markers = [];
    this.hover = null;
    this.options = { grid: true, axes: true, labels: true, raster: null };
    this.pan = null;
    this.shape = false;
    this.spaceDown = false;
    this.raf = 0;
    this.bind();
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = c.getBoundingClientRect();
      this.zoomBy(Math.exp(-e.deltaY * 0.0016), e.clientX - rect.left, e.clientY - rect.top);
      this.emitHover(e);
    }, { passive: false });

    c.addEventListener('pointerdown', (e) => {
      const pan = e.button === 1 || e.button === 2 || e.button === 4 || this.spaceDown || e.altKey;
      c.setPointerCapture(e.pointerId);
      if (pan) {
        this.pan = { x: e.clientX, y: e.clientY };
        c.classList.add('panning');
      } else if (e.button === 0) {
        this.shape = true;
        this.emit('press', e);
      }
    });

    c.addEventListener('pointermove', (e) => {
      if (this.pan) {
        this.view.ox += e.clientX - this.pan.x;
        this.view.oy += e.clientY - this.pan.y;
        this.pan = { x: e.clientX, y: e.clientY };
        this.requestDraw();
      } else if (this.shape) {
        this.emit('drag', e);
      }
      this.emitHover(e);
    });

    const end = (e) => {
      if (this.pan) {
        this.pan = null;
        c.classList.remove('panning');
      }
      if (this.shape) {
        this.shape = false;
        this.emit('release', e);
      }
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => {
      this.hover = null;
      this.requestDraw();
      if (this.handlers.onHover) this.handlers.onHover(null);
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  emit(type, e) {
    if (!this.handlers.onGesture) return;
    this.handlers.onGesture(type, this.cellFromEvent(e), this.worldFromEvent(e), e);
  }

  emitHover(e) {
    const cell = this.cellFromEvent(e);
    this.hover = cell;
    this.requestDraw();
    if (this.handlers.onHover) this.handlers.onHover(cell, this.worldFromEvent(e));
  }

  worldFromEvent(e) {
    const rect = this.canvas.getBoundingClientRect();
    const v = this.view;
    return {
      x: (e.clientX - rect.left - v.ox) / v.cell,
      y: (v.oy - (e.clientY - rect.top)) / v.cell
    };
  }

  cellFromEvent(e) {
    const w = this.worldFromEvent(e);
    return { x: Math.round(w.x), y: Math.round(w.y) };
  }

  zoomBy(factor, cx, cy) {
    const v = this.view;
    const cell = clamp(v.cell * factor, MIN_CELL, MAX_CELL);
    const wx = (cx - v.ox) / v.cell;
    const wy = (v.oy - cy) / v.cell;
    v.cell = cell;
    v.ox = cx - wx * cell;
    v.oy = cy + wy * cell;
    this.requestDraw();
    if (this.handlers.onView) this.handlers.onView(this.view);
  }

  zoomCentered(factor) {
    this.painter.resize();
    this.zoomBy(factor, this.painter.width / 2, this.painter.height / 2);
  }

  fit(minX, minY, maxX, maxY, padding = 1.5) {
    this.painter.resize();
    const w = this.painter.width || 600;
    const h = this.painter.height || 400;
    const spanX = maxX - minX + padding * 2 + 6;
    const spanY = maxY - minY + padding * 2 + 6;
    const cell = clamp(Math.min(w / spanX, h / spanY), MIN_CELL, MAX_CELL);
    this.view.cell = cell;
    this.view.ox = w / 2 - ((minX + maxX) / 2) * cell;
    this.view.oy = h / 2 + ((minY + maxY) / 2) * cell;
    this.requestDraw();
    if (this.handlers.onView) this.handlers.onView(this.view);
  }

  setLayers(layers) {
    this.layers = layers;
    this.requestDraw();
  }

  setMarkers(markers) {
    this.markers = markers;
    this.requestDraw();
  }

  setOptions(patch) {
    Object.assign(this.options, patch);
    this.requestDraw();
  }

  requestDraw() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.drawNow();
    });
  }

  drawNow() {
    this.painter.resize();
    const o = this.options;
    this.painter.draw(this.view, {
      layers: this.layers,
      markers: this.markers,
      hover: this.hover,
      grid: o.grid,
      axes: o.axes,
      labels: o.labels,
      raster: o.raster
    });
  }
}
