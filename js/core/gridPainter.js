const THEME = {
  bg: '#0e1219',
  rasterBg: '#151b27',
  gridMinor: '#212a3b',
  gridMajor: '#33415c',
  axis: '#a9bbe0',
  label: '#9fb0cc',
  frame: '#4a5b7d',
  hover: '#ffffff',
  marker: '#ffffff'
};

const LABEL_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
const ZERO = { x: 0, y: 0 };

function labelStep(cell) {
  for (const s of LABEL_STEPS) if (s * cell >= 46) return s;
  return LABEL_STEPS[LABEL_STEPS.length - 1];
}

export class GridPainter {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.width = 1;
    this.height = 1;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    this.width = rect.width;
    this.height = rect.height;
    return { width: rect.width, height: rect.height };
  }

  draw(view, options) {
    const { cell, ox, oy } = view;
    const o = options || {};
    const layers = o.layers || [];
    const dpr = this.dpr;
    const W = Math.round(this.width * dpr);
    const H = Math.round(this.height * dpr);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = THEME.bg;
    ctx.fillRect(0, 0, W, H);
    const c = cell * dpr;
    const X0 = ox * dpr;
    const Y0 = oy * dpr;
    const px = (wx) => X0 + wx * c;
    const py = (wy) => Y0 - wy * c;
    const align = (v) => Math.round(v);
    const t = Math.max(1, Math.round(dpr));

    const raster = o.raster || null;
    const rx = raster ? raster.offsetX || 0 : 0;
    const ry = raster ? raster.offsetY || 0 : 0;
    let l = 0, tp = 0, r = 0, b = 0;
    if (raster) {
      l = align(px(-rx - 0.5));
      tp = align(py(raster.height - 1 - ry + 0.5));
      r = align(px(raster.width - 1 - rx + 0.5));
      b = align(py(-ry - 0.5));
      ctx.fillStyle = THEME.rasterBg;
      ctx.fillRect(l, tp, r - l, b - tp);
    }

    const wx0 = Math.floor(-X0 / c) - 1;
    const wx1 = Math.ceil((W - X0) / c) + 1;
    const wy0 = Math.floor((Y0 - H) / c) - 1;
    const wy1 = Math.ceil(Y0 / c) + 1;

    if (o.grid && c >= 5) {
      const step = labelStep(cell);
      for (let wx = wx0; wx <= wx1; wx++) {
        ctx.fillStyle = wx % step === 0 ? THEME.gridMajor : THEME.gridMinor;
        ctx.fillRect(align(px(wx - 0.5)), 0, 1, H);
      }
      for (let wy = wy0; wy <= wy1; wy++) {
        ctx.fillStyle = wy % step === 0 ? THEME.gridMajor : THEME.gridMinor;
        ctx.fillRect(0, align(py(wy - 0.5)), W, 1);
      }
    }

    for (const layer of layers) {
      const grid = layer.grid;
      if (!grid) continue;
      const lo = layer.offset || ZERO;
      const gw = grid.width;
      const gh = grid.height;
      const lx0 = Math.max(0, Math.floor(wx0 + lo.x));
      const lx1 = Math.min(gw - 1, Math.ceil(wx1 + lo.x));
      const ly0 = Math.max(0, Math.floor(wy0 + lo.y));
      const ly1 = Math.min(gh - 1, Math.ceil(wy1 + lo.y));
      if (lx0 > lx1 || ly0 > ly1) continue;
      ctx.fillStyle = layer.color || '#ffffff';
      const op = layer.opacity ?? 1;
      const data = grid.data;
      for (let ly = ly0; ly <= ly1; ly++) {
        const base = ly * gw;
        const top = align(py(ly - lo.y + 0.5));
        const bottom = align(py(ly - lo.y - 0.5));
        for (let lx = lx0; lx <= lx1; lx++) {
          const v = data[base + lx];
          if (v <= 0) continue;
          const left = align(px(lx - lo.x - 0.5));
          const right = align(px(lx - lo.x + 0.5));
          ctx.globalAlpha = Math.min(1, v) * op;
          ctx.fillRect(left, top, right - left, bottom - top);
        }
      }
      ctx.globalAlpha = 1;
    }

    if (o.axes) {
      const axisY = align(py(0));
      const axisX = align(px(0));
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = THEME.axis;
      if (axisY >= 0 && axisY <= H) {
        ctx.fillRect(0, axisY - (t >> 1), W, t);
        const ah = 6 * t;
        for (let i = 0; i < ah; i++) ctx.fillRect(W - 1 - i, axisY - (ah - i), 1, 2 * (ah - i) - 1 + t);
      }
      if (axisX >= 0 && axisX <= W) {
        ctx.fillRect(axisX - (t >> 1), 0, t, H);
        const ah = 6 * t;
        for (let i = 0; i < ah; i++) ctx.fillRect(axisX - (ah - i), i, 2 * (ah - i) - 1 + t, 1);
      }
      ctx.globalAlpha = 1;

      if (o.labels) {
        const step = labelStep(cell);
        const fontPx = Math.round(12 * dpr);
        ctx.font = `${fontPx}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillStyle = THEME.label;
        ctx.globalAlpha = 0.95;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        const ly = Math.min(H - fontPx * 0.9, Math.max(fontPx * 0.9, axisY + 5 * dpr + fontPx * 0.6));
        for (let k = Math.ceil(wx0 / step); k <= Math.floor(wx1 / step); k++) {
          if (k !== 0) ctx.fillText(String(k * step), align(px(k * step)), ly);
        }
        const widest = ctx.measureText('-1000').width;
        const lx = Math.min(W - 5 * dpr, Math.max(widest + 6 * dpr, axisX - 7 * dpr));
        ctx.textAlign = 'right';
        for (let k = Math.ceil(wy0 / step); k <= Math.floor(wy1 / step); k++) {
          if (k !== 0) ctx.fillText(String(k * step), lx, align(py(k * step)));
        }
        ctx.fillText('0', lx, Math.min(H - fontPx * 0.6, Math.max(fontPx * 0.6, axisY + fontPx * 0.75)));
        ctx.fillStyle = THEME.axis;
        ctx.font = `italic ${Math.round(14 * dpr)}px "Segoe UI", system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText('x', W - 16 * dpr, Math.min(H - 10 * dpr, Math.max(10 * dpr, axisY - 10 * dpr)));
        ctx.textAlign = 'center';
        ctx.fillText('y', Math.min(W - 12 * dpr, Math.max(12 * dpr, axisX + 12 * dpr)), 10 * dpr);
        ctx.globalAlpha = 1;
      }
    }

    if (raster) {
      ctx.fillStyle = THEME.frame;
      ctx.fillRect(l, tp, r - l, t);
      ctx.fillRect(l, b - t, r - l, t);
      ctx.fillRect(l, tp, t, b - tp);
      ctx.fillRect(r - t, tp, t, b - tp);
    }

    for (const m of o.markers || []) {
      const X = px(m.x);
      const Y = py(m.y);
      const s = Math.max(4 * dpr, c * 0.16);
      ctx.fillStyle = m.color || THEME.marker;
      ctx.fillRect(X - s, Y - t / 2, 2 * s + 1, t);
      ctx.fillRect(X - t / 2, Y - s, t, 2 * s + 1);
      if (m.label) {
        const fontPx = Math.round(12 * dpr);
        ctx.font = `${fontPx}px "Segoe UI", system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        const tx = X + 6 * dpr;
        const ty = Y - 6 * dpr;
        const tw = ctx.measureText(m.label).width;
        ctx.fillStyle = 'rgba(8,11,17,0.85)';
        ctx.fillRect(tx - 3 * dpr, ty - fontPx, tw + 6 * dpr, fontPx * 1.25);
        ctx.fillStyle = m.color || THEME.marker;
        ctx.fillText(m.label, tx, ty);
      }
    }

    if (o.hover) {
      const hl = align(px(o.hover.x - 0.5));
      const hr = align(px(o.hover.x + 0.5));
      const ht = align(py(o.hover.y + 0.5));
      const hb = align(py(o.hover.y - 0.5));
      ctx.fillStyle = THEME.hover;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(hl, ht, hr - hl, t);
      ctx.fillRect(hl, hb - t, hr - hl, t);
      ctx.fillRect(hl, ht, t, hb - ht);
      ctx.fillRect(hr - t, ht, t, hb - ht);
      ctx.globalAlpha = 1;
    }
  }
}
