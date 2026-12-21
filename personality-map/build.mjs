// Reads traits.txt and archetypes.txt, checks it, writes personality-map.json and personality-map.html.
import { readFileSync, writeFileSync } from 'node:fs';
import { associate } from './associations.mjs';
const at = f => new URL(f, import.meta.url);
const norm = s => s.normalize('NFC').trim().toLowerCase();
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const list = s => s.split(',').map(x => x.trim()).filter(Boolean);
const TONE = { '+': 'virtue', 0: 'neutral', '-': 'flaw' };
const REL = { '=': 'similar', '+': 'complementary', '!': 'opposing' };

const errors = [], clusters = {}, traits = {}, tags = {}, lookup = new Map(), links = [];
const seed = new Set(readFileSync(at('seed.md'), 'utf8').split('\n').map(norm).filter(Boolean));
const register = (name, id) => {
  const k = norm(name);
  if (lookup.has(k) && lookup.get(k) !== id) errors.push(`duplicate name: ${name}`);
  lookup.set(k, id);
};

let cluster = null, inTags = false;
readFileSync(at('traits.txt'), 'utf8').split('\n').forEach((raw, i) => {
  const line = raw.trim();
  if (line === '## TAGS') { inTags = true; return; }
  if (line.startsWith('## ')) {
    const [id, label, opposite] = line.slice(3).split(' / ');
    clusters[cluster = id] = { label, opposite };
    return;
  }
  if (!line || line.startsWith('#')) return;
  const [head, meta, ...rels] = line.split('|').map(s => s.trim());
  const m = head.match(/^(.*?)(?:\s*\((.*)\))?$/);
  const label = m[1], aliases = m[2] ? m[2].split(';').map(s => s.trim()) : [], id = slug(label);
  if (traits[id] || tags[id]) errors.push(`line ${i + 1}: ${label} defined twice`);
  [label, ...aliases].forEach(n => register(n, id));
  const source = [label, ...aliases].some(n => seed.has(norm(n))) ? 'seed' : 'added';
  if (inTags) { tags[id] = { label, aliases, kind: meta, source, suggests: list(rels[0]) }; return; }
  if (!/^[+0-][123]$/.test(meta)) errors.push(`line ${i + 1}: bad tone "${meta}"`);
  traits[id] = { label, aliases, cluster, tone: TONE[meta[0]], intensity: +meta[1], source, similar: [], complementary: [], opposing: [] };
  for (const r of rels) {
    if (!REL[r[0]]) errors.push(`line ${i + 1}: bad link "${r}"`);
    list(r.slice(1)).forEach((t, place) => {
      const [, name, pin] = t.match(/^(.*?)(?:\*([1-5]))?$/);
      links.push([id, name, REL[r[0]], i + 1, place, pin ? +pin : null]);
    });
  }
});

const seen = new Map(), edges = [];
for (const [a, name, type, line, place, pin] of links) {
  const b = lookup.get(norm(name));
  if (!b || !traits[b]) { errors.push(`line ${line}: unknown trait "${name}"`); continue; }
  if (a === b) { errors.push(`line ${line}: ${name} links to itself`); continue; }
  const key = [a, b].sort().join('|');
  if (seen.has(key)) {
    if (seen.get(key).type !== type) errors.push(`line ${line}: ${key} is ${type}, but line ${seen.get(key).line} says ${seen.get(key).type}`);
    const e = seen.get(key).edge;
    e.mentions.push(place); e.pin ??= pin;
    continue;
  }
  const [source, target] = [a, b].sort();
  const edge = { source, target, type, mentions: [place], pin };
  seen.set(key, { type, line, edge });
  edges.push(edge);
  traits[a][type].push(b); traits[b][type].push(a);
}
for (const t of Object.values(traits)) for (const r of Object.values(REL)) {
  if (!t[r].length) errors.push(`${t.label} has no ${r} links`);
}
// Opposites that share a close synonym usually mean one of the three links is wrong.
for (const e of edges) if (e.type === 'opposing') for (const m of traits[e.source].similar)
  if (traits[m].similar.includes(e.target)) errors.push(`${e.source} opposes ${e.target}, but both are similar to ${m}`);
for (const t of Object.values(tags)) t.suggests = t.suggests.map(n => {
  const id = lookup.get(norm(n));
  if (!traits[id]) errors.push(`tag ${t.label}: unknown trait "${n}"`);
  return id;
});
for (const s of seed) if (!lookup.has(s)) errors.push(`seed entry missing: ${s}`);
for (const [id, c] of Object.entries(clusters)) if (clusters[c.opposite]?.opposite !== id) errors.push(`cluster ${id}: opposite is not mutual`);

// --- archetypes.txt ---
const archetypes = {}, archName = new Map(), CORE = 8, SHADOW = 5;
let arch = null;
readFileSync(at('archetypes.txt'), 'utf8').split('\n').forEach((raw, i) => {
  const line = raw.trim(), bad = m => errors.push(`archetypes.txt line ${i + 1}: ${m}`);
  if (line.startsWith('## ')) {
    const m = line.slice(3).match(/^(.*?)(?:\s*\((.*)\))?$/), id = slug(m[1]);
    archName.set(norm(m[1]), id);
    arch = archetypes[id] = { label: m[1], aliases: m[2] ? m[2].split(';').map(s => s.trim()) : [], drive: '', wants: '', fears: '', core: [], shadow: [], allies: [], opposite: null };
  } else if (line && !line.startsWith('#')) {
    const [, key, value] = line.match(/^(\w+):\s*(.*)$/) || [];
    if (key === 'core' || key === 'shadow') arch[key] = list(value).map(n => { const id = lookup.get(norm(n)); if (!traits[id]) bad(`unknown trait "${n}"`); return id; });
    else if (key === 'ally') arch.allies = list(value);
    else if (['drive', 'wants', 'fears', 'opposite'].includes(key)) arch[key] = value;
    else bad(`cannot read "${line}"`);
  }
});
for (const a of Object.values(archetypes)) {
  const find = n => archName.get(norm(n || '')) ?? (errors.push(`${a.label}: unknown archetype "${n}"`), null);
  a.opposite = find(a.opposite); a.allies = a.allies.map(find);
  if (a.core.length !== CORE || a.shadow.length !== SHADOW) errors.push(`${a.label}: needs ${CORE} core and ${SHADOW} shadow traits`);
}
for (const [id, a] of Object.entries(archetypes)) {
  if (archetypes[a.opposite]?.opposite !== id) errors.push(`${a.label}: opposite is not mutual`);
  for (const b of a.allies) if (archetypes[b] && !archetypes[b].allies.includes(id)) archetypes[b].allies.push(id);
}
for (const [id, a] of Object.entries(archetypes)) if (a.allies.includes(a.opposite) || a.allies.includes(id)) errors.push(`${a.label}: ally clashes with opposite or itself`);

if (errors.length) { console.error(errors.join('\n') + `\n${errors.length} problem(s); nothing written.`); process.exit(1); }

// --- Rank the links ---
// Score blends: how early the link is listed in traits.txt, whether both traits list each other,
// how much of their wider network agrees, and how well tone, intensity and group fit the link type.
// Scores are then ranked within each type, so a 5 is a top-10% link of its kind. "Name*5" in traits.txt pins one.
const ids = Object.keys(traits), type = new Map();
for (const e of edges) { type.set(`${e.source}|${e.target}`, e.type); type.set(`${e.target}|${e.source}`, e.type); }
const VALUE = { similar: 1, opposing: -1, complementary: 0.35 };
const vector = id => new Map([[id, 1], ...ids.filter(x => type.has(`${id}|${x}`)).map(x => [x, VALUE[type.get(`${id}|${x}`)]])]);
const vectors = Object.fromEntries(ids.map(id => [id, vector(id)]));
const length = v => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0));
function agreement(a, b) { // cosine over everyone except the pair itself
  let dot = 0;
  for (const [k, x] of vectors[a]) if (k !== a && k !== b && vectors[b].has(k)) dot += x * vectors[b].get(k);
  return dot / (length(vectors[a]) * length(vectors[b]));
}
function percentiles(items, value) {
  const sorted = items.map(value).sort((x, y) => x - y);
  return new Map(items.map(i => { const v = value(i), lo = sorted.findIndex(x => x >= v), hi = sorted.findLastIndex(x => x <= v); return [i, (lo + hi) / 2 / Math.max(1, sorted.length - 1)]; }));
}
for (const kind of Object.values(REL)) {
  const group = edges.filter(e => e.type === kind);
  const network = percentiles(group, e => agreement(e.source, e.target) * (kind === 'opposing' ? -1 : 1));
  const raw = e => {
    const a = traits[e.source], b = traits[e.target];
    const listed = Math.max(0.2, 1 - Math.min(...e.mentions) * 0.25), mutual = e.mentions.length > 1 ? 1 : 0;
    const close = 1 - Math.abs(a.intensity - b.intensity) / 2;
    const fit = kind === 'similar' ? ((a.tone === b.tone) + close + (a.cluster === b.cluster)) / 3
      : kind === 'opposing' ? ((clusters[a.cluster].opposite === b.cluster) + close + (a.tone !== b.tone)) / 3
      : ((a.cluster !== b.cluster) + close) / 2;
    return 0.3 * listed + 0.15 * mutual + 0.35 * network.get(e) + 0.2 * fit;
  };
  const rank = percentiles(group, raw);
  for (const e of group) {
    const p = rank.get(e);
    e.score = Math.round(p * 100);
    e.strength = p >= 0.9 ? 5 : p >= 0.7 ? 4 : p >= 0.3 ? 3 : p >= 0.1 ? 2 : 1;
    if (e.pin) { e.strength = e.pin; e.score = [5, 20, 50, 80, 95][e.pin - 1]; e.pinned = true; }
  }
}
for (const t of Object.values(traits)) t.strength = {};
for (const e of edges) {
  traits[e.source].strength[e.target] = traits[e.target].strength[e.source] = e.strength;
  traits[e.source].score = { ...traits[e.source].score, [e.target]: e.score }; traits[e.target].score = { ...traits[e.target].score, [e.source]: e.score };
  delete e.mentions; delete e.pin;
}
for (const t of Object.values(traits)) {
  for (const r of Object.values(REL)) t[r].sort((a, b) => t.score[b] - t.score[a] || a.localeCompare(b));
  delete t.score;
}

// --- Closest archetypes for every trait ---
// Core and shadow traits are fixed points; everything else inherits from its links, weighted by strength.
const fit = Object.fromEntries(Object.entries(archetypes).map(([aid, a]) => {
  const fixed = new Map([...a.shadow.map((t, i) => [t, 0.8 - i * 0.04]), ...a.core.map((t, i) => [t, 1 - i * 0.04])]);
  let v = Object.fromEntries(ids.map(id => [id, fixed.get(id) ?? 0]));
  for (let step = 0; step < 30; step++) v = Object.fromEntries(ids.map(id => {
    if (fixed.has(id)) return [id, fixed.get(id)];
    let sum = 0, weight = 0;
    for (const [kind, w] of [['similar', 1], ['complementary', 0.25], ['opposing', -0.4]])
      for (const o of traits[id][kind]) { const k = w * traits[id].strength[o]; sum += k * v[o]; weight += Math.abs(k); }
    return [id, Math.max(0, 0.9 * sum / weight)];
  }));
  return [aid, v];
}));
// Level the field first, so archetypes with well-connected traits don't claim everything.
const anchored = new Set(Object.values(archetypes).flatMap(a => [...a.core, ...a.shadow]));
const mean = Object.fromEntries(Object.entries(fit).map(([a, v]) => { const free = ids.filter(i => !anchored.has(i)); return [a, free.reduce((s, i) => s + v[i], 0) / free.length]; }));
const avg = Object.values(mean).reduce((s, x) => s + x, 0) / Object.keys(mean).length;
for (const id of ids) {
  const scored = Object.entries(archetypes).map(([a, x]) => {
    const role = x.core.includes(id) ? 'core' : x.shadow.includes(id) ? 'shadow' : 'related';
    return { id: a, role, s: role === 'related' ? Math.min(0.75, fit[a][id] * avg / mean[a]) : fit[a][id] };
  }).sort((p, q) => q.s - p.s).filter(x => x.s > 0);
  traits[id].archetypes = scored.slice(0, 3).map(({ id, role, s }) => ({ id, role, fit: Math.max(1, Math.round(s * 100)) }));
  if (!scored.length) console.warn(`${id}: no archetype fit`);
}

// --- Web layout: linked traits pull together, opposites push apart ---
const start = ids.map((_, i) => { const r = 18 * Math.sqrt(i + 0.5), q = i * 2.39996; return [r * Math.cos(q), r * Math.sin(q)]; });
const P = start, at2 = Object.fromEntries(ids.map((id, i) => [id, i]));
for (let step = 0, STEPS = 400; step < STEPS; step++) {
  const F = P.map(([x, y]) => [-x * 0.02, -y * 0.02]);
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], d2 = dx * dx + dy * dy + 1, f = 420 / d2 + (d2 < 484 ? 0.25 : 0);
    F[i][0] += dx * f; F[i][1] += dy * f; F[j][0] -= dx * f; F[j][1] -= dy * f;
  }
  for (const e of edges) {
    const i = at2[e.source], j = at2[e.target], dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], d = Math.hypot(dx, dy) + 1;
    const f = e.type === 'similar' ? 0.02 * e.strength : e.type === 'complementary' ? 0.002 * e.strength : -0.6 * e.strength / d;
    F[i][0] += dx * f; F[i][1] += dy * f; F[j][0] -= dx * f; F[j][1] -= dy * f;
  }
  const limit = 30 * (1 - step / STEPS) + 0.5;
  F.forEach(([x, y], i) => { const m = Math.hypot(x, y) || 1, k = Math.min(m, limit) / m; P[i][0] += x * k; P[i][1] += y * k; });
}
ids.forEach((id, i) => { traits[id].web = P[i].map(Math.round); });

// Same idea in three dimensions, for the 3D map.
const Q = ids.map((_, i) => { const y = 1 - 2 * ((i * 0.7548777) % 1), a = 2 * Math.PI * ((i * 0.5698403) % 1), s = Math.sqrt(1 - y * y), r = 40 * Math.cbrt(i + 0.5); return [r * s * Math.cos(a), r * y, r * s * Math.sin(a)]; });
for (let step = 0, STEPS = 400; step < STEPS; step++) {
  const F = Q.map(p => p.map(x => -x * 0.02));
  const push = (i, j, dx, dy, dz, f) => { F[i][0] += dx * f; F[i][1] += dy * f; F[i][2] += dz * f; F[j][0] -= dx * f; F[j][1] -= dy * f; F[j][2] -= dz * f; };
  for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) {
    const dx = Q[i][0] - Q[j][0], dy = Q[i][1] - Q[j][1], dz = Q[i][2] - Q[j][2];
    push(i, j, dx, dy, dz, 420 / (dx * dx + dy * dy + dz * dz + 1));
  }
  for (const e of edges) {
    const i = at2[e.source], j = at2[e.target], dx = Q[j][0] - Q[i][0], dy = Q[j][1] - Q[i][1], dz = Q[j][2] - Q[i][2];
    push(i, j, dx, dy, dz, e.type === 'similar' ? 0.02 * e.strength : e.type === 'complementary' ? 0.002 * e.strength : -0.6 * e.strength / (Math.hypot(dx, dy, dz) + 1));
  }
  const limit = 30 * (1 - step / STEPS) + 0.5;
  F.forEach((f, i) => { const m = Math.hypot(...f) || 1, k = Math.min(m, limit) / m; f.forEach((x, a) => { Q[i][a] += x * k; }); });
}
ids.forEach((id, i) => { traits[id].web3 = Q[i].map(Math.round); });

// --- How strongly each pair is associated in real writing (see associations.mjs) ---
const association = associate(traits, { cache: at('embeddings.json').pathname, template: 'a {} person' });
if (association) for (const e of edges) e.association = traits[e.source].association[e.target];

const n = o => Object.keys(o).length, count = t => edges.filter(e => e.type === t).length;
const data = {
  meta: {
    traits: n(traits), archetypes: n(archetypes), tags: n(tags), clusters: n(clusters), edges: edges.length,
    similar: count('similar'), complementary: count('complementary'), opposing: count('opposing'), association,
  },
  clusters, archetypes, traits, tags, edges,
};
writeFileSync(at('personality-map.json'), JSON.stringify(data, null, 2));
writeFileSync(at('personality-map.html'), readFileSync(at('viewer.template.html'), 'utf8').replace('__DATA__', () => JSON.stringify(data).replace(/</g, '\\u003c')));
const fromSeed = Object.values(traits).filter(t => t.source === 'seed').length;
console.log(data.meta, { seedEntries: seed.size, traitsFromSeed: fromSeed, traitsAdded: n(traits) - fromSeed });
