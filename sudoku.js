// Pure Sudoku engine: seeded generation, uniqueness checks, human-technique grading and step hints.
// Boards are arrays of 81 numbers (row-major), 0 = empty. Candidate masks use bit (d - 1) for digit d.

export const LEVELS = [
  { id: 'baby', name: 'Baby Beaver', tier: 0, givens: [44, 48], blurb: 'Tiny paws, big smiles' },
  { id: 'easy', name: 'Easy Beaver', tier: 1, givens: [36, 40], blurb: 'A cozy little dam' },
  { id: 'busy', name: 'Busy Beaver', tier: 2, givens: [30, 34], blurb: 'Chomp chomp, think think' },
  { id: 'chonky', name: 'Chonky Beaver', tier: 3, givens: [26, 30], blurb: 'Big brain, bigger tail' },
  { id: 'hardcore', name: 'Hardcore Beaver', tier: 4, givens: [22, 27], blurb: 'Only legends dare' },
];

const ALL = 0x1ff;
export const ROW = [], COL = [], BOX = [];
for (let i = 0; i < 81; i++) { ROW[i] = (i / 9) | 0; COL[i] = i % 9; BOX[i] = 3 * ((ROW[i] / 3) | 0) + ((COL[i] / 3) | 0); }
// Units 0-8 rows, 9-17 columns, 18-26 boxes.
export const UNITS = Array.from({ length: 27 }, () => []);
for (let i = 0; i < 81; i++) { UNITS[ROW[i]].push(i); UNITS[9 + COL[i]].push(i); UNITS[18 + BOX[i]].push(i); }
export const PEERS = Array.from({ length: 81 }, (_, i) =>
  [...new Set([...UNITS[ROW[i]], ...UNITS[9 + COL[i]], ...UNITS[18 + BOX[i]]])].filter(p => p !== i));
const BITS = Array.from({ length: 512 }, (_, m) => { let n = 0; for (; m; m &= m - 1) n++; return n; });
const digitOf = bit => 32 - Math.clz32(bit);
export const unitKind = u => (u < 9 ? 'row' : u < 18 ? 'column' : 'box');

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

// Backtracking with most-constrained-cell ordering. Returns { count (capped at limit), solution }.
export function solve(grid, limit = 2, rng = null) {
  const g = grid.slice(), r = new Int32Array(9), c = new Int32Array(9), b = new Int32Array(9);
  for (let i = 0; i < 81; i++) {
    if (!g[i]) continue;
    const m = 1 << (g[i] - 1);
    if ((r[ROW[i]] | c[COL[i]] | b[BOX[i]]) & m) return { count: 0, solution: null };
    r[ROW[i]] |= m; c[COL[i]] |= m; b[BOX[i]] |= m;
  }
  let count = 0, solution = null;
  const search = () => {
    let best = -1, bestMask = 0, bestN = 10;
    for (let i = 0; i < 81 && bestN > 1; i++) {
      if (g[i]) continue;
      const m = ALL & ~(r[ROW[i]] | c[COL[i]] | b[BOX[i]]);
      if (BITS[m] < bestN) { best = i; bestMask = m; bestN = BITS[m]; }
    }
    if (best < 0) { if (!count++) solution = g.slice(); return; }
    const bits = [];
    for (let m = bestMask; m; m &= m - 1) bits.push(m & -m);
    if (rng) shuffle(bits, rng);
    for (const bit of bits) {
      if (count >= limit) return;
      g[best] = digitOf(bit); r[ROW[best]] |= bit; c[COL[best]] |= bit; b[BOX[best]] |= bit;
      search();
      g[best] = 0; r[ROW[best]] &= ~bit; c[COL[best]] &= ~bit; b[BOX[best]] &= ~bit;
    }
  };
  search();
  return { count, solution };
}

export function candidates(values) {
  const cand = new Array(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (values[i]) continue;
    let used = 0;
    for (const p of PEERS[i]) if (values[p]) used |= 1 << (values[p] - 1);
    cand[i] = ALL & ~used;
  }
  return cand;
}

function* combos(list, k, start = 0, picked = []) {
  if (picked.length === k) { yield picked; return; }
  for (let i = start; i < list.length; i++) yield* combos(list, k, i + 1, [...picked, list[i]]);
}

const elim = (tier, tech, changes, unit) => (changes.length ? { kind: 'elim', tier, tech, changes, unit } : null);

function lockedCandidates(cand) {
  for (let u = 0; u < 27; u++) {
    for (let d = 0; d < 9; d++) {
      const bit = 1 << d, cells = UNITS[u].filter(i => cand[i] & bit);
      if (cells.length < 2) continue;
      // Box -> line (pointing) or line -> box (claiming).
      const targets = u >= 18
        ? [cells.every(i => ROW[i] === ROW[cells[0]]) && ROW[cells[0]], cells.every(i => COL[i] === COL[cells[0]]) && 9 + COL[cells[0]]]
        : [cells.every(i => BOX[i] === BOX[cells[0]]) && 18 + BOX[cells[0]]];
      for (const t of targets) {
        if (t === false) continue;
        const changes = UNITS[t].filter(i => !cells.includes(i) && cand[i] & bit).map(i => [i, bit]);
        if (changes.length) return elim(2, u >= 18 ? 'pointing' : 'claiming', changes, u);
      }
    }
  }
  return null;
}

function nakedSubset(cand, k) {
  for (let u = 0; u < 27; u++) {
    const open = UNITS[u].filter(i => cand[i] && BITS[cand[i]] <= k);
    for (const set of combos(open, k)) {
      const union = set.reduce((m, i) => m | cand[i], 0);
      if (BITS[union] !== k) continue;
      const changes = UNITS[u].filter(i => !set.includes(i) && cand[i] & union).map(i => [i, union]);
      if (changes.length) return elim(k === 2 ? 2 : 3, k === 2 ? 'naked pair' : 'naked triple', changes, u);
    }
  }
  return null;
}

function hiddenSubset(cand, k) {
  for (let u = 0; u < 27; u++) {
    const where = [];
    for (let d = 0; d < 9; d++) {
      const cells = UNITS[u].filter(i => cand[i] & (1 << d));
      if (cells.length >= 2 && cells.length <= k) where.push([1 << d, cells]);
    }
    for (const set of combos(where, k)) {
      const cells = [...new Set(set.flatMap(([, c]) => c))];
      if (cells.length !== k) continue;
      const keep = set.reduce((m, [bit]) => m | bit, 0);
      const changes = cells.filter(i => cand[i] & ~keep).map(i => [i, cand[i] & ~keep]);
      if (changes.length) return elim(k === 2 ? 2 : 3, k === 2 ? 'hidden pair' : 'hidden triple', changes, u);
    }
  }
  return null;
}

function xWing(cand) {
  for (const byRow of [true, false]) {
    for (let d = 0; d < 9; d++) {
      const bit = 1 << d, lines = [];
      for (let l = 0; l < 9; l++) {
        const cells = UNITS[byRow ? l : 9 + l].filter(i => cand[i] & bit);
        if (cells.length === 2) lines.push([l, cells.map(i => (byRow ? COL[i] : ROW[i]))]);
      }
      for (const [[l1, a], [l2, b]] of combos(lines, 2)) {
        if (a[0] !== b[0] || a[1] !== b[1]) continue;
        const changes = [];
        for (const cross of a) for (const i of UNITS[byRow ? 9 + cross : cross]) {
          const line = byRow ? ROW[i] : COL[i];
          if (line !== l1 && line !== l2 && cand[i] & bit) changes.push([i, bit]);
        }
        if (changes.length) return elim(3, 'x-wing', changes, byRow ? l1 : 9 + l1);
      }
    }
  }
  return null;
}

// Easiest available logical step, ordered by tier: 0 naked single, 1 hidden single, 2 locked/pairs, 3 triples/X-Wing.
export function findStep(values, cand) {
  for (let i = 0; i < 81; i++)
    if (!values[i] && BITS[cand[i]] === 1) return { kind: 'place', tier: 0, tech: 'naked single', cell: i, digit: digitOf(cand[i]), unit: 18 + BOX[i] };
  for (let n = 0; n < 27; n++) {
    const u = (n + 18) % 27; // boxes first: they are the most kid-friendly to scan
    for (let d = 0; d < 9; d++) {
      let spot = -1, hits = 0;
      for (const i of UNITS[u]) {
        if (values[i] === d + 1) { hits = 2; break; }
        if (cand[i] & (1 << d)) { spot = i; hits++; }
      }
      if (hits === 1) return { kind: 'place', tier: 1, tech: 'hidden single', cell: spot, digit: d + 1, unit: u };
    }
  }
  return lockedCandidates(cand) || nakedSubset(cand, 2) || hiddenSubset(cand, 2)
    || nakedSubset(cand, 3) || hiddenSubset(cand, 3) || xWing(cand);
}

function apply(step, values, cand) {
  if (step.kind === 'elim') { for (const [i, m] of step.changes) cand[i] &= ~m; return; }
  const bit = 1 << (step.digit - 1);
  values[step.cell] = step.digit; cand[step.cell] = 0;
  for (const p of PEERS[step.cell]) cand[p] &= ~bit;
}

// Hardest tier needed by a human-style solver; tier 4 means the techniques above are not enough.
export function grade(puzzle, maxTier = 4) {
  const values = puzzle.slice(), cand = candidates(values);
  let tier = 0;
  for (;;) {
    if (!values.includes(0)) return { tier, solved: true };
    const step = findStep(values, cand);
    if (!step) return { tier: 4, solved: false };
    tier = Math.max(tier, step.tier);
    if (tier > maxTier) return { tier, solved: false };
    apply(step, values, cand);
  }
}

function dig(solution, level, rng) {
  const puzzle = solution.slice();
  const [lo, hi] = level.givens, floor = lo + Math.floor(rng() * (hi - lo + 1));
  let givens = 81;
  for (const i of shuffle([...Array(41).keys()], rng)) {
    const pair = i === 40 ? [40] : [i, 80 - i]; // 180-degree symmetry
    if (givens - pair.length < floor) continue;
    for (const p of pair) puzzle[p] = 0;
    const ok = solve(puzzle, 2).count === 1 && (level.tier >= 4 || grade(puzzle, level.tier).tier <= level.tier);
    if (ok) givens -= pair.length;
    else for (const p of pair) puzzle[p] = solution[p];
  }
  return puzzle;
}

// Deterministic for a given (levelIndex, seed). Retries until the puzzle needs exactly the level's tier
// (Hardcore accepts tier 3+), within a time budget so generation always finishes quickly.
export function generate(levelIndex, seed, budgetMs = 2500) {
  const level = LEVELS[levelIndex], rng = mulberry32(seed), start = Date.now();
  let best = null;
  for (let attempt = 0; attempt < 20000; attempt++) {
    const solution = solve(Array(81).fill(0), 1, rng).solution;
    const puzzle = dig(solution, level, rng);
    const { tier } = grade(puzzle);
    const score = level.tier >= 4 ? (tier >= 3 ? 10 + tier : tier) : tier === level.tier ? 100 : -Math.abs(tier - level.tier);
    if (!best || score > best.score) best = { puzzle, solution, tier, score };
    if (score >= 14 || score === 100 || Date.now() - start > budgetMs) break;
  }
  const { puzzle, solution, tier } = best;
  return { level: levelIndex, seed, puzzle, solution, tier, givens: puzzle.filter(Boolean).length };
}

// Cells whose value repeats a peer's value.
export function conflicts(values) {
  const bad = new Set();
  for (let i = 0; i < 81; i++) if (values[i]) for (const p of PEERS[i]) if (values[p] === values[i]) bad.add(i);
  return bad;
}

// Next hint for the current board: first a wrong entry, else the easiest logical placement
// (silently applying any elimination tricks needed to reach it), else a peek at the answer.
export function findHint(values, solution) {
  for (let i = 0; i < 81; i++) if (values[i] && values[i] !== solution[i]) return { kind: 'mistake', cell: i, digit: values[i], unit: 18 + BOX[i] };
  if (!values.includes(0)) return null;
  const v = values.slice(), cand = candidates(v);
  let trick = null;
  for (let guard = 0; guard < 500; guard++) {
    const step = findStep(v, cand);
    if (!step) break;
    if (step.kind === 'place') return { ...step, trick };
    trick = step.tech;
    apply(step, v, cand);
  }
  let cell = -1;
  for (let i = 0; i < 81; i++) if (!values[i] && (cell < 0 || BITS[cand[i]] < BITS[cand[cell]])) cell = i;
  return { kind: 'place', tier: 4, tech: 'peek', cell, digit: solution[cell], unit: 18 + BOX[cell], trick };
}
