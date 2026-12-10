// CPU frame-budget check for the simulation (headless: no GPU / render cost).
//   node tools/profile.mjs [strategy=fortress] [seed=11] [days=12]
// Times every engine system per 0.1 s step. A real frame runs the same systems once, so
// avg/p95 here are a lower bound on the main-thread cost of one game tick.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , strategy = 'fortress', seed = '11', days = '12'] = process.argv;
const BUDGET_MS = 4; // AI + combat share of a 16.7 ms frame (see performance-optimization budgets)
const bundle = join(tmpdir(), 'village-profile.cjs');
const result = await build({
  entryPoints: [fileURLToPath(new URL('./simulate.ts', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/"' },
  logLevel: 'warning',
});
writeFileSync(
  bundle,
  'globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};\n' +
    result.outputFiles[0].text
);

const out = execFileSync(process.execPath, [bundle, strategy, seed], {
  encoding: 'utf8',
  maxBuffer: 1 << 24,
  env: { ...process.env, PROFILE: '1', DAYS: days },
});
const r = JSON.parse(out.trim().split('\n').pop());
const p = r.perf;
console.log(
  `${strategy} seed ${seed} ${days}d pop ${r.population} bld ${r.buildings} | ` +
    `step avg ${p.avgMs}ms p95 ${p.p95Ms}ms p99 ${p.p99Ms}ms max ${p.maxMs}ms`
);
console.log('systems total ms:', JSON.stringify(p.systemsMs));
console.log('grid calls:', JSON.stringify(p.calls));
if (p.slow.length) console.log('slow steps (>3ms):\n  ' + p.slow.join('\n  '));
if (p.p95Ms > BUDGET_MS) {
  console.log(`OVER BUDGET: p95 ${p.p95Ms}ms > ${BUDGET_MS}ms`);
  process.exit(1);
}
