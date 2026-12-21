// Loads the two downloaded thesauruses and answers one question: how are two words related?
import { readFileSync } from 'node:fs';
const at = f => new URL(f, import.meta.url);
const key = s => s.toLowerCase().replace(/[-\s]+/g, ' ').trim();

// Moby: each line is a headword followed by everything related to it. Big and loose, with no opposites.
export const moby = new Map();
for (const line of readFileSync(at('sources/moby/mthesaur.txt'), 'latin1').split(/\r?\n/)) {
  const [head, ...rest] = line.split(',').map(key);
  if (head) moby.set(head, new Set(rest));
}

// WordNet: small and precise, split by meaning. "similar" ties near-synonyms together, "antonym" records opposites.
const synsets = {};
for (const f of ['adj.all', 'adj.pert', 'adj.ppl']) Object.assign(synsets, JSON.parse(readFileSync(at(`sources/wordnet/src/yaml/${f}.json`), 'utf8')));
export const meanings = new Map(); // word -> synset ids
for (const [id, s] of Object.entries(synsets)) for (const m of s.members) (meanings.get(key(m)) ?? meanings.set(key(m), []).get(key(m))).push(id);
const near = new Map(Object.entries(synsets).map(([id, s]) => [id, new Set(s.similar ?? [])]));
for (const [id, set] of near) for (const o of set) near.get(o)?.add(id);

const antonyms = new Map(); // "synset" -> opposing synsets
const bySense = new Map(), senses = [];
for (const c of ['0', ...'abcdefghijklmnopqrstuvwxyz'])
  for (const [word, kinds] of Object.entries(JSON.parse(readFileSync(at(`sources/wordnet/src/yaml/entries-${c}.json`), 'utf8'))))
    for (const pos of ['a', 's']) for (const s of kinds[pos]?.sense ?? []) { bySense.set(s.id, s.synset); senses.push([word, s]); }
for (const [, s] of senses) for (const a of s.antonym ?? []) if (bySense.has(a)) {
  const b = bySense.get(a);
  (antonyms.get(s.synset) ?? antonyms.set(s.synset, new Set()).get(s.synset)).add(b);
  (antonyms.get(b) ?? antonyms.set(b, new Set()).get(b)).add(s.synset);
}
export const isAdjective = w => meanings.has(key(w));
export const stats = { mobyHeadwords: moby.size, adjectives: meanings.size, antonymMeanings: antonyms.size };

// Overlap of two Moby entries, 0 to 1: do they keep the same company?
function overlap(a, b) {
  const x = moby.get(a), y = moby.get(b);
  if (!x || !y) return 0;
  let n = 0; for (const w of x) if (y.has(w)) n++;
  return n / Math.sqrt(x.size * y.size);
}
// Every way two words are related, with a 0-1 closeness for similarity and 0-1 for opposition.
export function relate(p, q) {
  const a = key(p), b = key(q), A = meanings.get(a) ?? [], B = new Set(meanings.get(b) ?? []);
  const why = []; let similar = 0, opposing = 0;
  if (A.some(s => B.has(s))) { similar = 1; why.push('WordNet synonym'); }
  else if (A.some(s => [...near.get(s)].some(o => B.has(o)))) { similar = 0.8; why.push('WordNet similar'); }
  const ways = (moby.get(a)?.has(b) ? 1 : 0) + (moby.get(b)?.has(a) ? 1 : 0), o = overlap(a, b);
  if (ways) { similar = Math.max(similar, (ways === 2 ? 0.25 : 0.12) + Math.min(0.7, o * 1.3)) + (similar ? 0.1 : 0); why.push(ways === 2 ? 'Moby, both ways' : 'Moby, one way'); }
  for (const s of A) {
    const direct = antonyms.get(s) ?? new Set();
    if ([...direct].some(x => B.has(x))) { opposing = Math.max(opposing, 1); continue; }
    if ([...direct].some(x => [...near.get(x)].some(y => B.has(y)))) opposing = Math.max(opposing, 0.6);
    for (const n of near.get(s)) { const d = antonyms.get(n) ?? new Set();
      if ([...d].some(x => B.has(x))) opposing = Math.max(opposing, 0.6);
      else if ([...d].some(x => [...near.get(x)].some(y => B.has(y)))) opposing = Math.max(opposing, 0.35); }
  }
  if (opposing) why.push(opposing === 1 ? 'WordNet antonym' : 'WordNet indirect antonym');
  return { similar: Math.min(1, similar), opposing, why, overlap: o };
}
