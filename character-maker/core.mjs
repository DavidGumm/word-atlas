// Character logic with no page code, so a game can import it too. Nothing here is random:
// the same character always gives the same reading.

// ---------- Shape of a character ----------
// type: text, long (paragraph), list (several short entries), group (repeating set of fields)
// key is the name used in the RPG export.
export const PERSON = [
  { title: 'Who they are', fields: [
    { path: 'name', label: 'Full name', type: 'text' },
    { path: 'nick', label: 'Short name', type: 'text', hint: 'What people call them' },
    { path: 'age', label: 'Age', type: 'text' },
    { path: 'gender', label: 'Gender', type: 'text' },
  ] },
  { title: 'Personality', custom: 'traits' },
  { title: 'Work', custom: 'work', fields: [
    { path: 'work.notes', label: 'How they feel about it', type: 'long' },
  ] },
  { title: 'Clothing', custom: 'clothing', fields: [
    { path: 'clothing.notes', label: 'Anything specific', type: 'long' },
  ] },
  { title: 'Resources', custom: 'resources', fields: [
    { path: 'resources.notes', label: 'Anything specific', type: 'long' },
  ] },
  { title: 'Inner life', custom: 'archetype', key: 'inner_life', fields: [
    { path: 'inner.wants', label: 'What they want', type: 'long', key: 'wants' },
    { path: 'inner.fears', label: 'What they fear', type: 'long', key: 'fears' },
    { path: 'inner.secret', label: 'A secret', type: 'long', key: 'secret' },
    { path: 'inner.lie', label: 'A lie they believe', type: 'long', key: 'lie_they_believe' },
    { path: 'inner.contradiction', label: 'A contradiction', type: 'long', key: 'contradiction' },
    { path: 'inner.breaking', label: 'What would break them', type: 'long', key: 'breaking_point' },
    { path: 'inner.habits', label: 'Habits', type: 'list', key: 'habits' },
    { path: 'inner.voice', label: 'How they talk', type: 'long', key: 'voice' },
  ] },
  { title: 'Body', key: 'appearance', fields: [
    { path: 'body.eyes', label: 'Eyes', type: 'list', key: 'eyes' },
    { path: 'body.skin', label: 'Skin', type: 'list', key: 'skin' },
    { path: 'body.hair', label: 'Hair', type: 'list', key: 'hair' },
    { path: 'body.height', label: 'Height', type: 'text', key: 'height' },
    { path: 'body.build', label: 'Build', type: 'list', key: 'build' },
    { path: 'body.marks', label: 'Distinguishing marks', type: 'list', key: 'marks' },
    { path: 'body.notes', label: 'Notes', type: 'long', key: 'notes' },
  ] },
  { title: 'History', key: 'history', fields: [
    { path: 'history.upbringing', label: 'Upbringing', type: 'long', key: 'upbringing' },
    { path: 'history.turning', label: 'What changed them', type: 'long', key: 'turning_point' },
    { path: 'history.status', label: 'Relationship status', type: 'text', key: 'marital_status' },
    { path: 'history.love', label: 'Love life', type: 'long', key: 'love_life' },
  ] },
  { title: 'What brings them joy', key: 'gratification', fields: [
    { path: 'joys.items', label: 'Joys and comforts', type: 'list', key: 'type' },
    { path: 'joys.notes', label: 'Notes', type: 'long', key: 'notes' },
  ] },
  { title: 'Lines and taboos', custom: 'taboos' },
  { title: 'People in their life', key: 'relationships', fields: [
    { path: 'people', label: 'Person', type: 'group', heading: 'dynamic', fields: [
      { path: 'name', label: 'Name', type: 'text' },
      { path: 'kind', label: 'Who they are to each other', type: 'text', key: 'bond' },
      { path: 'notes', label: 'Notes', type: 'long', key: 'notes' },
    ] },
  ] },
];
export const SETTING = [
  { title: 'The setting', key: 'setting', fields: [
    { path: 'name', label: 'Setting name', type: 'text', key: 'name', hint: 'Such as noir, high fantasy or deep space' },
    { path: 'being', label: 'Race or species', type: 'text', key: 'race' },
    { path: 'home', label: 'Where they come from', type: 'text', key: 'hometown' },
    { path: 'notes', label: 'Their place in this world', type: 'long', key: 'notes' },
  ] },
  { title: 'Occupation', key: 'occupation', fields: [
    { path: 'role', label: 'Job title here', type: 'text', key: 'title' },
    { path: 'roleNotes', label: 'Notes', type: 'long', key: 'notes' },
    { path: 'past', label: 'Previous jobs', type: 'list', key: 'previous_job' },
    { path: 'pastNotes', label: 'Career notes', type: 'long', key: 'career_notes' },
  ] },
];

// Trait lists that get compared with personality. Each has its own .txt file.
export const KINDS = ['work', 'clothing', 'resources'];

// How firm a line is, firmest first.
export const STANCES = {
  never: { label: 'Never', who: 'Not even for', why: 'Why not' },
  exception: { label: 'Only for the right reason', who: 'Who or what they would do it for', why: 'Why that is enough' },
  reluctant: { label: 'If there is no other way', who: 'Who or what they would do it for', why: 'What it would cost them' },
  freely: { label: 'Without a second thought', who: 'Who or what they would do it for', why: 'Why it does not trouble them' },
};

export const getPath = (o, p) => p.split('.').reduce((x, k) => x?.[k], o);
export function setPath(o, p, v) {
  const ks = p.split('.'), last = ks.pop();
  let x = o;
  for (const k of ks) x = x[k] ??= {};
  x[last] = v;
}
const asText = v => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const asList = v => (Array.isArray(v) ? v : v ? [v] : []).map(asText).filter(s => s.trim());
function shape(fields, from = {}) {
  const out = {};
  for (const f of fields) {
    const v = getPath(from, f.path);
    setPath(out, f.path, f.type === 'list' ? asList(v)
      : f.type === 'group' ? (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object').map(x => shape(f.fields, x))
      : asText(v));
  }
  return out;
}
const fieldsOf = sections => sections.flatMap(s => s.fields || []);
export const newSetting = (from = {}) => shape(fieldsOf(SETTING), from || {});

// Turns anything loosely character-shaped into a complete, safe character. Blanks stay blank.
export function tidy(raw, data) {
  const from = raw && typeof raw === 'object' ? raw : {}, c = shape(fieldsOf(PERSON), from), dropped = [], seen = new Set();
  c.version = 1;
  c.cast = asText(from.cast);
  c.id = /^[\w-]{1,64}$/.test(from.id) ? from.id : null;
  c.traits = [];
  for (const t of Array.isArray(from.traits) ? from.traits : []) {
    const name = asText(typeof t === 'string' ? t : t?.id), id = findTrait(name, data);
    if (!id) { if (name) dropped.push(name); continue; }
    if (!seen.has(id)) { seen.add(id); c.traits.push({ id, defining: !!t?.defining }); }
  }
  for (const kind of KINDS) {
    const list = c[kind].traits = [];
    for (const w of Array.isArray(from[kind]?.traits) ? from[kind].traits : []) {
      if (typeof w === 'string' && Object.hasOwn(data[kind], w)) { if (!list.includes(w)) list.push(w); } else dropped.push(asText(w));
    }
  }
  c.taboos = [];
  for (const t of Array.isArray(from.taboos) ? from.taboos : []) {
    if (!t || typeof t !== 'object') continue;
    const id = typeof t.id === 'string' && Object.hasOwn(data.taboos, t.id) ? t.id : '', name = id ? '' : asText(t.name);
    if (t.id && !id) { dropped.push(asText(t.id)); continue; }
    if (id && c.taboos.some(x => x.id === id)) continue;
    c.taboos.push({ id, name, stance: Object.hasOwn(STANCES, t.stance ?? '') ? t.stance : 'exception', who: asText(t.who), why: asText(t.why), done: t.done === true });
  }
  c.inner.archetype = Object.hasOwn(data.archetypes, from.inner?.archetype ?? '') ? from.inner.archetype : '';
  c.settings = (Array.isArray(from.settings) && from.settings.length ? from.settings : [{}]).map(newSetting);
  c.setting = Number.isInteger(from.setting) && c.settings[from.setting] ? from.setting : 0;
  return { character: c, dropped };
}

const norm = s => s.normalize('NFC').trim().toLowerCase();
export function findTrait(name, data) {
  if (!data.names) {
    Object.defineProperty(data, 'names', { enumerable: false, value: new Map() });
    for (const [id, t] of Object.entries(data.traits)) for (const n of [id, t.label, ...t.aliases]) if (!data.names.has(norm(n))) data.names.set(norm(n), id);
  }
  return data.names.get(norm(String(name))) ?? null;
}

// ---------- Person against work, clothing and resources ----------
// Finds the strongest single reason a personality trait fits or clashes with one of those traits.
// Direct matches count 5. Reasons found through the map count less, scaled by link strength.
export function compare(traitId, kind, itemId, data) {
  const t = data.traits[traitId], w = data[kind][itemId], best = { 1: null, '-1': null };
  const offer = (side, power, how, via) => { if (!best[side] || power > best[side].power) best[side] = { side, power, how, via, kind, trait: traitId, item: itemId }; };
  if (w.suits.includes(traitId)) offer(1, 5, 'direct');
  if (w.grates.includes(traitId)) offer(-1, 5, 'direct');
  for (const [list, sign] of [[w.suits, 1], [w.grates, -1]]) for (const o of list) {
    const strength = t.strength[o];
    if (!(strength >= 3)) continue;
    if (t.similar.includes(o)) offer(sign, strength * 0.6, sign > 0 ? 'like-suited' : 'like-grated', o);
    if (t.opposing.includes(o)) offer(-sign, strength * 0.5, sign > 0 ? 'against-suited' : 'against-grated', o);
  }
  const a = best[1], b = best[-1];
  if (a && b) return a.power === b.power ? null : a.power > b.power ? a : b;
  return a || b;
}
export function explain(r, data) {
  const T = id => data.traits[id].label.toLowerCase(), t = T(r.trait), v = r.via && T(r.via);
  const [good, bad] = {
    work: ['This work rewards people who are', 'This work is hard on people who are'],
    clothing: ["You'd expect this from someone", "You wouldn't expect this from someone"],
    taboos: ['This comes easily to someone', 'This goes against the grain for someone'],
    resources: ['This is in good hands with someone', 'This is hard to handle for someone'],
  }[r.kind];
  return {
    'direct': `${r.side > 0 ? good : bad} ${t}.`,
    'like-suited': `${good} ${v}, which is close to ${t}.`,
    'like-grated': `${bad} ${v}, which is close to ${t}.`,
    'against-suited': `${good} ${v}, the opposite of ${t}.`,
    'against-grated': `${bad} ${v}, the opposite of ${t}.`,
  }[r.how];
}

// Two traits can pull apart without being listed as opposites: cynical people are rarely idealistic,
// and idealism often goes with altruism. This finds the strongest bridge like that, if there is one.
export function undertow(a, b, data) {
  const A = data.traits[a], B = data.traits[b];
  let best = null;
  if (A.strength[b]) return null; // already linked directly
  for (const [x, X, y, Y] of [[a, A, b, B], [b, B, a, A]]) for (const via of X.opposing) {
    const s = Math.min(X.strength[via], Y.strength[via] || 0), kind = Y.similar.includes(via) ? 'similar' : Y.complementary.includes(via) ? 'complementary' : null;
    if (!kind || s < 3) continue;
    const power = s * (kind === 'similar' ? 0.6 : 0.4);
    if (!best || power > best.strength) best = { a: x, b: y, via, kind, strength: power };
  }
  return best;
}
export function explainTension(t, data) {
  const T = id => data.traits[id].label.toLowerCase();
  if (!t.via) return 'These are direct opposites.';
  return t.kind === 'similar' ? `Being ${T(t.b)} is close to being ${T(t.via)}, the opposite of ${T(t.a)}.` : `Being ${T(t.b)} often goes with being ${T(t.via)}, the opposite of ${T(t.a)}.`;
}

// ---------- The whole reading ----------
export function read(c, data) {
  const ids = c.traits.map(t => t.id), weight = Object.fromEntries(c.traits.map(t => [t.id, t.defining ? 2 : 1]));
  const tensions = [], bonds = [];
  ids.forEach((a, i) => ids.slice(i + 1).forEach(b => {
    const t = data.traits[a], s = t.strength[b];
    if (!s) { const u = undertow(a, b, data); if (u) tensions.push({ ...u, sort: u.strength * weight[a] * weight[b] }); return; }
    const pair = { a, b, strength: s, sort: s * weight[a] * weight[b] };
    if (t.opposing.includes(b)) tensions.push(pair); else if (t.complementary.includes(b)) bonds.push(pair);
  }));
  const bySort = (x, y) => y.sort - x.sort;
  tensions.sort(bySort); bonds.sort(bySort);

  const total = Object.fromEntries(Object.keys(data.archetypes).map(a => [a, 0]));
  for (const id of ids) for (const a of data.traits[id].archetypes) total[a.id] += a.fit * weight[id];
  const top = Math.max(...Object.values(total)), archetypes = Object.entries(total).map(([id, x]) => ({ id, share: top ? x / top : 0 })).sort((x, y) => y.share - x.share);
  const archetype = c.inner.archetype || (top ? archetypes[0].id : null);

  const against = {};
  for (const kind of KINDS) {
    const fits = [], frictions = [];
    for (const item of c[kind].traits) for (const id of ids) {
      const r = compare(id, kind, item, data);
      if (r) (r.side > 0 ? fits : frictions).push({ ...r, sort: r.power * weight[id] });
    }
    fits.sort(bySort); frictions.sort(bySort);
    const sum = l => l.reduce((s, r) => s + r.sort, 0), f = sum(fits), g = sum(frictions);
    against[kind] = { fits, frictions, friction: f + g ? Math.round(100 * g / (f + g)) : null };
  }
  // A line is under pressure when work asks for it, when they've already crossed it, or when
  // their stance and their personality disagree.
  const lines = [];
  for (const t of c.taboos) {
    if (!t.id) { if (t.done && t.stance === 'never') lines.push({ taboo: t, done: true, work: [], pull: null, sort: 10 }); continue; }
    const firm = t.stance === 'never' || t.stance === 'exception';
    const done = t.done && t.stance === 'never', asked = firm ? c.work.traits.filter(w => data.taboos[t.id].work.includes(w)) : [];
    let pull = null;
    for (const id of ids) { const r = compare(id, 'taboos', t.id, data); if (r && (r.side > 0) === firm && (!pull || r.power * weight[id] > pull.sort)) pull = { ...r, sort: r.power * weight[id] }; }
    if (done || asked.length || pull) lines.push({ taboo: t, done, work: asked, pull, sort: (done ? 10 : 0) + asked.length * 4 + (pull?.sort || 0) });
  }
  lines.sort(bySort);
  const marks = {};
  for (const w of c.work.traits) for (const m of data.work[w].leaves) (marks[m] ??= []).push(w);
  return {
    tensions, bonds, archetypes, archetype, ...against, lines,
    marks: Object.entries(marks).map(([trait, from]) => ({ trait, from, already: ids.includes(trait) })).sort((x, y) => y.already - x.already || y.from.length - x.from.length),
  };
}
// How one choice sits with the whole personality: used to label every choice before it is picked.
export function preview(c, kind, itemId, data) {
  let fit = 0, friction = 0;
  for (const t of c.traits) { const r = compare(t.id, kind, itemId, data); if (r) r.side > 0 ? fit++ : friction++; }
  return { fit, friction };
}
export const tabooName = (t, data) => (t.id ? data.taboos[t.id].label : t.name.trim() || 'Their own rule');
// Traits the map links to the ones already chosen, most strongly linked first.
export function suggest(c, kind, data, count = 8) {
  const have = new Set(c.traits.map(t => t.id)), score = {};
  for (const t of c.traits) for (const o of data.traits[t.id][kind]) if (!have.has(o)) score[o] = (score[o] || 0) + data.traits[t.id].strength[o] * (t.defining ? 2 : 1);
  return Object.entries(score).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, count).map(([id]) => id);
}

// ---------- Export in the bracket format used by AI RPG tools ----------
export function toRpg(c, data) {
  const out = [], q = s => JSON.stringify(s), filled = v => (Array.isArray(v) ? v.length : v?.trim?.()), s = c.settings[c.setting];
  const short = c.nick.trim() || c.name.trim().split(/\s+/)[0] || 'Unnamed', L = id => data.traits[id].label;
  function lines(fields, from, pad) {
    const r = [];
    for (const f of fields) {
      const v = getPath(from, f.path);
      if (f.type === 'group') for (const item of v) {
        const inner = lines(f.fields.filter(x => x.key), item, pad + '  ');
        if (!item.name.trim() && !inner.length) continue;
        r.push(`${pad}- ${f.heading}: ${f.heading === 'dynamic' ? `{{${item.name.trim() || 'Unnamed'}}}` : q(item.name.trim() || 'Unnamed')}`, ...inner);
      } else if (filled(v)) r.push(`${pad}- ${f.key}: ${f.type === 'list' ? `[${v.map(q).join(', ')}]` : f.type === 'long' ? q(v.trim()) : v.trim()}`);
    }
    return r;
  }
  const block = (key, body) => { if (body.length) out.push(`- ${key}:`, ...body); };
  const part = (list, key, from) => lines(list.find(x => x.key === key).fields, from, '  ');
  const reading = read(c, data);
  out.push(`[{{${short}}}: ${c.name.trim() || short}`, '');
  block('appearance', [...(s.being.trim() ? [`  - race: ${s.being.trim()}`] : []), ...(c.age.trim() ? [`  - age: ${c.age.trim()}`] : []), ...(c.gender.trim() ? [`  - gender: ${c.gender.trim()}`] : []), ...part(PERSON, 'appearance', c)]);
  block('setting', part(SETTING, 'setting', { ...s, being: '' }));
  block('occupation', [...part(SETTING, 'occupation', s),
    ...(c.work.traits.length ? [`  - nature_of_work: [${c.work.traits.map(w => q(data.work[w].label)).join(', ')}]`] : []),
    ...(reading.work.frictions.length ? [`  - friction: [${reading.work.frictions.slice(0, 5).map(r => q(`${L(r.trait)} vs ${data.work[r.item].label}`)).join(', ')}]`] : []),
    ...(c.work.notes.trim() ? [`  - feelings_about_work: ${q(c.work.notes.trim())}`] : [])]);
  for (const k of ['clothing', 'resources']) block(k, [...(c[k].traits.length ? [`  - traits: [${c[k].traits.map(x => q(data[k][x].label)).join(', ')}]`] : []), ...(c[k].notes.trim() ? [`  - notes: ${q(c[k].notes.trim())}`] : [])]);
  block('inner_life', [...(reading.archetype ? [`  - archetype: ${data.archetypes[reading.archetype].label}`] : []), ...part(PERSON, 'inner_life', c)]);
  for (const k of ['history', 'gratification']) block(k, part(PERSON, k, c));
  block('taboos', c.taboos.flatMap(t => [`  - ${q(tabooName(t, data))}: ${STANCES[t.stance].label.toLowerCase()}`,
    ...(t.who.trim() ? [`    - ${t.stance === 'never' ? 'not_even_for' : 'would_do_it_for'}: ${q(t.who.trim())}`] : []),
    ...(t.why.trim() ? [`    - why: ${q(t.why.trim())}`] : []), ...(t.done ? ['    - has_done_it_before: yes'] : [])]));
  block('relationships', part(PERSON, 'relationships', c));
  out[out.length - 1] += ']';
  if (c.traits.length) { const all = [...c.traits].sort((a, b) => b.defining - a.defining); out.push('', '[{{char}}_personality:', ...all.map(t => L(t.id))); out[out.length - 1] += ']'; }
  return out.join('\n') + '\n';
}
