// Bundles tools/simulate.ts and runs each strategy in its own process (the engine
// keeps module-level state). Usage: node tools/simulate.mjs [--log]
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const bundle = join(tmpdir(), 'village-simulate.cjs');

// --variant=file.json tries new numbers without touching the game's source:
// [["src/engine/VillagerAI.ts", "old text", "new text"], ...]
const variantArg = process.argv.find((a) => a.startsWith('--variant='));
const variant = variantArg ? JSON.parse(readFileSync(variantArg.slice(10), 'utf8')) : [];
const applied = new Set();
const overrides = {
  name: 'balance-overrides',
  setup(build) {
    build.onLoad({ filter: /\.ts$/ }, ({ path }) => {
      let contents = readFileSync(path, 'utf8');
      variant.forEach(([file, from, to], i) => {
        if (!path.replaceAll('\\', '/').endsWith(file) || !contents.includes(from)) return;
        contents = contents.replaceAll(from, to);
        applied.add(i);
      });
      return { contents, loader: 'ts' };
    });
  },
};
const result = await build({
  entryPoints: [fileURLToPath(new URL('./simulate.ts', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/"' },
  logLevel: 'warning',
  plugins: [overrides],
});
// The game saves to localStorage; give it somewhere harmless to write
writeFileSync(
  bundle,
  'globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};\n' +
    result.outputFiles[0].text
);

if (applied.size !== variant.length) {
  throw new Error(`variant: ${variant.length - applied.size} replacement(s) matched nothing`);
}

const showLog = process.argv.includes('--log');
for (const strategy of ['idle', 'economy', 'defense', 'fortress']) {
  for (const seed of [11, 42, 99]) {
    const out = execFileSync(process.execPath, [bundle, strategy, String(seed)], {
      encoding: 'utf8',
      maxBuffer: 1 << 24,
    });
    const r = JSON.parse(out.trim().split('\n').pop());
    const d = r.deaths;
    console.log(
      `${r.name.padEnd(8)} seed ${String(r.seed).padEnd(3)} day ${String(r.survivedDays).padStart(2)} ` +
        `${r.result.startsWith('lost') ? 'LOST ' : 'alive'} pop ${String(r.population).padStart(2)} ` +
        `deaths starve/cold/combat ${d.starve}/${d.cold}/${d.combat} food ${r.food} fw ${r.firewood} ` +
        `built ${r.buildings} left ${r.unbuilt} kills ${r.kills} | deaths by day ` +
        Object.entries(r.deathDays).map(([day, n]) => `${day}:${n}`).join(' ')
    );
    if (showLog && seed === 42) console.log('   ' + r.log.join('\n   '));
  }
}
