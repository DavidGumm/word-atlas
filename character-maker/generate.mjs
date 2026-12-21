// The random generator. No page code, so a game can import it too.
// The same seed and options always give the same people.
import { KINDS, STANCES, compare, read, undertow, tidy, getPath, setPath } from './core.mjs';

export const DEFAULTS = {
  count: 6, seed: '', cast: '', setting: '', archetype: 'any', traits: 12, conflict: 'some', friction: 'some', tone: 'mixed', names: 'everyday',
  parts: { work: true, clothing: true, resources: true, taboos: true, inner: true, body: true, history: true, joys: true, people: true },
};

// ---------- Seeded dice ----------
export function dice(seed) {
  let a = 2166136261;
  for (const ch of String(seed)) a = Math.imul(a ^ ch.codePointAt(0), 16777619);
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const D = {
    next, chance: p => next() < p, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: l => l[Math.floor(next() * l.length)],
    some(l, n) { const left = [...l], out = []; while (out.length < n && left.length) out.push(...left.splice(Math.floor(next() * left.length), 1)); return out; },
    weighted(l, weight) { const w = l.map(weight), total = w.reduce((s, x) => s + x, 0); if (!(total > 0)) return null; let r = next() * total; for (let i = 0; i < l.length; i++) if ((r -= w[i]) < 0) return l[i]; return l.findLast((_, i) => w[i] > 0); },
  };
  return D;
}

// ---------- Personality ----------
// Starts from the archetype, adds traits that go with what is already there, then plants some conflict.
function rollTraits(c, archetype, o, D, data) {
  const T = data.traits, a = data.archetypes[archetype], kept = c.traits.filter(t => t.defining), have = kept.map(t => t.id), stars = new Set(have);
  const tone = { virtuous: { virtue: 1.6, neutral: 1, flaw: 0.15 }, mixed: { virtue: 1, neutral: 1, flaw: 0.8 }, flawed: { virtue: 0.25, neutral: 1, flaw: 2 } }[o.tone];
  const opposes = id => have.some(h => T[h].opposing.includes(id));
  const add = id => { if (id && !have.includes(id) && have.length < o.traits) { have.push(id); return true; } return false; };
  const clean = l => l.filter(id => !have.includes(id) && !opposes(id));
  const ranked = l => D.weighted(clean(l), id => (l.length - l.indexOf(id)) * tone[T[id].tone]);
  for (let i = kept.length; i < 3; i++) { const id = ranked(a.core); if (add(id) && i < 2) stars.add(id); }
  for (let i = { virtuous: 0, mixed: 1, flawed: 3 }[o.tone]; i > 0; i--) add(ranked(a.shadow));
  let plant = Math.min({ low: 0, some: D.int(1, 2), high: D.int(3, 4) }[o.conflict], Math.max(0, o.traits - have.length - 1)), starred = false;
  const reserve = plant;
  while (have.length < o.traits - reserve) {
    const id = D.weighted(Object.keys(T), x => {
      if (have.includes(x) || opposes(x)) return 0;
      let w = 0.2;
      for (const h of have) { const s = T[h].strength[x]; if (!s) { if (o.conflict === 'low' && undertow(h, x, data)) w -= 1.5; } else if (T[h].complementary.includes(x)) w += s; else w -= s * 0.7; } // near-synonyms add little
      const f = T[x].archetypes.find(y => y.id === archetype)?.fit || 0, other = T[x].archetypes[0]?.id === archetype ? 0 : T[x].archetypes[0]?.fit || 0;
      return Math.max(0, w) * tone[T[x].tone] * (0.5 + f / 12) / (1 + other / 25);
    });
    if (!add(id)) break;
  }
  for (; plant > 0; plant--) { // strong enough to matter, not so strong the person makes no sense
    const id = D.weighted(Object.keys(T).filter(x => !have.includes(x)), x => {
      const hits = have.filter(h => T[h].opposing.includes(x));
      if (hits.length > 1) return 0;
      if (hits.length) return (o.conflict === 'high' ? [0, 2, 3, 4, 2, 0.5] : [0, 3, 3, 1, 0.3, 0])[T[hits[0]].strength[x]] * tone[T[x].tone];
      return have.some(h => undertow(h, x, data)) ? tone[T[x].tone] * 0.6 : 0;
    });
    if (add(id) && !starred) { stars.add(id); starred = true; }
  }
  c.traits = have.map(id => ({ id, defining: stars.has(id) }));
}

// ---------- Work, clothing, resources ----------
const PLANS = { work: [[1, 1], [1, 2], [1, 1], [1, 2], [0, 1]], clothing: [[1, 1], [1, 1], [1, 1], [0, 1]], resources: [[1, 2], [1, 1], [0, 1], [1, 1]] };
const lean = (c, kind, id, data) => c.traits.reduce((s, t) => { const r = compare(t.id, kind, id, data); return s + (r ? r.side * r.power * (t.defining ? 2 : 1) : 0); }, 0);
function rollSet(c, kind, o, D, data) {
  const items = data[kind], have = [];
  const level = kind === 'work' ? o.friction : 'low'; // people mostly dress and live like themselves
  data.groups[kind].forEach((g, i) => {
    for (let n = D.int(...PLANS[kind][i]); n > 0; n--) {
      const want = level === 'low' ? 1 : level === 'high' ? -1 : D.chance(0.5) ? 0.7 : -0.7, odd = kind !== 'work' && D.chance(0.15);
      const id = D.weighted(Object.keys(items).filter(x => items[x].group === g && !have.includes(x) && !items[x].not.some(y => have.includes(y))), x => Math.exp(Math.max(-9, Math.min(9, (odd ? -want : want) * lean(c, kind, x, data) / 3))));
      if (id) have.push(id);
    }
  });
  c[kind].traits = have;
}

// ---------- Lines and taboos ----------
function rollTaboos(c, D, data) {
  const Tb = data.tables, left = Object.keys(data.taboos), score = Object.fromEntries(left.map(id => [id, lean(c, 'taboos', id, data)]));
  const asked = id => data.taboos[id].work.some(w => c.work.traits.includes(w));
  c.taboos = [];
  for (let n = D.int(4, 6); n > 0; n--) {
    const id = D.weighted(left, x => 0.5 + Math.abs(score[x]) + (asked(x) ? 3 : 0));
    left.splice(left.indexOf(id), 1);
    const s = score[id], [never, exception, reluctant, freely] = s <= -6 ? [5, 5, 0, 0] : s < -1 ? [3, 5, 2, 0] : s <= 1 ? [1, 4, 4, 1] : s < 6 ? [0, 2, 5, 3] : [0, 1, 3, 6];
    const odds = { never, exception, reluctant, freely }, stance = D.weighted(Object.keys(STANCES), k => odds[k]);
    const names = c.people.map(p => p.name).filter(Boolean);
    c.taboos.push({ id, name: '', stance,
      who: stance === 'freely' ? '' : names.length && D.chance(0.5) ? D.pick(names) : D.pick(Tb[stance === 'never' ? 'taboo not for' : 'taboo who']),
      why: D.pick(Tb[`taboo why: ${stance}`]), done: D.chance({ never: 0.2, exception: 0.35, reluctant: 0.5, freely: 0.9 }[stance]) });
  }
}

// ---------- Everything written in words ----------
const pickName = (gender, style, D, data) => {
  const t = data.tables;
  if (style === 'none') return '';
  if (style === 'invented') {
    const a = ['b', 'br', 'c', 'd', 'dr', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'r', 's', 'sh', 't', 'th', 'v', 'z', ''], v = ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'ei'], z = ['n', 'r', 'l', 's', 'th', 'm', 'sk', 'nd', '', ''];
    const word = n => { let w = ''; for (let i = 0; i < n; i++) w += D.pick(a) + D.pick(v.slice(0, i ? 8 : 5)); w += D.pick(z); return w[0].toUpperCase() + w.slice(1); };
    return `${word(2)} ${word(D.int(1, 2) + 1)}`;
  }
  return `${D.pick([...(t[`names: ${gender}`] || []), ...t['names: either'].slice(0, gender === 'nonbinary' ? 99 : 5)])} ${D.pick(t['names: last'])}`;
};
function rollWords(c, part, o, D, data, blanks, used = new Set()) {
  const t = data.tables, put = (path, make) => { const now = getPath(c, path); if (blanks && now.length) return; setPath(c, path, make()); };
  const has = id => c.traits.some(x => x.id === id);
  if (part === 'who') {
    put('gender', () => D.weighted(['woman', 'man', 'nonbinary'], g => ({ woman: 9, man: 9, nonbinary: 2 })[g]));
    put('age', () => String(has('elderly') ? D.int(66, 88) : has('youthful') || has('inexperienced') ? D.int(18, 26) : has('experienced') || has('world-weary') ? D.int(38, 70) : Math.round((D.int(18, 70) + D.int(18, 55)) / 2)));
    const g = /^(woman|female|girl)$/i.test(c.gender.trim()) ? 'woman' : /^(man|male|boy)$/i.test(c.gender.trim()) ? 'man' : 'nonbinary';
    put('name', () => { let n = ''; for (let i = 0; i < 40; i++) { n = pickName(g, o.names, D, data); if (!n || ![...used].some(u => u.split(' ')[0] === n.split(' ')[0])) break; } return n; });
    put('nick', () => c.name.trim().split(/\s+/)[0]);
  }
  if (part === 'inner') {
    const r = read(c, data), a = r.archetype && data.archetypes[r.archetype].label, L = id => data.traits[id].label.toLowerCase();
    for (const k of ['wants', 'fears']) if (a) put(`inner.${k}`, () => D.pick(t[`${k}: ${a}`]));
    put('inner.secret', () => D.pick(t.secret));
    put('inner.lie', () => D.pick(t.lie));
    put('inner.contradiction', () => {
      const x = r.tensions[D.int(0, Math.min(2, r.tensions.length - 1))];
      if (!x || D.chance(0.25)) return D.pick(t.contradiction);
      return D.pick([`People call them ${L(x.a)}. The people close to them say ${L(x.b)}.`, `They think of themselves as ${L(x.a)}, and act ${L(x.b)} the moment it counts.`, `They are ${L(x.a)} and ${L(x.b)}, and have never seen the problem.`, `On a good day, ${L(x.a)}. On a bad day, ${L(x.b)}.`]);
    });
    put('inner.breaking', () => D.pick(t.breaking));
    put('inner.habits', () => D.some(t.habits, D.int(1, 3)));
    put('inner.voice', () => D.pick(t.voice));
  }
  if (part === 'body') {
    put('body.eyes', () => [D.pick(t.eyes)]); put('body.skin', () => [D.pick(t.skin)]);
    put('body.hair', () => { const grey = /gray|white|thinning/, young = +c.age < 35; return [D.pick(t.hair.filter(h => !(young && grey.test(h))))]; });
    put('body.height', () => D.pick(t.height)); put('body.build', () => [D.pick(t.build)]); put('body.marks', () => D.some(t.marks, D.int(0, 2)));
  }
  if (part === 'history') {
    put('history.upbringing', () => D.pick(t.upbringing)); put('history.turning', () => D.pick(t.turning));
    put('history.status', () => D.pick(t.status));
    const s = c.history.status.toLowerCase();
    put('history.love', () => D.pick(t[/widow|separat|divorc/.test(s) ? 'love: over' : /married|engaged|together|complicated/.test(s) ? 'love: together' : 'love: single']));
  }
  if (part === 'joys') put('joys.items', () => D.some(t.joys, D.int(2, 4)));
}

// ---------- People who know each other ----------
// How two people get on comes from the map: opposing traits make trouble, complementary ones make it work.
export function chemistry(a, b, data) {
  const clash = [], click = [];
  for (const x of a.traits) for (const y of b.traits) {
    const t = data.traits[x.id], s = (t.strength[y.id] || 0) * (x.defining ? 1.5 : 1) * (y.defining ? 1.5 : 1);
    if (x.id === y.id) click.push({ a: x.id, b: y.id, s: 2 });
    else if (t.opposing.includes(y.id)) clash.push({ a: x.id, b: y.id, s });
    else if (s) click.push({ a: x.id, b: y.id, s: s * 0.7 });
  }
  const by = (p, q) => q.s - p.s, sum = l => l.reduce((n, p) => n + p.s, 0);
  clash.sort(by); click.sort(by);
  const bad = sum(clash), good = sum(click);
  return { clash, click, trouble: bad + good ? bad / (bad + good) : 0.5 };
}
const BONDS = {
  warm: [['Closest friend', 'Closest friend'], ['Mentor', 'Student', 'older'], ['Sibling', 'Sibling', 'family'], ['Trusted partner', 'Trusted partner'], ['Love', 'Love', 'love'], ['Saved their life once', 'Owes them their life']],
  mixed: [['Friend they argue with', 'Friend they argue with'], ['Works beside them', 'Works beside them'], ['Former love', 'Former love', 'love'], ['Knows their secret', 'Told them too much'], ['Sibling', 'Sibling', 'family'], ['Old friend, less close now', 'Old friend, less close now']],
  cold: [['Rival', 'Rival'], ['Former friend', 'Former friend'], ['Owes them', 'Holds a debt over them'], ['Blames them', 'Is blamed by them'], ['Sworn enemy', 'Sworn enemy'], ['Has to work with them', 'Has to work with them']],
};
function connect(cast, D, data) {
  const n = cast.length, done = new Set();
  const link = (i, j) => {
    const key = [i, j].sort((x, y) => x - y).join('-');
    if (i === j || done.has(key)) return;
    done.add(key);
    const a = cast[i], b = cast[j], k = chemistry(a, b, data), mood = k.trouble > 0.62 ? 'cold' : k.trouble > 0.35 ? 'mixed' : 'warm', L = id => data.traits[id].label.toLowerCase();
    const family = a.name.split(' ').at(-1) === b.name.split(' ').at(-1) && a.name !== '';
    const free = p => !/married|engaged|together/.test(p.history.status);
    const fits = x => x[2] === 'older' ? Math.abs(a.age - b.age) >= 10 : x[2] === 'family' ? Math.abs(a.age - b.age) <= 18 : x[2] === 'love' ? !family && Math.abs(a.age - b.age) <= 15 && (mood !== 'warm' || (free(a) && free(b))) : true;
    let [x, y, rule] = D.pick(BONDS[mood].filter(fits));
    if (rule === 'older' ? +a.age < +b.age : x !== y && D.chance(0.5)) [x, y] = [y, x]; // x is what a is to b
    const note = (me, them, flip) => {
      const p = mood === 'cold' || (mood === 'mixed' && k.clash.length && D.chance(0.5)) ? k.clash[0] : k.click[0];
      if (!p) return '';
      const mine = L(flip ? p.b : p.a), theirs = L(flip ? p.a : p.b), name = them.nick || 'The other one', self = me.nick || 'They';
      if (p === k.clash[0]) return D.pick([`${self} is ${mine}. ${name} is ${theirs}. Neither will let it go.`, `${name} is ${theirs}, which is hard to take for someone ${mine}.`, `It always comes back to the same thing: ${self} is ${mine} and ${name} is ${theirs}.`]);
      if ([p.a, p.b].some(id => data.traits[id].tone === 'flaw')) return mine === theirs ? `They are both ${mine}, and they bring it out in each other.` : D.pick([`${self} is ${mine}, ${name} is ${theirs}, and each makes the other worse.`, `${name} is ${theirs}, and ${self} is ${mine} enough to go along with it.`]);
      return mine === theirs ? `They are both ${mine}, and it shows when they are together.` : D.pick([`${self} is ${mine}, ${name} is ${theirs}, and it works.`, `${name} is ${theirs}, and that is what someone ${mine} needs.`]);
    };
    a.people.push({ name: b.name, kind: y, notes: note(a, b, false) });
    b.people.push({ name: a.name, kind: x, notes: note(b, a, true) });
  };
  for (let i = 0; i < n && n > 1; i++) link(i, (i + 1) % n); // everyone is connected somehow
  for (let extra = Math.floor(n / 2); extra > 0 && n > 3; extra--) link(D.int(0, n - 1), D.int(0, n - 1));
}

// ---------- A whole cast ----------
export function generateCast(options, data) {
  const o = { ...DEFAULTS, ...options, parts: { ...DEFAULTS.parts, ...options?.parts } }, D = dice(JSON.stringify([o.seed])), all = Object.keys(data.archetypes), cast = [], used = new Set();
  o.count = Math.max(1, Math.min(24, Math.round(+o.count) || 1)); o.traits = Math.max(5, Math.min(25, Math.round(+o.traits) || 12));
  let pool = [];
  for (let i = 0; i < o.count; i++) {
    if (!pool.length) pool = D.some(all, all.length); // no repeats until every archetype has appeared
    const archetype = Object.hasOwn(data.archetypes, o.archetype) ? o.archetype : pool.pop(), c = tidy({}, data).character;
    for (let t = 0; t < 8; t++) { c.traits = []; rollTraits(c, archetype, o, D, data); if (read(c, data).archetype === archetype) break; }
    if (read(c, data).archetype !== archetype) c.inner.archetype = archetype;
    rollWords(c, 'who', o, D, data, false, used);
    if (c.name) used.add(c.name);
    for (const k of KINDS) if (o.parts[k]) rollSet(c, k, o, D, data);
    if (o.parts.history) rollWords(c, 'history', o, D, data);
    for (const p of ['inner', 'body', 'joys']) if (o.parts[p]) rollWords(c, p, o, D, data);
    c.cast = o.cast; c.settings[0].name = o.setting;
    cast.push(c);
  }
  if (o.parts.people && o.names !== 'none') connect(cast, D, data);
  if (o.parts.taboos) for (const c of cast) rollTaboos(c, D, data);
  return cast;
}

// Rolls one section of an existing character and leaves the rest alone. blanks = only fill what is empty.
export function rollPart(c, part, options, data, blanks = false) {
  const o = { ...DEFAULTS, ...options }, D = dice(JSON.stringify([o.seed]));
  if (part === 'traits') {
    const stars = { ...c, inner: { ...c.inner }, traits: c.traits.filter(t => t.defining) }, r = read(stars, data);
    const archetype = r.archetype || D.pick(Object.keys(data.archetypes));
    o.traits = Math.max(o.traits, stars.traits.length + 3);
    rollTraits(c, archetype, o, D, data);
  } else if (KINDS.includes(part)) rollSet(c, part, o, D, data);
  else if (part === 'taboos') rollTaboos(c, D, data);
  else rollWords(c, part, o, D, data, blanks);
  return c;
}
