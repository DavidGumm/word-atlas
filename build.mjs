// Builds every tool in order, then gathers the finished pages into docs/, which is what gets published.
// Run: node build.mjs        Preview: node serve.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
const at = f => new URL(f, import.meta.url).pathname;
// Order matters: the setting map reuses the personality map's viewer, and the editor embeds the personality map.
for (const dir of ['personality-map', 'setting-map', 'character-maker']) {
  console.log(`Building ${dir}...`);
  execFileSync(process.execPath, ['build.mjs'], { cwd: at(dir), stdio: ['ignore', 'ignore', 'inherit'] });
}
rmSync(at('docs'), { recursive: true, force: true });
mkdirSync(at('docs/data'), { recursive: true });
const copy = (from, to) => copyFileSync(at(from), at(`docs/${to}`));
copy('index.html', 'index.html');
copy('CREDITS.md', 'CREDITS.md');
copy('personality-map/personality-map.html', 'personality-map.html');
copy('setting-map/setting-map.html', 'setting-map.html');
copy('character-maker/character-maker.html', 'character-maker.html');
copy('personality-map/personality-map.json', 'data/personality-map.json');
copy('setting-map/setting-map.json', 'data/setting-map.json');
writeFileSync(at('docs/.nojekyll'), ''); // serve the files as they are
console.log('Done. The site is in docs/. Preview it with: node serve.mjs');
