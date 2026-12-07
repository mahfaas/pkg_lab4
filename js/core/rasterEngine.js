export class RasterEngine {
  static stepLine(x0, y0, x1, y1, target) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const adx = dx < 0 ? -dx : dx;
    const ady = dy < 0 ? -dy : dy;
    const sx = dx < 0 ? -1 : 1;
    const sy = dy < 0 ? -1 : 1;
    if (adx >= ady) {
      const k = adx === 0 ? 0 : ady / adx;
      for (let i = 0; i <= adx; i++) {
        target.setPixel(x0 + sx * i, y0 + sy * Math.round(k * i), 1);
      }
    } else {
      const k = adx / ady;
      for (let i = 0; i <= ady; i++) {
        target.setPixel(x0 + sx * Math.round(k * i), y0 + sy * i, 1);
      }
    }
  }

  static ddaLine(x0, y0, x1, y1, target) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    if (steps === 0) {
      target.setPixel(x0, y0, 1);
      return;
    }
    const xi = dx / steps;
    const yi = dy / steps;
    let x = x0;
    let y = y0;
    for (let i = 0; i <= steps; i++) {
      target.setPixel(Math.round(x), Math.round(y), 1);
      x += xi;
      y += yi;
    }
  }

  static bresenhamLine(x0, y0, x1, y1, target) {
    let dx = x1 - x0;
    let dy = y1 - y0;
    const sx = dx >= 0 ? 1 : -1;
    const sy = dy >= 0 ? 1 : -1;
    if (dx < 0) dx = -dx;
    if (dy < 0) dy = -dy;
    let x = x0;
    let y = y0;
    if (dx >= dy) {
      const d1 = 2 * dy;
      const d2 = d1 - 2 * dx;
      let d = d1 - dx;
      for (;;) {
        target.setPixel(x, y, 1);
        if (x === x1) break;
        x += sx;
        if (d < 0) {
          d += d1;
        } else {
          y += sy;
          d += d2;
        }
      }
    } else {
      const d1 = 2 * dx;
      const d2 = d1 - 2 * dy;
      let d = d1 - dy;
      for (;;) {
        target.setPixel(x, y, 1);
        if (y === y1) break;
        y += sy;
        if (d < 0) {
          d += d1;
        } else {
          x += sx;
          d += d2;
        }
      }
    }
  }

  static bresenhamCircle(cx, cy, r, target) {
    if (r < 0) r = -r;
    let x = 0;
    let y = r;
    let d = 1 - r;
    for (;;) {
      target.setPixel(cx + x, cy + y, 1);
      target.setPixel(cx - x, cy + y, 1);
      target.setPixel(cx - x, cy - y, 1);
      target.setPixel(cx + x, cy - y, 1);
      target.setPixel(cx + y, cy + x, 1);
      target.setPixel(cx - y, cy + x, 1);
      target.setPixel(cx - y, cy - x, 1);
      target.setPixel(cx + y, cy - x, 1);
      if (x >= y) break;
      if (d < 0) {
        d += 2 * x + 3;
      } else {
        d += 2 * (x - y) + 5;
        y--;
      }
      x++;
    }
  }

  static drawLine(id, x0, y0, x1, y1, target) {
    switch (id) {
      case 'step': return RasterEngine.stepLine(x0, y0, x1, y1, target);
      case 'dda': return RasterEngine.ddaLine(x0, y0, x1, y1, target);
      case 'bresenham': return RasterEngine.bresenhamLine(x0, y0, x1, y1, target);
      default: throw new Error('unknown line algorithm: ' + id);
    }
  }

  static drawLines(id, segs, target) {
    for (let i = 0; i < segs.length; i += 4) {
      RasterEngine.drawLine(id, segs[i], segs[i + 1], segs[i + 2], segs[i + 3], target);
    }
  }

  static drawCircles(circles, target) {
    for (let i = 0; i < circles.length; i += 3) {
      RasterEngine.bresenhamCircle(circles[i], circles[i + 1], circles[i + 2], target);
    }
  }
}
