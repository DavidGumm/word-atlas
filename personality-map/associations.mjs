// How strongly people associate two traits, measured by an embedding model run on this Mac.
// The thesauruses and traits.txt decide what KIND of link two traits have; this decides how strongly
// they go together in real writing, which is roughly what an AI will drift toward when it sees the word.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';

const PYTHON = process.env.EMBED_PYTHON || `${homedir()}/.local/share/silica-engine-mac26/bin/python3`;
const MODEL = 'Qwen/Qwen3-Embedding-0.6B (MLX 4-bit)', PULLS = 8, CONTRAST = 50;

// template: how each trait is phrased for the model, e.g. "a {} person". The phrase picks the right sense of the word.
export function associate(traits, { cache, template }) {
  const text = id => template.replace('{}', traits[id].label.toLowerCase());
  const saved = existsSync(cache) ? JSON.parse(readFileSync(cache, 'utf8')) : {};
  const same = saved.model === MODEL && saved.template === template, vec = same ? saved.vectors : {}, seen = same ? saved.texts : {};
  const ids = Object.keys(traits), todo = Object.fromEntries(ids.filter(id => !vec[id] || seen[id] !== text(id)).map(id => [id, text(id)]));
  if (Object.keys(todo).length) {
    console.log(`Embedding ${Object.keys(todo).length} new trait(s) with ${MODEL}...`);
    const run = spawnSync(PYTHON, ['-I', new URL('embed.py', import.meta.url).pathname], { input: JSON.stringify(todo), maxBuffer: 1 << 30, encoding: 'utf8' });
    if (run.status !== 0) {
      console.warn(`Could not run the embedding model, so association data is left out.\n${(run.stderr || run.error?.message || '').trim().split('\n').at(-1)}\nSet EMBED_PYTHON to a Python with mlx and mlx_lm installed.`);
      return null;
    }
    for (const [id, v] of Object.entries(JSON.parse(run.stdout))) { vec[id] = v; seen[id] = todo[id]; }
    const keep = new Set(ids);
    writeFileSync(cache, JSON.stringify({ model: MODEL, template, texts: Object.fromEntries(ids.map(i => [i, seen[i]])), vectors: Object.fromEntries(Object.entries(vec).filter(([i]) => keep.has(i))) }));
  }

  // Closeness of every pair. Some words sit close to everything (Old, Dark), so each word's
  // average closeness to its 10 nearest neighbours is subtracted (CSLS), which stops them winning every list.
  const dot = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) s += a[k] * b[k]; return s; };
  const n = ids.length, sim = ids.map(a => ids.map(b => (a === b ? -Infinity : dot(vec[a], vec[b]))));
  const hub = sim.map(row => [...row].sort((x, y) => y - x).slice(0, 10).reduce((s, x) => s + x, 0) / 10);
  const raw = (i, j) => 2 * sim[i][j] - hub[i] - hub[j];
  const all = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) all.push(raw(i, j));
  all.sort((x, y) => x - y);
  const pct = v => { let lo = 0, hi = all.length; while (lo < hi) { const m = (lo + hi) >> 1; all[m] < v ? lo = m + 1 : hi = m; } return Math.round(100 * lo / all.length); };

  // association: 0-100, the pair's rank among every possible pair. 90 means closer than 90% of all pairs.
  for (let i = 0; i < n; i++) {
    const t = traits[ids[i]], linked = new Set([...t.similar, ...t.complementary, ...t.opposing]), score = j => pct(raw(i, j));
    const near = ids.map((_, j) => j).filter(j => j !== i && !t.opposing.includes(ids[j])).sort((a, b) => raw(i, b) - raw(i, a)).slice(0, PULLS);
    t.pulls = near.map(j => ids[j]);
    t.association = Object.fromEntries(ids.map((id, j) => [id, j]).filter(([id]) => linked.has(id) || t.pulls.includes(id)).map(([id, j]) => [id, score(j)]));
    t.contrast = t.complementary.filter(o => t.association[o] < CONTRAST);
  }
  return { model: MODEL, template, pulls: PULLS, contrastBelow: CONTRAST };
}
