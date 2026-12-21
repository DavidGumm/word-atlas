// Reads the personality map and the four trait lists, checks them, writes data.json and character-maker.html.
import { readFileSync, writeFileSync } from 'node:fs';
import { STANCES, tidy } from './core.mjs';
const at = f => new URL(f, import.meta.url), text = f => readFileSync(at(f), 'utf8');
const norm = s => s.normalize('NFC').trim().toLowerCase(), slug = s => s.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const map = JSON.parse(text('../personality-map/personality-map.json')), errors = [], names = new Map();
for (const [id, t] of Object.entries(map.traits)) for (const n of [t.label, ...t.aliases]) names.set(norm(n), id);

function readList(file, needs, jobs) {
  const items = {}, groups = [];
  text(file).split('\n').forEach((raw, i) => {
    const line = raw.trim(), bad = m => errors.push(`${file} line ${i + 1}: ${m}`);
    if (line.startsWith('## ')) return void groups.push(line.slice(3));
    if (!line || line.startsWith('#')) return;
    const [label, about, ...rest] = line.split('|').map(s => s.trim()), id = slug(label);
    if (items[id]) bad(`${label} is defined twice`);
    const w = items[id] = { label, about, group: groups.at(-1), suits: [], grates: [], leaves: [], not: [], ...(jobs && { work: [] }) };
    for (const r of rest) {
      if (r[0] === '~') { w.not = r.slice(1).split(',').map(slug); continue; }
      if (jobs && r[0] === '@') { w.work = r.slice(1).split(',').map(n => (jobs[slug(n)] ? slug(n) : (bad(`unknown work trait "${n.trim()}"`), null))); continue; }
      const key = { '+': 'suits', '!': 'grates', '>': 'leaves' }[r[0]];
      if (!key) { bad(`cannot read "${r}"`); continue; }
      w[key] = r.slice(1).split(',').map(n => names.get(norm(n)) ?? (bad(`unknown personality trait "${n.trim()}"`), null));
    }
    if (!about || needs.some(k => !w[k].length)) bad(`${label} is missing a part; see the notes at the top of the file`);
    const both = w.suits.filter(x => w.grates.includes(x));
    if (both.length) bad(`${label} lists ${both} on both sides`);
    w.suits.forEach((a, x) => w.suits.slice(x + 1).forEach(b => { if (a && map.traits[a].opposing.includes(b)) bad(`${label} expects opposites: ${a} and ${b}`); }));
  });
  for (const [id, w] of Object.entries(items)) for (const o of w.not) {
    if (!items[o]) errors.push(`${file}: ${w.label} avoids unknown entry "${o}"`);
    else if (!items[o].not.includes(id)) items[o].not.push(id);
  }
  return { items, groups };
}
const work = readList('work-traits.txt', ['suits', 'grates', 'leaves']);
const clothing = readList('clothing-traits.txt', ['suits', 'grates']);
const resources = readList('resource-traits.txt', ['suits', 'grates']);
const taboos = readList('taboo-traits.txt', ['suits', 'grates'], work.items);
const tables = {};
let table = null;
for (const raw of text('story-tables.txt').split('\n')) {
  const line = raw.trim();
  if (line.startsWith('## ')) tables[table = line.slice(3)] = []; else if (line && !line.startsWith('#')) tables[table].push(line);
}
const needed = ['names: woman', 'names: man', 'names: either', 'names: last', 'eyes', 'skin', 'hair', 'height', 'build', 'marks', 'secret', 'lie', 'contradiction', 'breaking', 'habits', 'voice', 'upbringing', 'turning', 'status', 'love: single', 'love: together', 'love: over', 'joys', 'taboo who', 'taboo not for',
  ...Object.keys(STANCES).map(s => `taboo why: ${s}`), ...Object.values(map.archetypes).flatMap(a => [`wants: ${a.label}`, `fears: ${a.label}`])];
for (const k of needed) if (!tables[k]?.length) errors.push(`story-tables.txt: "${k}" is missing or empty`);
if (errors.length) { console.error(errors.join('\n') + `\n${errors.length} problem(s); nothing written.`); process.exit(1); }

const traits = Object.fromEntries(Object.entries(map.traits).map(([id, t]) => [id, {
  label: t.label, aliases: t.aliases, tone: t.tone, intensity: t.intensity, similar: t.similar, complementary: t.complementary, opposing: t.opposing, strength: t.strength, archetypes: t.archetypes,
  pulls: t.pulls, association: t.association, contrast: t.contrast, // from the embedding model; see personality-map/associations.mjs
}]));
const archetypes = Object.fromEntries(Object.entries(map.archetypes).map(([id, a]) => [id, { label: a.label, wants: a.wants, fears: a.fears, opposite: a.opposite, core: a.core, shadow: a.shadow }]));
const data = { tables, traits, archetypes, work: work.items, clothing: clothing.items, resources: resources.items, taboos: taboos.items, groups: { work: work.groups, clothing: clothing.groups, resources: resources.groups, taboos: taboos.groups } };
const sample = tidy(JSON.parse(text('example-character.json')), data);
if (sample.dropped.length) { console.error('example-character.json has unknown traits:', sample.dropped.join(', ')); process.exit(1); }

writeFileSync(at('data.json'), JSON.stringify(data));
const safe = x => JSON.stringify(x).replace(/</g, '\\u003c');
writeFileSync(at('character-maker.html'), text('page.template.html')
  .replace('/*CORE*/', () => ['core.mjs', 'generate.mjs'].map(text).join('\n').replace(/^import .*$/gm, '').replace(/^export /gm, ''))
  .replace('__MAP__', () => safe(text('../personality-map/personality-map.html').replace('<html lang="en">', '<html lang="en" data-embed>')))
  .replace('__DATA__', () => safe(data)).replace('__SAMPLE__', () => safe(sample.character)));
console.log({ personalityTraits: Object.keys(traits).length, work: Object.keys(work.items).length, clothing: Object.keys(clothing.items).length, resources: Object.keys(resources.items).length, taboos: Object.keys(taboos.items).length });
