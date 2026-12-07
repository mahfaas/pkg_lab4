const C = (key, label) => ({ key, label });

export function traceStepLine(x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  const sx = dx < 0 ? -1 : 1;
  const sy = dy < 0 ? -1 : 1;
  const alongX = adx >= ady;
  const n = alongX ? adx : ady;
  const k = n === 0 ? 0 : (alongX ? ady : adx) / n;
  const rows = [];
  const pixels = [];
  for (let i = 0; i <= n; i++) {
    const t = k * i;
    const r = Math.round(t);
    const x = alongX ? x0 + sx * i : x0 + sx * r;
    const y = alongX ? y0 + sy * r : y0 + sy * i;
    rows.push({ i, main: alongX ? x : y, t, r, x, y });
    pixels.push({ x, y, intensity: 1 });
  }
  return {
    alongX,
    k,
    columns: [C('i', 'i'), C('main', alongX ? 'x = x₁ + i·sx' : 'y = y₁ + i·sy'), C('t', 'k·i'), C('r', 'round(k·i)'), C('x', 'x'), C('y', 'y')],
    rows,
    pixels
  };
}

export function traceDdaLine(x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const rows = [];
  const pixels = [];
  if (steps === 0) {
    rows.push({ i: 0, x: x0, y: y0, rx: x0, ry: y0 });
    pixels.push({ x: x0, y: y0, intensity: 1 });
  } else {
    const xi = dx / steps;
    const yi = dy / steps;
    let x = x0;
    let y = y0;
    for (let i = 0; i <= steps; i++) {
      const rx = Math.round(x);
      const ry = Math.round(y);
      rows.push({ i, x, y, rx, ry });
      pixels.push({ x: rx, y: ry, intensity: 1 });
      x += xi;
      y += yi;
    }
  }
  return {
    xi: steps === 0 ? 0 : dx / steps,
    yi: steps === 0 ? 0 : dy / steps,
    columns: [C('i', 'i'), C('x', 'x (вещ.)'), C('y', 'y (вещ.)'), C('rx', 'round(x)'), C('ry', 'round(y)')],
    rows,
    pixels
  };
}

export function traceBresenhamLine(x0, y0, x1, y1) {
  let dx = x1 - x0;
  let dy = y1 - y0;
  const sx = dx >= 0 ? 1 : -1;
  const sy = dy >= 0 ? 1 : -1;
  if (dx < 0) dx = -dx;
  if (dy < 0) dy = -dy;
  const alongX = dx >= dy;
  const d1 = 2 * (alongX ? dy : dx);
  const d2 = d1 - 2 * (alongX ? dx : dy);
  let d = d1 - (alongX ? dx : dy);
  let x = x0;
  let y = y0;
  const rows = [];
  const pixels = [];
  const last = alongX ? x1 : y1;
  for (let i = 0; ; i++) {
    pixels.push({ x, y, intensity: 1 });
    const cur = alongX ? x : y;
    const dBefore = d;
    if (cur === last) {
      rows.push({ i, x, y, d: dBefore, test: 'последний пиксель', add: '—', dNext: '—', nx: '—', ny: '—' });
      break;
    }
    let nx = x;
    let ny = y;
    let add;
    let test;
    if (alongX) {
      nx += sx;
      if (d < 0) {
        test = 'd < 0 → осевой';
        add = '+ ' + d1;
        d += d1;
      } else {
        test = 'd ≥ 0 → диагональный';
        add = d2 < 0 ? '− ' + -d2 : '+ ' + d2;
        d += d2;
        ny += sy;
      }
    } else {
      ny += sy;
      if (d < 0) {
        test = 'd < 0 → осевой';
        add = '+ ' + d1;
        d += d1;
      } else {
        test = 'd ≥ 0 → диагональный';
        add = d2 < 0 ? '− ' + -d2 : '+ ' + d2;
        d += d2;
        nx += sx;
      }
    }
    rows.push({ i, x, y, d: dBefore, test, add, dNext: d, nx, ny });
    x = nx;
    y = ny;
  }
  return {
    alongX,
    d1,
    d2,
    columns: [C('i', 'i'), C('x', 'x'), C('y', 'y'), C('d', 'd'), C('test', 'проверка'), C('add', 'прибавить'), C('dNext', 'd′'), C('nx', 'x′'), C('ny', 'y′')],
    rows,
    pixels
  };
}

export function traceBresenhamCircle(cx, cy, r) {
  let x = 0;
  let y = r;
  let d = 1 - r;
  const rows = [];
  const pixels = [];
  for (let i = 0; ; i++) {
    const pts = [[cx + x, cy + y], [cx - x, cy + y], [cx - x, cy - y], [cx + x, cy - y], [cx + y, cy + x], [cx - y, cy + x], [cx - y, cy - x], [cx + y, cy - x]];
    for (const p of pts) pixels.push({ x: p[0], y: p[1], intensity: 1 });
    const dBefore = d;
    if (x >= y) {
      rows.push({ i, x, y, d: dBefore, test: 'x ≥ y → стоп', add: '—', dNext: '—', octant: `${x}, ${y}` });
      break;
    }
    let add;
    let test;
    if (d < 0) {
      test = 'd < 0 → осевой (x+1)';
      add = '+ ' + (2 * x + 3);
      d += 2 * x + 3;
    } else {
      test = 'd ≥ 0 → диагональный (x+1, y−1)';
      const inc = 2 * (x - y) + 5;
      add = inc < 0 ? '− ' + -inc : '+ ' + inc;
      d += inc;
      y--;
    }
    rows.push({ i, x, y, d: dBefore, test, add, dNext: d, octant: `${x}, ${y}` });
    x++;
  }
  return {
    columns: [C('i', 'шаг'), C('x', 'x'), C('y', 'y'), C('d', 'd'), C('test', 'выбор'), C('add', 'прибавить'), C('dNext', 'd′'), C('octant', 'пиксель октанта')],
    rows,
    pixels
  };
}
