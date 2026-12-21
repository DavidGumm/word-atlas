// Reads setting-traits.txt and archetypes.txt, links the traits using two thesauruses, checks the result,
// and writes setting-map.json and setting-map.html.
import { readFileSync, writeFileSync } from 'node:fs';
import { associate } from '../personality-map/associations.mjs';
import { relate, isAdjective, moby, stats } from './thesaurus.mjs';
const at = f => new URL(f, import.meta.url);
const norm = s => s.normalize('NFC').trim().toLowerCase();
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const list = s => s.split(',').map(x => x.trim()).filter(Boolean);
const TONE = { '+': 'inviting', 0: 'neutral', '-': 'harsh' };
const REL = { '=': 'similar', '+': 'complementary', '!': 'opposing' }, KINDS = Object.values(REL);
const MAX_SIMILAR = 7, MAX_EXTRA_OPPOSING = 5; // how many thesaurus links each trait may ask for

const errors = [], clusters = {}, traits = {}, lookup = new Map(), written = [];
let cluster = null;
readFileSync(at('setting-traits.txt'), 'utf8').split('\n').forEach((raw, i) => {
  const line = raw.trim();
  if (line.startsWith('## ')) { const [id, label, opposite] = line.slice(3).split(' / '); clusters[cluster = id] = { label, opposite }; return; }
  if (!line || line.startsWith('#')) return;
  const [head, meta, ...rels] = line.split('|').map(s => s.trim());
  const m = head.match(/^(.*?)(?:\s*\((.*)\))?$/), label = m[1], aliases = m[2] ? list(m[2].replace(/;/g, ',')) : [], id = slug(label);
  for (const n of [label, ...aliases]) { if (lookup.has(norm(n))) errors.push(`line ${i + 1}: ${n} is already used`); lookup.set(norm(n), id); }
  if (!/^[+0-][123]$/.test(meta)) errors.push(`line ${i + 1}: bad feel "${meta}"`);
  traits[id] = { label, aliases, cluster, tone: TONE[meta[0]], intensity: +meta[1], similar: [], complementary: [], opposing: [] };
  for (const r of rels) {
    if (!REL[r[0]] && r[0] !== 'x') errors.push(`line ${i + 1}: bad link "${r}"`);
    list(r.slice(1)).forEach((t, place) => { const [, name, pin] = t.match(/^(.*?)(?:\*([1-5]))?$/); written.push([id, name, REL[r[0]] ?? 'none', i + 1, place, pin ? +pin : null]); });
  }
});
for (const [id, c] of Object.entries(clusters)) if (clusters[c.opposite]?.opposite !== id) errors.push(`group ${id}: opposite is not mutual`);

// --- Links written by hand ---
const ids = Object.keys(traits), pairs = new Map(), pair = (a, b) => [a, b].sort().join('|');
for (const [a, name, type, line, place, pin] of written) {
  const b = lookup.get(norm(name));
  if (!b) { errors.push(`line ${line}: unknown trait "${name}"`); continue; }
  if (a === b) { errors.push(`line ${line}: ${name} links to itself`); continue; }
  const k = pair(a, b), old = pairs.get(k);
  if (old && old.type !== type) { errors.push(`line ${line}: ${k} is ${type}, but line ${old.line} says ${old.type}`); continue; }
  if (old) { old.mentions.push(place); old.pin ??= pin; } else pairs.set(k, { type, line, mentions: [place], pin, from: ['written by hand'] });
}

// --- Links from the thesauruses ---
const names = id => [traits[id].label, ...traits[id].aliases], offers = Object.fromEntries(ids.map(id => [id, { similar: [], opposing: [] }]));
const facing = (a, b) => clusters[traits[a].cluster].opposite === traits[b].cluster;
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
  const a = ids[i], b = ids[j], all = names(a).flatMap(x => names(b).map(y => relate(x, y)));
  const s = all.reduce((p, q) => q.similar > p.similar ? q : p), o = all.reduce((p, q) => q.opposing > p.opposing ? q : p);
  const have = pairs.get(pair(a, b));
  if (have && have.type !== 'none') { // keep the hand-written type, and note when a thesaurus agrees
    if (have.type === 'similar' && s.similar) { have.evidence = s.similar; have.from.push(...s.why.filter(w => !w.includes('antonym'))); }
    if (have.type === 'opposing' && o.opposing) { have.evidence = o.opposing; have.from.push(...o.why.filter(w => w.includes('antonym'))); }
    continue;
  }
  if (o.opposing >= 0.6 && s.similar < 0.5 && (facing(a, b) || o.opposing === 1)) for (const [x, y] of [[a, b], [b, a]]) offers[x].opposing.push([y, o.opposing, o.why.filter(w => w.includes('antonym'))]);
  // Two words from facing groups can share a stray meaning, so those never count as similar.
  else if (s.similar >= 0.2 && !facing(a, b) && !o.opposing) {
    const sameGroup = traits[a].cluster === traits[b].cluster, score = s.similar + (sameGroup ? 0.15 : 0) - (traits[a].tone !== traits[b].tone ? 0.1 : 0);
    if (sameGroup || s.similar >= 0.3) for (const [x, y] of [[a, b], [b, a]]) offers[x].similar.push([y, score, s.why]);
  }
}
for (const id of ids) for (const [type, max] of [['similar', MAX_SIMILAR], ['opposing', MAX_EXTRA_OPPOSING]])
  for (const [o, evidence, from] of offers[id][type].sort((p, q) => q[1] - p[1]).slice(0, max))
    if (!pairs.has(pair(id, o))) pairs.set(pair(id, o), { type, mentions: [], pin: null, evidence, from });
// Opposites cannot share a close synonym. If a thesaurus link causes that, drop the thesaurus link.
let dropped = 0;
const typeOf = (a, b) => pairs.get(pair(a, b))?.type;
for (const [k, p] of [...pairs]) if (p.type === 'opposing') {
  const [a, b] = k.split('|');
  for (const m of ids) if (typeOf(a, m) === 'similar' && typeOf(b, m) === 'similar') {
    const weak = [pair(a, m), pair(b, m)].filter(x => !pairs.get(x).mentions.length).sort((x, y) => pairs.get(x).evidence - pairs.get(y).evidence)[0];
    if (weak) { pairs.delete(weak); dropped++; } else errors.push(`${a} opposes ${b}, but both are similar to ${m}`);
  }
}
const edges = [];
for (const [k, p] of pairs) if (p.type !== 'none') {
  const [source, target] = k.split('|');
  edges.push({ source, target, type: p.type, from: p.from, mentions: p.mentions, pin: p.pin, evidence: p.evidence ?? 0 });
  traits[source][p.type].push(target); traits[target][p.type].push(source);
}
for (const t of Object.values(traits)) for (const r of KINDS) if (!t[r].length) errors.push(`${t.label} has no ${r} links`);

// --- archetypes.txt ---
const archetypes = {}, archName = new Map(), CORE = 8, SHADOW = 5;
let arch = null;
readFileSync(at('archetypes.txt'), 'utf8').split('\n').forEach((raw, i) => {
  const line = raw.trim(), bad = m => errors.push(`archetypes.txt line ${i + 1}: ${m}`);
  if (line.startsWith('## ')) {
    const m = line.slice(3).match(/^(.*?)(?:\s*\((.*)\))?$/), id = slug(m[1]);
    archName.set(norm(m[1]), id);
    arch = archetypes[id] = { label: m[1], aliases: m[2] ? m[2].split(';').map(s => s.trim()) : [], about: '', promises: '', threatens: '', core: [], shadow: [], allies: [], opposite: null };
  } else if (line && !line.startsWith('#')) {
    const [, key, value] = line.match(/^(\w+):\s*(.*)$/) || [];
    if (key === 'core' || key === 'shadow') arch[key] = list(value).map(n => { const id = lookup.get(norm(n)); if (!traits[id]) bad(`unknown trait "${n}"`); return id; });
    else if (key === 'ally') arch.allies = list(value);
    else if (['about', 'promises', 'threatens', 'opposite'].includes(key)) arch[key] = value;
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
// Similar links are ranked by how strongly the thesauruses agree. Opposing links use that plus the order written.
// Complementary links have no thesaurus evidence, so they use the order written and whether both traits chose each other.
function percentiles(items, value) {
  const sorted = items.map(value).sort((x, y) => x - y);
  return new Map(items.map(i => { const v = value(i), lo = sorted.findIndex(x => x >= v), hi = sorted.findLastIndex(x => x <= v); return [i, (lo + hi) / 2 / Math.max(1, sorted.length - 1)]; }));
}
for (const kind of KINDS) {
  const group = edges.filter(e => e.type === kind);
  const rank = percentiles(group, e => {
    const a = traits[e.source], b = traits[e.target], close = 1 - Math.abs(a.intensity - b.intensity) / 2;
    const listed = e.mentions.length ? 1 - Math.min(...e.mentions) * 0.25 : 0, mutual = e.mentions.length > 1 ? 1 : 0;
    return kind === 'similar' ? 0.8 * e.evidence + 0.3 * listed + 0.1 * close + 0.1 * (a.tone === b.tone)
      : kind === 'opposing' ? 0.45 * e.evidence + 0.5 * listed + 0.2 * mutual + 0.15 * facing(e.source, e.target) + 0.1 * close
      : 0.5 * listed + 0.4 * mutual + 0.2 * close;
  });
  for (const e of group) {
    const p = rank.get(e);
    e.score = Math.round(p * 100); e.strength = p >= 0.9 ? 5 : p >= 0.7 ? 4 : p >= 0.3 ? 3 : p >= 0.1 ? 2 : 1;
    if (e.pin) { e.strength = e.pin; e.score = [5, 20, 50, 80, 95][e.pin - 1]; e.pinned = true; }
  }
}
for (const t of Object.values(traits)) { t.strength = {}; t.score = {}; }
for (const e of edges) {
  for (const [a, b] of [[e.source, e.target], [e.target, e.source]]) { traits[a].strength[b] = e.strength; traits[a].score[b] = e.score; }
  delete e.mentions; delete e.pin; delete e.evidence;
}
for (const t of Object.values(traits)) { for (const r of KINDS) t[r].sort((a, b) => t.score[b] - t.score[a] || a.localeCompare(b)); delete t.score; }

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
const association = associate(traits, { cache: at('embeddings.json').pathname, template: 'a {} place' });
if (association) for (const e of edges) e.association = traits[e.source].association[e.target];

const count = t => edges.filter(e => e.type === t).length, hand = edges.filter(e => e.from[0] === 'written by hand').length;
const data = {
  meta: {
    traits: ids.length, archetypes: Object.keys(archetypes).length, clusters: Object.keys(clusters).length, edges: edges.length,
    similar: count('similar'), complementary: count('complementary'), opposing: count('opposing'), association, fromThesaurus: edges.length - hand, writtenByHand: hand,
    credits: 'Similar and opposing links derived from Open English WordNet 2026 (CC BY 4.0, https://en-word.net), itself derived from Princeton WordNet, and the Moby Thesaurus by Grady Ward (public domain).',
  },
  clusters, archetypes, traits, tags: {}, edges,
};
writeFileSync(at('setting-map.json'), JSON.stringify(data, null, 2));

// --- The page ---
// Uses the personality map's viewer with the wording changed, so improvements there carry over on the next build.
let page = readFileSync(at('../personality-map/viewer.template.html'), 'utf8');
const swap = (from, to) => { if (!page.includes(from)) throw new Error(`The viewer no longer contains: ${from}`); page = page.replaceAll(from, to); };
swap('<title>Personality map', '<title>Setting map');
swap('</a> Personality map</h1>', '</a> Setting map</h1>');
swap('3D map of personality traits', '3D map of setting traits');
swap('<option value="tone">Tone and intensity</option>', '<option value="tone">Feel and intensity</option>');
swap('<option value="tone">Tone</option>', '<option value="tone">Feel</option>');
swap("const TONES=['virtue','neutral','flaw']", "const TONES=['inviting','neutral','harsh']");
swap("const TONE={virtue:'#ecd9a0',neutral:'#9fb0c4',flaw:'#c07fb5'}", "const TONE={inviting:'#ecd9a0',neutral:'#9fb0c4',harsh:'#c07fb5'}");
swap("['flaw','neutral','virtue']", "['harsh','neutral','inviting']");
swap("${t}s`.replace('neutrals','neutral')", '${t}`');
swap('Flaws on the left, virtues on the right', 'Harsh on the left, inviting on the right');
swap('`Wants: ${t.wants}. Fears: ${t.fears}. Driven by ${t.drive.toLowerCase()}.`', '`Promises: ${t.promises}. Threatens: ${t.threatens}. Stories about ${t.about.toLowerCase()}.`');
swap('Core is the archetype at its best. Shadow is how it goes wrong.', 'Core is what makes the place what it is. Shadow is what goes wrong there, or what it hides.');
swap("let cur='haunted'", "let cur='mysterious'");
writeFileSync(at('setting-map.html'), page.replace('__DATA__', () => JSON.stringify(data).replace(/</g, '\\u003c')));
console.log({ ...data.meta, credits: undefined }, { thesaurus: stats, droppedAsContradictory: dropped, inNeitherThesaurus: ids.filter(i => !names(i).some(n => isAdjective(n) || moby.has(norm(n)))).map(i => traits[i].label).join(', ') });
