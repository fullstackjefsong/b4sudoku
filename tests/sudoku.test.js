import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, generate, solve, grade, findHint, conflicts } from '../sudoku.js';

const games = LEVELS.map((_, level) => generate(level, 1234 + level));

test('every level makes a valid, unique puzzle that needs its own techniques', () => {
  for (const g of games) {
    assert.equal(solve(g.puzzle, 2).count, 1);
    assert.deepEqual(solve(g.puzzle, 1).solution, g.solution);
    assert.ok(g.puzzle.every((v, i) => !v || v === g.solution[i]));
    const { tier } = grade(g.puzzle);
    assert.equal(tier, g.tier);
    if (g.level < 4) assert.equal(tier, LEVELS[g.level].tier, LEVELS[g.level].name);
    else assert.ok(tier >= 3, 'Hardcore needs advanced techniques');
  }
  assert.ok(games[0].givens > games[2].givens && games[2].givens > games[4].givens, 'givens shrink as levels rise');
});

test('generation is deterministic per seed and varies between seeds', () => {
  assert.deepEqual(generate(1, 99).puzzle, generate(1, 99).puzzle);
  assert.notDeepEqual(generate(1, 99).puzzle, generate(1, 100).puzzle);
});

test('following hints alone solves even the hardest puzzle', () => {
  for (const g of [games[1], games[4]]) {
    const values = g.puzzle.slice();
    for (let n = 0; n < 81 && values.includes(0); n++) {
      const h = findHint(values, g.solution);
      assert.equal(h.kind, 'place');
      assert.equal(values[h.cell], 0);
      assert.equal(h.digit, g.solution[h.cell]);
      values[h.cell] = h.digit;
    }
    assert.deepEqual(values, g.solution);
    assert.equal(findHint(values, g.solution), null);
  }
});

test('hints point out a wrong number before anything else', () => {
  const g = games[1], values = g.puzzle.slice(), cell = values.indexOf(0);
  values[cell] = (g.solution[cell] % 9) + 1;
  assert.deepEqual([findHint(values, g.solution).kind, findHint(values, g.solution).cell], ['mistake', cell]);
});

test('conflicts flags repeated numbers in a row, column or box', () => {
  const values = Array(81).fill(0);
  values[0] = 5; values[8] = 5; values[80] = 3;
  assert.deepEqual([...conflicts(values)].sort((a, b) => a - b), [0, 8]);
});
