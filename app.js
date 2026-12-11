import { LEVELS, UNITS, ROW, COL, BOX, conflicts, findHint, generate, unitKind } from './sudoku.js';
import { BeaverAudio } from './audio.js';
import { beaver, acorn, patternUri } from './art.js';
import { quip } from './quips.js';

const $ = id => document.getElementById(id);
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem('bbbsudoku.' + key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('bbbsudoku.' + key, JSON.stringify(value)); } catch { /* storage full or blocked */ } },
};
const DEFAULTS = { level: 1, hints: 10, mistakes: true, autoNotes: true, same: true, hover: true, music: true, musicVol: 0.4, sfx: true, sfxVol: 0.7 };
const settings = { ...DEFAULTS, ...store.get('settings', {}) };
const stats = store.get('stats', null) ?? { levels: LEVELS.map(() => ({ wins: 0, best: null, streak: 0 })) };
const audio = new BeaverAudio();

let game = store.get('game', null);
let screen = 'splash', modal = null, selected = 40, hoverCell = -1, pencil = false;
let hint = null, undoStack = [], redoStack = [], correctRun = 0, prefetched = null, sayTimer = 0;

const saveSettings = () => store.set('settings', settings);
const saveGame = () => store.set('game', game);
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const levelHat = () => (game ? game.level : settings.level);
const restart = (el, cls) => { el.classList.remove('pop', 'wobble', cls); void el.offsetWidth; el.classList.add(cls); };
const entered = (e, sel) => { const el = e.target.closest?.(sel); return el && !el.contains(e.relatedTarget) ? el : null; };

// ---------- puzzle generation (worker, with main-thread fallback) ----------
let worker = null, requestId = 0;
const pending = new Map();
try {
  worker = new Worker('./worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => { pending.get(data.id)?.resolve(data.game); pending.delete(data.id); };
  worker.onerror = () => {
    worker = null;
    for (const [id, p] of pending) { p.resolve(generate(p.level, p.seed)); pending.delete(id); }
  };
} catch { worker = null; }

function requestPuzzle(level) {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  if (!worker) return Promise.resolve(generate(level, seed));
  return new Promise(resolve => { const id = ++requestId; pending.set(id, { resolve, level, seed }); worker.postMessage({ id, level, seed }); });
}
const prefetch = () => { prefetched = { level: settings.level, promise: requestPuzzle(settings.level) }; };

// ---------- screens & modals ----------
function show(name) {
  screen = name;
  for (const id of ['splash', 'title', 'game']) $(id).classList.toggle('hidden', id !== name);
  if (name === 'title') {
    $('titleBeaver').innerHTML = beaver('happy', { hat: settings.level, wave: true });
    $('titleLevel').textContent = LEVELS[settings.level].name;
    $('continueBtn').classList.toggle('hidden', !game || game.done);
    restart($('title').querySelector('.logo'), 'go');
  }
}

function openModal(id) {
  if (modal) $(modal).classList.add('hidden');
  modal = id;
  $(id).classList.remove('hidden');
  if (id === 'settingsModal') syncSettingsUI();
  if (id === 'pauseModal') { $('pauseBeaver').innerHTML = beaver('sleepy', { hat: levelHat() }); audio.play('pause'); $('game').classList.add('blurred'); }
}

function closeModal() {
  if (!modal) return;
  const was = modal;
  $(modal).classList.add('hidden');
  modal = null;
  $('game').classList.remove('blurred');
  audio.play('click');
  if (was === 'winModal' && screen === 'game') show('title');
}

// ---------- board ----------
const board = $('board'), cells = [];
for (let i = 0; i < 81; i++) {
  const el = document.createElement('div');
  el.className = 'cell'; el.dataset.i = i; el.setAttribute('role', 'gridcell');
  el.innerHTML = '<span class="n"></span><div class="notes" aria-hidden="true">' + '<i></i>'.repeat(9) + '</div><span class="fx"></span>';
  el.n = el.firstChild; el.notes = [...el.children[1].children]; el.fx = el.lastChild;
  if (COL[i] % 3 === 2 && COL[i] < 8) el.classList.add('bx-r');
  board.append(el); cells.push(el);
}
const pad = $('pad'), padButtons = [];
for (let d = 1; d <= 9; d++) {
  const b = document.createElement('button');
  b.className = 'pad-btn'; b.dataset.d = d; b.innerHTML = `<span>${d}</span><small></small>`;
  pad.append(b); padButtons.push(b);
}

function render() {
  if (!game) return;
  const v = game.values, sel = selected, sv = v[sel], bad = conflicts(v);
  const hintUnit = hint ? new Set(UNITS[hint.unit]) : null;
  for (let i = 0; i < 81; i++) {
    const el = cells[i], cls = ['cell'];
    if (COL[i] % 3 === 2 && COL[i] < 8) cls.push('bx-r');
    if (ROW[i] % 3 === 2 && ROW[i] < 8) cls.push('bx-b');
    if (game.puzzle[i]) cls.push('given'); else if (v[i]) cls.push(game.hinted.includes(i) ? 'hinted' : 'user');
    if (i === sel) cls.push('selected');
    else if (ROW[i] === ROW[sel] || COL[i] === COL[sel] || BOX[i] === BOX[sel]) cls.push('peer');
    if (hoverCell >= 0 && i !== hoverCell && (ROW[i] === ROW[hoverCell] || COL[i] === COL[hoverCell])) cls.push('hov');
    if (settings.same && sv && v[i] === sv && i !== sel) cls.push('same');
    if (bad.has(i)) cls.push('conflict');
    if (settings.mistakes && v[i] && !game.puzzle[i] && v[i] !== game.solution[i]) cls.push('wrong');
    if (hintUnit?.has(i)) cls.push('hint-unit');
    if (hint && hint.stage >= 1 && i === hint.cell) cls.push('hint-cell');
    if (pencil && i === sel) cls.push('pencil');
    el.className = cls.join(' ');
    el.n.textContent = v[i] || '';
    const notes = v[i] ? 0 : game.notes[i];
    for (let d = 0; d < 9; d++) el.notes[d].className = notes & (1 << d) ? (settings.same && sv === d + 1 ? 'on hl' : 'on') : '';
  }
  const counts = Array(10).fill(0);
  for (const x of v) counts[x]++;
  padButtons.forEach((b, k) => {
    const left = 9 - counts[k + 1];
    b.querySelector('small').textContent = left > 0 ? left : '\u2713';
    b.classList.toggle('done', left <= 0);
    b.classList.toggle('active', sv === k + 1);
  });
  $('pad').classList.toggle('pencil', pencil);
  $('pencilBtn').classList.toggle('on', pencil);
  $('undoBtn').disabled = !undoStack.length;
  $('redoBtn').disabled = !redoStack.length;
  $('timer').textContent = fmt(game.time);
  const level = LEVELS[game.level];
  $('levelBadge').textContent = level.name;
  $('levelBadge').dataset.level = game.level;
  $('seed').textContent = `Puzzle #${game.seed}`;
  $('hintJar').innerHTML = game.hintLimit === 0
    ? acorn() + '<b>\u221e</b>'
    : Array.from({ length: game.hintLimit }, (_, k) => acorn(k < game.hintsLeft)).join('');
  $('musicBtn').classList.toggle('off', !settings.music);
  $('sfxBtn').classList.toggle('off', !settings.sfx);
}

function setBuddy(mood) { $('buddy').innerHTML = beaver(mood, { hat: levelHat() }); }
function say(text, mood = 'happy', ms = 2800) {
  const bubble = $('bubble');
  bubble.textContent = text;
  bubble.classList.add('show');
  setBuddy(mood);
  restart($('buddy'), 'hop');
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => { bubble.classList.remove('show'); setBuddy('idle'); }, ms);
}

// ---------- game flow ----------
async function newGame(level = settings.level) {
  const promise = prefetched?.level === level ? prefetched.promise : requestPuzzle(level);
  prefetched = null;
  const loadingTimer = setTimeout(() => { $('loadingBeaver').innerHTML = beaver('think', { hat: level }); $('loading').classList.remove('hidden'); }, 150);
  const g = await promise;
  clearTimeout(loadingTimer);
  $('loading').classList.add('hidden');
  const hintLimit = settings.hints;
  game = { level, seed: g.seed, puzzle: g.puzzle, solution: g.solution, values: g.puzzle.slice(), notes: Array(81).fill(0),
    hinted: [], hintLimit, hintsLeft: hintLimit, hintsUsed: 0, mistakes: 0, time: 0, done: false };
  undoStack = []; redoStack = []; hint = null; pencil = false; correctRun = 0;
  selected = game.values.indexOf(0, 36) >= 0 ? game.values.indexOf(0, 36) : game.values.indexOf(0);
  saveGame();
  if (modal) closeModal();
  show('game');
  render();
  say(quip('start'), 'happy');
  audio.play('squeak');
  prefetch();
}

function continueGame() {
  if (!game || game.done) return newGame();
  undoStack = []; redoStack = []; hint = null; pencil = false;
  show('game'); render(); say('Welcome back, buddy!', 'happy');
}

const snapshot = () => ({ values: game.values.slice(), notes: game.notes.slice(), hinted: game.hinted.slice() });
function remember() { undoStack.push(snapshot()); if (undoStack.length > 300) undoStack.shift(); redoStack = []; }
function restore(from, to, sound) {
  if (!from.length) { audio.play('nope'); return; }
  to.push(snapshot());
  Object.assign(game, from.pop());
  hint = null; audio.play(sound); saveGame(); render();
}

function select(i, sound = true) {
  if (i === selected) return;
  selected = i;
  if (sound) audio.play('select');
  render();
}

function move(dx, dy) {
  const r = (ROW[selected] + dy + 9) % 9, c = (COL[selected] + dx + 9) % 9;
  select(r * 9 + c);
}

function input(d, asNote = pencil) {
  if (!game || game.done) return;
  const i = selected;
  if (game.puzzle[i]) { audio.play('nope'); restart(cells[i].n, 'wobble'); return; }
  if (asNote) {
    if (game.values[i]) { audio.play('nope'); return; }
    remember();
    game.notes[i] ^= 1 << (d - 1);
    hint = null; audio.play('pencil'); saveGame(); render();
    return;
  }
  remember();
  hint = null;
  if (game.values[i] === d) { game.values[i] = 0; audio.play('erase'); saveGame(); render(); return; }
  place(i, d);
}

function place(i, d, byHint = false) {
  const v = game.values;
  v[i] = d;
  game.notes[i] = 0;
  game.hinted = game.hinted.filter(x => x !== i);
  if (byHint) game.hinted.push(i);
  if (settings.autoNotes) for (const u of [ROW[i], 9 + COL[i], 18 + BOX[i]]) for (const j of UNITS[u]) game.notes[j] &= ~(1 << (d - 1));
  restart(cells[i].n, 'pop');
  if (d !== game.solution[i]) {
    game.mistakes++; correctRun = 0;
    if (settings.mistakes) { audio.play('error'); restart(cells[i].n, 'wobble'); say(quip('mistake'), 'oops', 2000); }
    else audio.play('place', d);
  } else {
    audio.play('place', d);
    correctRun++;
    const units = [ROW[i], 9 + COL[i], 18 + BOX[i]].filter(u => UNITS[u].every(j => v[j] === game.solution[j]));
    units.forEach(u => UNITS[u].forEach((j, k) => { cells[j].fx.style.animationDelay = `${k * 35}ms`; restart(cells[j].fx, 'sparkle'); }));
    if (units.length) {
      audio.play('unit', units.length);
      if (Math.random() < 0.45) say(quip('unit'), 'wow', 1800);
    } else if (v.filter(x => x === d).length === 9 && game.solution.every((s, j) => s !== d || v[j] === d)) audio.play('digit');
    else if (correctRun % 6 === 0) say(quip('streak'), 'happy', 1800);
  }
  saveGame();
  render();
  if (v.every((x, j) => x === game.solution[j])) setTimeout(win, 450);
}

function erase() {
  if (!game || game.done) return;
  const i = selected;
  if (game.puzzle[i] || (!game.values[i] && !game.notes[i])) { audio.play('nope'); return; }
  remember();
  game.values[i] = 0; game.notes[i] = 0; game.hinted = game.hinted.filter(x => x !== i);
  hint = null; audio.play('erase'); saveGame(); render();
}

// Hints go nudge -> explain -> fill. One acorn pays for the whole chain.
function useHint() {
  if (!game || game.done) return;
  const board = game.values.join('');
  if (!hint || hint.board !== board) {
    if (game.hintLimit && game.hintsLeft <= 0) { audio.play('nope'); say(quip('noHints'), 'oops'); return; }
    const h = findHint(game.values, game.solution);
    if (!h) return;
    if (game.hintLimit) game.hintsLeft--;
    game.hintsUsed++;
    hint = { ...h, stage: 0, board };
  } else hint.stage++;
  const { kind, cell, digit, unit, tech, trick, stage } = hint;
  const where = unitKind(unit);
  audio.play('hint');
  if (stage === 0) {
    say(kind === 'mistake' ? `Hmm\u2026 something in this ${where} looks wobbly. Can you find it?`
      : tech === 'hidden single' ? `Where can a ${digit} go in this ${where}? Peek here!`
      : tech === 'peek' ? 'Ooh, this one is super tricky! Look in this box.'
      : 'Peek in this box! One spot is almost ready.', 'think', 6000);
  } else if (stage === 1) {
    select(cell, false);
    say(kind === 'mistake' ? `This ${digit} doesn\u2019t belong here. Press H to scoop it out!`
      : tech === 'hidden single' ? `The ${digit} can only fit in this spot!`
      : tech === 'peek' ? 'Even big beavers peek sometimes\u2026 press H to see!'
      : 'Check its row, column and box. Only one number is left!' + (trick ? ` (I used a sneaky ${trick} trick!)` : ''), 'think', 6000);
  } else {
    select(cell, false);
    hint = null;
    remember();
    if (kind === 'mistake') { game.values[cell] = 0; audio.play('erase'); say('All clean! Try again, you got this!', 'happy'); saveGame(); }
    else { say(`It\u2019s a ${digit}!`, 'wow', 1800); place(cell, digit, true); }
  }
  saveGame();
  render();
}

function win() {
  if (game.done) return;
  game.done = true;
  hint = null;
  const s = stats.levels[game.level];
  s.wins++; s.streak++;
  const isBest = s.best === null || game.time < s.best;
  if (isBest) s.best = game.time;
  store.set('stats', stats);
  saveGame();
  render();
  audio.play('win');
  confetti();
  $('winBeaver').innerHTML = beaver('happy', { hat: game.level, wave: true });
  $('winTitle').textContent = quip('win');
  $('winStats').innerHTML = `<div><b>${fmt(game.time)}</b><span>${isBest ? 'New best time!' : 'Time'}</span></div>
    <div><b>${game.hintsUsed}</b><span>Hints</span></div><div><b>${game.mistakes}</b><span>Oopsies</span></div>
    <div><b>${s.wins}</b><span>${LEVELS[game.level].name} wins</span></div>`;
  const offer = game.level < LEVELS.length - 1 && game.level === settings.level && s.streak >= 3;
  $('levelUp').classList.toggle('hidden', !offer);
  if (offer) $('levelUpText').textContent = `${s.streak} wins in a row! Ready for ${LEVELS[game.level + 1].name}?`;
  openModal('winModal');
}

function confetti() {
  const box = $('confetti'), shapes = ['\u2665', '\u273f', '\u2605', '\u25cf'], colors = ['#ff8fb7', '#ffd34d', '#7ccf6b', '#8fd3ff', '#c9a7ff', '#d99a5b'];
  box.innerHTML = Array.from({ length: 60 }, () => `<i style="left:${Math.random() * 100}%;color:${colors[Math.floor(Math.random() * colors.length)]};
    animation-delay:${Math.random() * 0.8}s;animation-duration:${2.2 + Math.random() * 1.6}s;font-size:${14 + Math.random() * 18}px">${shapes[Math.floor(Math.random() * shapes.length)]}</i>`).join('');
  setTimeout(() => { box.innerHTML = ''; }, 4800);
}

function pause() { if (screen === 'game' && !modal && game && !game.done) openModal('pauseModal'); }

// ---------- settings ----------
$('levelPicker').innerHTML = LEVELS.map((l, k) => `<button class="level-card" data-level="${k}">${beaver(k === 4 ? 'idle' : 'happy', { hat: k, chonk: 1 + k * 0.06 })}
  <b>${l.name}</b><small>${l.blurb}</small></button>`).join('');

function syncSettingsUI() {
  document.querySelectorAll('.level-card').forEach(b => b.classList.toggle('on', +b.dataset.level === settings.level));
  document.querySelectorAll('#hintPicker button').forEach(b => b.classList.toggle('on', +b.dataset.v === settings.hints));
  $('levelNote').classList.toggle('hidden', !(screen === 'game' && game && !game.done && game.level !== settings.level));
  $('optMistakes').checked = settings.mistakes; $('optAutoNotes').checked = settings.autoNotes; $('optSame').checked = settings.same;
  $('optMusic').checked = settings.music; $('optSfx').checked = settings.sfx; $('optHover').checked = settings.hover;
  $('musicVol').value = settings.musicVol; $('sfxVol').value = settings.sfxVol;
}

function applyAudio() { audio.setMusic(settings.music, settings.musicVol); audio.setSfx(settings.sfx, settings.sfxVol); }

$('levelPicker').addEventListener('click', e => {
  const b = e.target.closest('.level-card');
  if (!b) return;
  settings.level = +b.dataset.level; saveSettings(); audio.play('select'); syncSettingsUI(); prefetch();
  if (screen === 'title') show('title');
});
$('levelNowBtn').addEventListener('click', () => newGame(settings.level));
$('hintPicker').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  settings.hints = +b.dataset.v; saveSettings(); audio.play('select'); syncSettingsUI();
  if (game && !game.done) { game.hintLimit = settings.hints; game.hintsLeft = Math.max(0, settings.hints - game.hintsUsed); saveGame(); render(); }
});
for (const [id, key] of [['optMistakes', 'mistakes'], ['optAutoNotes', 'autoNotes'], ['optSame', 'same'], ['optMusic', 'music'], ['optSfx', 'sfx'], ['optHover', 'hover']])
  $(id).addEventListener('change', e => { settings[key] = e.target.checked; saveSettings(); applyAudio(); audio.play('click'); render(); });
for (const [id, key] of [['musicVol', 'musicVol'], ['sfxVol', 'sfxVol']])
  $(id).addEventListener('input', e => { settings[key] = +e.target.value; saveSettings(); applyAudio(); });
$('sfxVol').addEventListener('change', () => audio.play('place', 5));

// ---------- mouse ----------
board.addEventListener('pointerdown', e => {
  const c = e.target.closest('.cell');
  if (!c) return;
  e.preventDefault();
  if (e.button === 2) { selected = +c.dataset.i; pencil = !pencil; audio.play('pencil'); render(); return; }
  select(+c.dataset.i);
});
board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('pointerover', e => {
  const c = e.target.closest('.cell');
  if (!c || +c.dataset.i === hoverCell) return;
  hoverCell = +c.dataset.i;
  if (settings.hover) audio.play('hover');
  render();
});
board.addEventListener('pointerleave', () => { hoverCell = -1; render(); });
pad.addEventListener('pointerover', e => { if (entered(e, '.pad-btn') && settings.hover) audio.play('hover'); });
pad.addEventListener('click', e => { const b = e.target.closest('.pad-btn'); if (b) input(+b.dataset.d); });
pad.addEventListener('contextmenu', e => { const b = e.target.closest('.pad-btn'); if (b) { e.preventDefault(); input(+b.dataset.d, true); } });

const on = (id, fn) => $(id).addEventListener('click', fn);
on('pencilBtn', () => { pencil = !pencil; audio.play('pencil'); render(); });
on('eraseBtn', erase);
on('undoBtn', () => restore(undoStack, redoStack, 'undo'));
on('redoBtn', () => restore(redoStack, undoStack, 'redo'));
on('hintBtn', useHint);
on('homeBtn', () => { audio.play('click'); show('title'); });
on('pauseBtn', pause);
on('gearBtn', () => { audio.play('click'); openModal('settingsModal'); });
on('musicBtn', () => { settings.music = !settings.music; saveSettings(); applyAudio(); audio.play('click'); render(); });
on('sfxBtn', () => { settings.sfx = !settings.sfx; saveSettings(); applyAudio(); audio.play('click'); render(); });
on('buddy', () => { audio.play('squeak'); say(quip('poke'), 'happy', 2000); });
on('titleBeaver', () => { audio.play('title'); restart($('titleBeaver'), 'hop'); restart($('title').querySelector('.logo'), 'go'); });
on('continueBtn', () => { audio.play('click'); continueGame(); });
on('newBtn', () => { audio.play('click'); newGame(); });
on('settingsBtn', () => { audio.play('click'); openModal('settingsModal'); });
on('helpBtn', () => { audio.play('click'); openModal('helpModal'); });
on('winNext', () => { audio.play('click'); newGame(settings.level); });
on('winHome', () => closeModal());
on('levelUpYes', () => {
  stats.levels[game.level].streak = 0; store.set('stats', stats);
  settings.level = Math.min(game.level + 1, LEVELS.length - 1); saveSettings(); prefetch();
  audio.play('levelUp'); $('levelUp').classList.add('hidden');
  $('winBeaver').innerHTML = beaver('wow', { hat: settings.level });
});
on('levelUpNo', () => { stats.levels[game.level].streak = 0; store.set('stats', stats); audio.play('click'); $('levelUp').classList.add('hidden'); });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
document.querySelectorAll('.modal').forEach(m => m.addEventListener('pointerdown', e => { if (e.target === m && modal !== 'winModal') closeModal(); }));
// Game buttons never take focus, so Space/Enter always go to the game instead of re-clicking a button.
document.querySelectorAll('#game button').forEach(b => { b.tabIndex = -1; b.addEventListener('mousedown', e => e.preventDefault()); });
document.addEventListener('pointerover', e => { if (entered(e, '.btn, .icon-btn, .tool, .level-card') && settings.hover) audio.play('hover'); });

// ---------- keyboard ----------
const MOVES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
document.addEventListener('keydown', e => {
  if (screen === 'splash') { start(); return; }
  if (modal) {
    if (e.key === 'Escape') { e.preventDefault(); if (modal === 'winModal') show('title'); closeModal(); }
    else if (e.key === 'Enter' && modal === 'winModal') { e.preventDefault(); newGame(settings.level); }
    else if (e.key === 'Enter' && modal === 'pauseModal') { e.preventDefault(); closeModal(); }
    return;
  }
  if (screen === 'title') {
    if (e.key === 'Enter' && document.activeElement === document.body) { e.preventDefault(); game && !game.done ? continueGame() : newGame(); }
    return;
  }
  if (e.target.matches?.('input')) return;
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)?.[1];
  const ctrl = e.ctrlKey || e.metaKey;
  let handled = true;
  if (ctrl && e.code === 'KeyZ') e.shiftKey ? restore(redoStack, undoStack, 'redo') : restore(undoStack, redoStack, 'undo');
  else if (ctrl && e.code === 'KeyY') restore(redoStack, undoStack, 'redo');
  else if (ctrl || e.altKey) handled = false;
  else if (MOVES[e.code]) move(...MOVES[e.code]);
  else if (digit === '0' || e.key === 'Backspace' || e.key === 'Delete' || e.code === 'KeyE') erase();
  else if (digit) input(+digit, pencil !== e.shiftKey);
  else if (e.code === 'KeyN' || e.code === 'Space') { pencil = !pencil; audio.play('pencil'); render(); }
  else if (e.code === 'KeyH') useHint();
  else if (e.code === 'KeyM') { settings.music = !settings.music; saveSettings(); applyAudio(); render(); }
  else if (e.key === 'Escape' || e.code === 'KeyP') pause();
  else handled = false;
  if (handled) e.preventDefault();
});

// ---------- lifecycle ----------
setInterval(() => {
  if (screen !== 'game' || modal || !game || game.done || document.hidden) return;
  game.time++;
  $('timer').textContent = fmt(game.time);
  if (game.time % 5 === 0) saveGame();
}, 1000);
document.addEventListener('visibilitychange', () => { audio.setActive(!document.hidden); if (document.hidden) pause(); });

function start() {
  if (screen !== 'splash') return;
  audio.unlock();
  applyAudio();
  show('title');
  setTimeout(() => audio.play('title'), 150);
}
$('splash').addEventListener('pointerdown', start);
document.body.style.setProperty('--pattern', patternUri());
setBuddy('idle');
prefetch();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
