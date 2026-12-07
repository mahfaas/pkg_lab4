export class VirtualGrid {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.data = new Float32Array(width * height);
    this.writes = 0;
  }

  clear() {
    this.data.fill(0);
    this.writes = 0;
  }

  setPixel(x, y, intensity = 1) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    const i = y * this.width + x;
    if (intensity > this.data[i]) this.data[i] = intensity;
    this.writes++;
    return true;
  }

  get(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.data[y * this.width + x];
  }

  litCount() {
    let n = 0;
    const d = this.data;
    for (let i = 0; i < d.length; i++) if (d[i] > 0) n++;
    return n;
  }
}

export class RecordingTarget {
  constructor(target = null) {
    this.target = target;
    this.xs = [];
    this.ys = [];
    this.intensities = [];
  }

  setPixel(x, y, intensity = 1) {
    this.xs.push(x);
    this.ys.push(y);
    this.intensities.push(intensity);
    if (this.target) this.target.setPixel(x, y, intensity);
  }

  get count() {
    return this.xs.length;
  }

  replay(target, limit = this.count) {
    for (let i = 0; i < limit; i++) target.setPixel(this.xs[i], this.ys[i], this.intensities[i]);
  }
}
