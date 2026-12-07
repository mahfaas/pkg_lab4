import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, arch } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTiming, DEFAULT_TIMING, LINE_ALGORITHMS } from '../js/algo/timing.js';

const NAMES = { step: 'Пошаговый', dda: 'ЦДА', bresenham: 'Брезенхем' };
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'report_assets');
mkdirSync(outDir, { recursive: true });

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const cfg = {
  ...DEFAULT_TIMING,
  lines: +(args.lines || DEFAULT_TIMING.lines),
  circles: +(args.circles || DEFAULT_TIMING.circles),
  reps: +(args.reps || DEFAULT_TIMING.reps),
  lineAlgorithms: LINE_ALGORITHMS
};

const fmt = (v, d = 2) => v.toFixed(d).replace('.', ',');
const num = (v) => Math.round(v).toLocaleString('ru-RU');

const t0 = performance.now();
const result = runTiming(cfg, (p) => {
  if (process.stdout.isTTY) process.stdout.write(`\r${p.stage}                         `);
});
if (process.stdout.isTTY) process.stdout.write('\n');

const env = {
  cpu: cpus()[0] ? cpus()[0].model.trim() : 'unknown',
  logicalCores: cpus().length,
  node: process.version,
  v8: process.versions.v8,
  platform: `${platform()} ${arch()}`,
  date: new Date().toISOString().slice(0, 10)
};

writeFileSync(join(outDir, 'benchmark.json'), JSON.stringify({ environment: env, ...result }, null, 2));

const table = (headers, rows) => `| ${headers.join(' | ')} |\n|${headers.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`;
const md = [];
md.push(`Условия замера: ${env.cpu}, ${env.logicalCores} логических ядер; ${env.platform}; Node.js ${env.node} (V8 ${env.v8}); ${env.date}. Пиксельная сетка ${cfg.width} × ${cfg.height}.`);
md.push(`Отрезки: ${num(result.segments.count)} шт., по ${num(result.segments.count / 8)} в каждом октанте, длина ${result.segments.minLen}–${result.segments.maxLen} пикселей (всего ${num(result.segments.pixels)}); окружности: ${num(result.circles.count)} шт., радиус ${result.circles.minR}–${result.circles.maxR}. Алгоритмы выполняются поочерёдно на одних и тех же данных; по ${cfg.reps} прогонам после ${cfg.warmup} разогревочных приведены медиана, минимум и максимум.\n`);
md.push('**Отрезки**\n');
md.push(table(['Алгоритм', 'Медиана, мс', 'Мин, мс', 'Макс, мс', 'мкс / отрезок', 'нс / пиксель'], LINE_ALGORITHMS.map((id) => {
  const s = result.lines[id];
  return [NAMES[id], fmt(s.median), fmt(s.min), fmt(s.max), fmt(s.nsPerPrimitive / 1000, 3), fmt(s.nsPerPixel)];
})));
md.push('\n**Окружности**\n');
md.push(table(['Алгоритм', 'Медиана, мс', 'Мин, мс', 'Макс, мс', 'мкс / окружность', 'нс / пиксель'], [['Брезенхем', fmt(result.arcs.median), fmt(result.arcs.min), fmt(result.arcs.max), fmt(result.arcs.nsPerPrimitive / 1000, 3), fmt(result.arcs.nsPerPixel)]]));
writeFileSync(join(outDir, 'benchmark_tables.md'), md.join('\n') + '\n');

console.log(md.join('\n'));
console.log(`\nГотово за ${((performance.now() - t0) / 1000).toFixed(1)} с. Файлы: ${outDir}`);
