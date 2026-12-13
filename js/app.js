// Chess Friends: practice challenges and games against friendly computer opponents, for children,
// on a black-and-white e-ink tablet. Board drawing, animation and layout come from E-ink Chess.

import { Chess, FLAG, START_FEN, parseSquare } from './engine.js';
import { pieceSprite, pieceSVG, pieceLabel, avatarSVG, starSVG, starsHTML } from './pieces.js';
import { LEVELS, levelInfo } from './levels.js';
import {
  CHALLENGES,
  challengeById,
  makeHunt,
  huntFen,
  huntStars,
  makeProtect,
  targetSafeAfter,
  blackAttacks,
  mateFen,
  pawnBattleOutcome,
  onlyKingLeft,
  solveHunt,
} from './challenges.js';
import { moveDanger, freeCaptures, noteChildMove, hashSeed, materialBalance, newMemory } from './ai.js';
import * as brain from './brain.js';
import * as store from './store.js';
import { STICKERS, stickerById } from './stickers.js';

const TYPE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { w: 'White', b: 'Black' };
const BEGINNER_MAX = 6; // undo and hints without limit up to this friend
const LIMIT = 3; // undos and hints per game above it
const MIN_THINK = 750; // ms: a friend's move lands after the child's has been seen
const FINE_POINTER = Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

const $ = (sel, root = document) => root.querySelector(sel);
const colorOf = (p) => (p === p.toUpperCase() ? 'w' : 'b');
const other = (c) => (c === 'w' ? 'b' : 'w');
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

let settings = store.settings();
let game = new Chess();
let S = null; // the game or challenge being played (saved on every change)
let screen = 'home';
let flipped = false;
let selected = null;
let targets = [];
let thinking = false;
let thinkToken = 0;
let marks = { hint: [], warn: [], danger: [], xs: [] };
let message = null; // the strip under the board: { text, kind, buttons: [[id, label, primary]] }
let friendNote = '';
let squares = {};
let squareSig = {};
let boardBottom = null;
let override = {};
let anim = null;
let locked = false; // a challenge is showing what happened; taps wait
let lastShown = null; // the last move drawn with a frame (challenges replace the game between moves)

// ---- small DOM helpers: touch the DOM only when something changed (fewer e-ink repaints) ------------

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function setHTML(el, html) {
  if (el.dataset.html !== html) {
    el.innerHTML = html;
    el.dataset.html = html;
  }
}

function toggle(el, cls, on) {
  if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
}

function show(el, on) {
  if (el.hidden === on) el.hidden = !on;
}

// ---- layout -----------------------------------------------------------------------------------------

function layout() {
  const app = $('#app');
  if (app.hidden) return;
  const W = window.innerWidth;
  const H = window.innerHeight;
  document.documentElement.style.setProperty('--app-h', `${H}px`);
  const landscape = W > H * 1.15;
  toggle(app, 'landscape', landscape);
  toggle(app, 'portrait', !landscape);
  toggle(app, 'narrow', !landscape && W < 560);
  const pad = 8;
  const gap = 6;
  const frame = 6;
  let size;
  if (landscape) {
    size = Math.min(H - 2 * pad, W - 2 * pad - gap - 320) - frame;
  } else {
    const h = (sel) => $(sel).getBoundingClientRect().height;
    const reserved = h('#player-top') + h('#player-bottom') + h('#info') + h('#controls') + 4 * gap + 2 * pad;
    size = Math.min(W - 2 * pad, H - reserved) - frame;
  }
  app.style.setProperty('--sq', `${Math.max(28, Math.floor(size / 8))}px`);
}

// ---- who is who ---------------------------------------------------------------------------------------

function childColor() {
  if (!S) return 'w';
  return S.kind === 'ai' ? S.child : 'w';
}

function childToMove() {
  return Boolean(S) && !S.result && !S.done && !thinking && !locked && game.turn === childColor();
}

function friendName() {
  return S && S.kind === 'ai' ? levelInfo(S.level).name : '';
}

function childName() {
  return store.current().name;
}

function bottomColor() {
  const base = childColor();
  return flipped ? other(base) : base;
}

// ---- board ---------------------------------------------------------------------------------------------

function buildBoard(bottom) {
  const board = $('#board');
  board.textContent = '';
  squares = {};
  squareSig = {};
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const file = bottom === 'w' ? col : 7 - col;
      const rank = bottom === 'w' ? 7 - row : row;
      const name = 'abcdefgh'[file] + (rank + 1);
      const el = document.createElement('div');
      el.dataset.square = name;
      el.dataset.shade = (file + rank) % 2 === 0 ? 'dark' : 'light';
      el.dataset.coords =
        (col === 0 ? `<span class="coord rank">${rank + 1}</span>` : '') + (row === 7 ? `<span class="coord file">${'abcdefgh'[file]}</span>` : '');
      el.setAttribute('role', 'gridcell');
      squares[name] = el;
      board.appendChild(el);
    }
  }
  boardBottom = bottom;
}

function pieceAt(name) {
  return name in override ? override[name] : game.get(name);
}

function kingSquare(color) {
  const king = color === 'w' ? 'K' : 'k';
  return Object.keys(squares).find((name) => game.get(name) === king);
}

function starSquares() {
  if (!S || S.kind !== 'hunt') return new Set();
  return new Set(S.left.filter((t) => !t.type).map((t) => t.sq));
}

function renderBoard() {
  const bottom = bottomColor();
  if (bottom !== boardBottom) {
    stopAnim(true);
    buildBoard(bottom);
  }
  const board = $('#board');
  toggle(board, 'hatch', settings.squares === 'hatch');
  toggle(board, 'grey', settings.squares === 'grey');
  toggle(board, 'no-coords', !settings.coords);
  const last = lastShown;
  const check = !anim && game.inCheck() ? kingSquare(game.turn) : null;
  const hint = new Map(settings.legal ? targets.map((m) => [m.to, m]) : []);
  const stars = starSquares();
  const xs = new Set(marks.xs);
  for (const [name, el] of Object.entries(squares)) {
    const piece = pieceAt(name);
    const cls = [];
    if (name === selected) cls.push('sel');
    if (last && (name === last.from || name === last.to)) cls.push('last');
    if (hint.has(name)) cls.push(hint.get(name).captured || piece ? 'capture' : 'target');
    if (name === check) cls.push('check');
    let extra = '';
    if (stars.has(name) && !(name in override && override[name])) extra += starSVG('board', 'mark-star');
    if (marks.hint.indexOf(name) >= 0) extra += '<span class="ring"></span>';
    if (marks.danger.indexOf(name) >= 0 || marks.warn.indexOf(name) >= 0) extra += '<span class="badge">!</span>';
    if (xs.has(name) && !piece) extra += '<span class="xmark"></span>';
    const sig = `${piece || '-'} ${cls.join(' ')} ${extra.length}:${marks.hint.indexOf(name)}${marks.danger.indexOf(name)}${marks.warn.indexOf(name)}${xs.has(name)}${stars.has(name)}`;
    if (squareSig[name] === sig) continue;
    squareSig[name] = sig;
    el.className = `sq ${el.dataset.shade} ${cls.join(' ')}`;
    let label = piece ? `${name} ${pieceLabel(piece)}` : name;
    if (stars.has(name)) label += ', star';
    el.setAttribute('aria-label', label);
    el.innerHTML = el.dataset.coords + extra + (piece ? pieceSVG(piece) : '');
  }
}

// ---- move animation and replay (from E-ink Chess) -------------------------------------------------------
// E-ink ghosts on every repaint, so "steps" moves a piece in three still frames; "smooth" is for laptops.

function cellOf(name) {
  const file = name.charCodeAt(0) - 97;
  const rank = name.charCodeAt(1) - 49;
  return boardBottom === 'w' ? { x: file, y: 7 - rank } : { x: 7 - file, y: rank };
}

function animateMove(m, replay) {
  stopAnim(true);
  const mode = settings.anim;
  if (!m || (mode === 'off' && !replay)) return;
  const paths = [{ piece: m.promotion ? (colorOf(m.piece) === 'w' ? 'P' : 'p') : m.piece, from: m.from, to: m.to }];
  const before = {};
  const flags = m.flags || 0;
  before[m.from] = '';
  before[m.to] = m.captured && !(flags & FLAG.EN_PASSANT) ? m.captured : '';
  if (flags & FLAG.EN_PASSANT) before[m.to[0] + m.from[1]] = m.captured;
  if (flags & (FLAG.KINGSIDE | FLAG.QUEENSIDE)) {
    const rank = m.from[1];
    const files = flags & FLAG.KINGSIDE ? ['h', 'f'] : ['a', 'd'];
    before[files[0] + rank] = '';
    before[files[1] + rank] = '';
    paths.push({ piece: colorOf(m.piece) === 'w' ? 'R' : 'r', from: files[0] + rank, to: files[1] + rank });
  }
  renderBoard();
  override = before;
  const board = $('#board');
  const size = parseFloat($('#app').style.getPropertyValue('--sq')) || 64;
  const floats = paths.map((p) => {
    const el = document.createElement('div');
    el.className = 'float';
    el.innerHTML = pieceSVG(p.piece);
    board.appendChild(el);
    return { el, a: cellOf(p.from), b: cellOf(p.to) };
  });
  const place = (t) => {
    for (const f of floats) {
      f.el.style.left = `${Math.round((f.a.x + (f.b.x - f.a.x) * t) * size)}px`;
      f.el.style.top = `${Math.round((f.a.y + (f.b.y - f.a.y) * t) * size)}px`;
    }
  };
  place(0);
  anim = { floats, timers: [], raf: 0 };
  render();
  const hold = replay ? 700 : 0;
  const later = (fn, ms) => anim.timers.push(setTimeout(fn, ms));
  if (mode === 'off') {
    later(() => stopAnim(), 900);
  } else if (mode === 'steps') {
    later(() => place(1 / 3), hold + 150);
    later(() => place(2 / 3), hold + 300);
    later(() => stopAnim(), hold + 450);
  } else {
    const duration = replay ? 600 : 280;
    later(() => {
      const start = now();
      const frame = () => {
        if (!anim) return;
        const t = Math.min(1, (now() - start) / duration);
        place(t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
        if (t < 1) anim.raf = requestAnimationFrame(frame);
        else stopAnim();
      };
      anim.raf = requestAnimationFrame(frame);
    }, hold);
  }
}

function stopAnim(quiet) {
  if (!anim) return;
  anim.timers.forEach(clearTimeout);
  cancelAnimationFrame(anim.raf);
  anim.floats.forEach((f) => f.el.remove());
  anim = null;
  override = {};
  if (!quiet) render();
}

function replayLast() {
  if (!lastShown || isModalOpen() || !S || S.kind !== 'ai') return;
  clearSelection();
  animateMove(lastShown, true);
}

/** "knight g8 → f6, takes pawn" — words a child can follow. */
function moveWords(m) {
  if (m.flags & FLAG.KINGSIDE) return 'castled on the king’s side';
  if (m.flags & FLAG.QUEENSIDE) return 'castled on the queen’s side';
  let text = `${TYPE[m.piece.toLowerCase()]} ${m.from} → ${m.to}`;
  if (m.captured) text += `, takes ${TYPE[m.captured.toLowerCase()]}`;
  if (m.promotion) text += `, becomes a ${TYPE[m.promotion]}`;
  if (m.san && m.san.endsWith('#')) text += ': checkmate';
  else if (m.san && m.san.endsWith('+')) text += ': check';
  return text;
}

// ---- bars, strip, controls ---------------------------------------------------------------------------------

function takenBy(color) {
  const list = [];
  for (const m of game.history()) if (m.captured && colorOf(m.piece) === color) list.push(m.captured);
  return list;
}

function capturesHTML(list) {
  const order = 'pnbrq';
  const sorted = list.slice().sort((a, b) => order.indexOf(a.toLowerCase()) - order.indexOf(b.toLowerCase()));
  let html = '';
  sorted.forEach((p, i) => {
    if (i > 0 && p.toLowerCase() !== sorted[i - 1].toLowerCase()) html += '<span class="cap-gap"></span>';
    html += pieceSVG(p, 'cap');
  });
  return html;
}

function childFace() {
  return `<span class="face-letter">${esc(childName().slice(0, 1).toUpperCase())}</span>`;
}

function renderBars() {
  const top = $('#player-top');
  const bottom = $('#player-bottom');
  const set = (el, face, name, status, right, active) => {
    setHTML($('.player-face', el), face);
    setText($('.player-name', el), name);
    setText($('.player-status', el), status);
    setHTML($('.player-captures', el), right);
    toggle(el, 'active', Boolean(active));
  };
  if (!S) return;
  if (S.kind === 'ai') {
    const friend = other(S.child);
    const topColor = flipped ? S.child : friend;
    const info = levelInfo(S.level);
    let fStatus = friendNote;
    if (S.result) fStatus = S.result.winner === friend ? 'wins!' : S.result.winner ? 'lost' : 'draw';
    else if (thinking) fStatus = 'is thinking…';
    let cStatus = '';
    if (S.result) cStatus = S.result.winner === S.child ? 'wins!' : S.result.winner ? '' : 'draw';
    else if (game.turn === S.child) cStatus = game.inCheck() ? 'CHECK! Your move' : 'your move';
    const goal = goalText();
    if (goal && !S.result) cStatus = goal;
    const friendBar = [avatarSVG(S.level, 'face'), S.mode === 'friend' ? `${S.level} · ${info.name}` : `${challengeById(S.challenge).title}`, S.mode === 'friend' ? fStatus : `${info.name} ${fStatus}`.trim(), capturesHTML(takenBy(friend)), !S.result && game.turn === friend];
    const childBar = [childFace(), childName(), cStatus, capturesHTML(takenBy(S.child)), !S.result && game.turn === S.child];
    if (topColor === friend) {
      set(top, ...friendBar);
      set(bottom, ...childBar);
    } else {
      set(top, ...childBar);
      set(bottom, ...friendBar);
    }
    return;
  }
  const def = challengeById(S.challenge);
  const roundText = `Round ${S.round + 1} of ${def.rounds.length}`;
  if (S.kind === 'hunt') {
    const left = S.left.length;
    const what = S.puzzle.targets[0] && S.puzzle.targets[0].type ? (left === 1 ? 'piece' : 'pieces') : left === 1 ? 'star' : 'stars';
    set(top, pieceSVG(def.icon || S.puzzle.hero, 'face'), def.title, roundText, `<span class="left">${left} ${what} left</span>`, false);
    set(bottom, childFace(), childName(), `Moves: ${S.moves} · fewest: ${S.puzzle.par}`, '', true);
    return;
  }
  const total = S.list.length;
  set(top, pieceSVG(def.icon, 'face'), def.title, `${roundText} · puzzle ${Math.min(S.index + 1, total)} of ${total}`, '', false);
  set(bottom, childFace(), childName(), `First try: ${S.firstTry} of ${total}`, '', true);
}

function goalText() {
  if (!S || S.kind !== 'ai' || S.mode !== 'challenge') return '';
  if (S.rules === 'captures') return `Captured ${takenBy(S.child).length} of ${S.goal}`;
  return '';
}

function renderInfo() {
  const replay = $('#replay');
  const text = $('#info-text');
  const view = message;
  show(replay, !view);
  show(text, Boolean(view));
  toggle($('#info'), 'alert', Boolean(view && view.kind === 'alert'));
  toggle($('#info'), 'celebrate', Boolean(view && view.kind === 'celebrate'));
  if (view) {
    setHTML(text, (view.kind === 'celebrate' ? starSVG('on', 'cheer') : '') + esc(view.text));
    setHTML(
      $('#info-buttons'),
      (view.buttons || []).map((b) => `<button type="button" data-info="${b[0]}"${b[2] ? ' class="primary"' : ''}>${b[1]}</button>`).join(''),
    );
    return;
  }
  setHTML($('#info-buttons'), '');
  let words = '';
  if (S && S.kind === 'ai') {
    if (lastShown) words = `${colorOf(lastShown.piece) === S.child ? 'You' : friendName()}: ${moveWords(lastShown)}`;
    else words = S.child === 'w' ? 'You are White: you go first. Tap a piece, then where it goes.' : `You are Black: ${friendName()} goes first.`;
  }
  setText($('#last-move'), words);
  const off = !lastShown || !S || S.kind !== 'ai';
  if (replay.disabled !== off) replay.disabled = off;
}

function undoLeft() {
  if (!S || S.kind !== 'ai' || S.mode !== 'friend' || S.level <= BEGINNER_MAX) return Infinity;
  return Math.max(0, LIMIT - S.undos);
}

function hintsLeft() {
  if (!settings.hints) return 0;
  if (!S || S.kind !== 'ai' || S.mode !== 'friend' || S.level <= BEGINNER_MAX) return Infinity;
  return Math.max(0, LIMIT - S.hints);
}

function renderControls() {
  const btn = (action) => $(`#controls [data-action="${action}"]`);
  const set = (action, label, disabled) => {
    const b = btn(action);
    setText(b, label);
    if (b.disabled !== disabled) b.disabled = disabled;
  };
  if (!S) return;
  const u = undoLeft();
  const h = hintsLeft();
  let canUndo = false;
  if (S.kind === 'ai') canUndo = S.moves.length > (S.child === 'b' ? 1 : 0) || thinking;
  else if (S.kind === 'hunt') canUndo = S.history.length > 0;
  else canUndo = S.moves.length > 0;
  set('undo', u === Infinity ? 'Undo' : `Undo (${u})`, !canUndo || u === 0 || Boolean(S.done && S.kind !== 'ai'));
  set('hint', h === Infinity || h === 0 ? 'Hint' : `Hint (${h})`, h === 0 || !childToMove());
  set('again', S.kind === 'ai' && S.mode === 'friend' ? 'New' : 'Restart', false);
}

function render() {
  if (screen !== 'game' || !S) return;
  renderBoard();
  renderBars();
  renderInfo();
  renderControls();
}

// ---- starting things -------------------------------------------------------------------------------------------

function freshSeed() {
  return hashSeed(Date.now(), Math.random(), store.current().id);
}

function resetTransient() {
  stopAnim(true);
  thinkToken++;
  thinking = false;
  locked = false;
  clearSelection();
  marks = { hint: [], warn: [], danger: [], xs: [] };
  message = null;
  friendNote = '';
  flipped = false;
  lastShown = null;
}

function startFriend(level) {
  const pick = settings.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.color;
  S = {
    kind: 'ai',
    mode: 'friend',
    level,
    friendly: Boolean(settings.friendly),
    handicap: settings.friendly ? store.handicap(level) : 0,
    child: pick,
    fen: START_FEN,
    kingless: false,
    moves: [],
    memory: newMemory(),
    seed: freshSeed(),
    rules: 'chess',
    undos: 0,
    hints: 0,
    wasBehind: false,
    result: null,
    earned: [],
  };
  beginGame();
  friendNote = '';
  message = { text: `${levelInfo(level).name}: “${levelInfo(level).says}”`, kind: 'note' };
  render();
}

function startChallenge(id, round) {
  const def = challengeById(id);
  if (!def) return;
  const seed = freshSeed();
  const spec = def.rounds[round];
  if (def.kind === 'hunt') {
    const puzzle = makeHunt(def, round, seed);
    S = { kind: 'hunt', challenge: id, round, seed, puzzle, hero: puzzle.start, left: puzzle.targets.slice(), moves: 0, history: [], bitten: null, done: false, earned: [] };
  } else if (def.kind === 'protect') {
    const list = [];
    for (let i = 0; list.length < spec.puzzles && i < 20; i++) {
      const p = makeProtect(def, round, seed + i * 101);
      if (p && !list.some((x) => x.fen === p.fen)) list.push(p);
    }
    S = { kind: 'protect', challenge: id, round, seed, list, index: 0, firstTry: 0, tries: 0, moves: [], done: false, earned: [] };
  } else if (def.kind === 'mate') {
    S = { kind: 'mate', challenge: id, round, seed, list: spec.puzzles.map((e) => ({ fen: mateFen(e) })), index: 0, firstTry: 0, tries: 0, moves: [], done: false, earned: [] };
  } else {
    // pawn battle, capture five, mini chess: a game against a friend with its own rules
    const rules = def.kind === 'pawns' ? 'pawns' : spec.captures ? 'captures' : spec.army ? 'army' : 'chess';
    S = {
      kind: 'ai',
      mode: 'challenge',
      challenge: id,
      round,
      level: spec.level,
      friendly: true,
      handicap: 0,
      child: 'w',
      fen: spec.fen === 'start' ? START_FEN : spec.fen,
      kingless: def.kind === 'pawns',
      moves: [],
      memory: newMemory(),
      seed,
      rules,
      goal: spec.captures || 0,
      undos: 0,
      hints: 0,
      wasBehind: false,
      result: null,
      earned: [],
    };
  }
  beginGame();
  message = { text: def.goal, kind: 'note' };
  if (S.kind === 'protect' || S.kind === 'mate') puzzleIntro();
  render();
}

function beginGame() {
  resetTransient();
  loadPosition();
  showScreen('game');
  store.saveSession(S);
  if (S.kind === 'ai' && game.turn !== S.child && !S.result) friendMove();
}

/** Rebuild the board from the saved game or challenge. */
function loadPosition() {
  if (S.kind === 'ai') {
    game = new Chess(S.fen, { kingless: S.kingless });
    for (const uci of S.moves) if (!game.move(uci)) break;
    const h = game.history();
    lastShown = h.length ? h[h.length - 1] : null;
  } else if (S.kind === 'hunt') {
    game = new Chess(huntFen(S.hero, S.puzzle.hero, S.left, S.puzzle.blockers), { kingless: true });
    if (S.bitten) {
      game = new Chess(S.bitten.fen, { kingless: true });
      lastShown = S.bitten.move;
    }
    marks.danger = [];
  } else {
    const p = S.list[S.index];
    game = new Chess(p ? p.fen : START_FEN);
    for (const uci of S.moves) game.move(uci);
    marks.danger = S.kind === 'protect' && p && !S.moves.length ? [p.target] : [];
  }
}

function resume() {
  const saved = store.session();
  if (!saved) return;
  S = saved;
  resetTransient();
  if (S.kind === 'ai') {
    S.earned = S.earned || [];
    if (!S.memory) S.memory = newMemory();
  }
  loadPosition();
  showScreen('game');
  if (S.kind === 'protect' || S.kind === 'mate') puzzleIntro();
  else if (S.kind === 'hunt' && S.bitten) message = { text: 'Oops! That square was guarded.', kind: 'alert', buttons: [['undo', 'Undo', true], ['restart', 'Start again']] };
  render();
  if (S.kind === 'ai' && !S.result && game.turn !== S.child) friendMove();
  else if (S.kind === 'ai' && S.result) showResult();
}

function saveState() {
  if (S) store.saveSession(S);
}

// ---- taps on the board ------------------------------------------------------------------------------------------

function clearSelection() {
  selected = null;
  targets = [];
}

function canSelect(name, piece) {
  if (colorOf(piece) !== childColor()) return false;
  if (S.kind === 'hunt') return name === S.hero;
  return true;
}

async function tapSquare(name) {
  if (isModalOpen() || !childToMove()) return;
  if (anim) stopAnim(true);
  const options = selected ? targets.filter((m) => m.to === name) : [];
  if (options.length) {
    let move = options[0];
    if (options.length > 1) {
      const promo = S.rules === 'pawns' ? 'q' : await choosePromotion(game.turn);
      if (!promo) return;
      move = options.find((m) => m.promotion === promo) || options[0];
    }
    attemptMove(move);
    return;
  }
  const piece = game.get(name);
  if (piece && canSelect(name, piece) && name !== selected) {
    selected = name;
    targets = game.moves({ square: name });
    if (S.kind === 'hunt' && message && message.kind === 'celebrate') message = null;
  } else {
    clearSelection();
  }
  render();
}

function warnThreshold() {
  if (settings.warn === 'off') return Infinity;
  return settings.warn === 'all' ? 100 : 300;
}

async function attemptMove(move) {
  if (S.kind === 'ai' && settings.warn !== 'off') {
    const d = moveDanger(game, move);
    if (d && (d.mateThreat || d.loss >= warnThreshold())) {
      const ok = await warnModal(d);
      if (!ok) {
        marks.warn = [d.square, d.attacker].filter(Boolean);
        message = { text: d.mateThreat ? 'Look for a move that keeps your king safe.' : `Your ${TYPE[d.piece.toLowerCase()]} is in danger there. Try another move!`, kind: 'note' };
        clearSelection();
        render();
        return;
      }
    }
  }
  clearSelection();
  marks.hint = [];
  marks.warn = [];
  marks.xs = [];
  if (S.kind === 'ai') childMoveAI(move);
  else if (S.kind === 'hunt') childMoveHunt(move);
  else if (S.kind === 'protect') childMoveProtect(move);
  else childMoveMate(move);
}

function warnModal(d) {
  let body;
  if (d.mateThreat) body = `<p>If you move there, ${esc(friendName())} can <b>checkmate</b> you next move!</p>`;
  else {
    const attacker = game.get(d.attacker);
    body = `<p>The ${TYPE[attacker.toLowerCase()]} on ${d.attacker} could take your <b>${TYPE[d.piece.toLowerCase()]}</b> on ${d.square}.</p>`;
  }
  return openModal({
    title: 'Careful!',
    body,
    buttons: [
      { label: 'Think again', value: false, primary: true },
      { label: 'Move anyway', value: true },
    ],
  });
}

// ---- games against a friend ---------------------------------------------------------------------------------

function earn(id) {
  if (!store.hasSticker(id) && stickerById(id)) {
    store.giveSticker(id);
    if (S && S.earned) S.earned.push(id);
    return true;
  }
  return false;
}

/** Pieces worth 3+ (or the king) that the piece now on `sq` attacks. */
function forkTargets(sq, color) {
  const parts = game.fen().split(' ');
  parts[1] = color;
  parts[2] = '-';
  parts[3] = '-';
  let g;
  try {
    g = new Chess(parts.join(' '), { kingless: true });
  } catch (e) {
    return [];
  }
  const from = parseSquare(sq);
  return g._pseudoMoves().filter((m) => m.from === from && m.captured && (VALUE[m.captured.toLowerCase()] >= 3 || m.captured.toLowerCase() === 'k'));
}

function celebrate(m) {
  const child = S.child;
  let text = '';
  earn('first-move');
  if (m.flags & FLAG.EN_PASSANT) {
    text = 'En passant! A sneaky pawn capture.';
    earn('en-passant');
    earn('capture');
  } else if (m.captured) {
    text = `Great capture! You took a ${TYPE[m.captured.toLowerCase()]}.`;
    earn('capture');
    if (m.captured.toLowerCase() === 'q') earn('queen');
  }
  if (m.promotion) {
    text = `Hooray! Your pawn became a ${TYPE[m.promotion]}!`;
    earn('promote');
  }
  if (m.flags & (FLAG.KINGSIDE | FLAG.QUEENSIDE)) {
    text = 'You castled. Your king is tucked away safely!';
    earn('castle');
  }
  if (m.san.endsWith('#')) text = 'CHECKMATE!';
  else if (m.san.endsWith('+')) {
    text = text ? `${text} And it’s check!` : 'Check! The king is under attack.';
    earn('check');
  }
  if (!m.san.endsWith('#') && S.rules !== 'pawns') {
    const forks = forkTargets(m.to, child);
    const unique = new Set(forks.map((x) => x.to));
    if (unique.size >= 2) {
      text = `Fork! Your ${TYPE[m.piece.toLowerCase()]} attacks two pieces at once.`;
      earn('fork');
    }
  }
  if (takenBy(child).length >= 5) earn('five-captures');
  if (game.history().filter((x) => colorOf(x.piece) === child).length >= 40) earn('marathon');
  message = text ? { text, kind: 'celebrate' } : null;
}

function aiOutcome() {
  if (S.rules === 'pawns') return pawnBattleOutcome(game);
  const out = game.outcome();
  if (out) return out;
  const friend = other(S.child);
  if (S.rules === 'army') {
    if (onlyKingLeft(game, friend)) return { winner: S.child, reason: 'army' };
    if (onlyKingLeft(game, S.child)) return { winner: friend, reason: 'army' };
  }
  if (S.rules === 'captures' && takenBy(S.child).length >= S.goal) return { winner: S.child, reason: 'captures' };
  return null;
}

function childMoveAI(move) {
  const free = freeCaptures(game).length > 0;
  const played = game.move({ from: move.from, to: move.to, promotion: move.promotion });
  if (!played) return;
  S.moves.push(played.uci);
  S.memory = noteChildMove(S.memory, free, Boolean(played.captured));
  friendNote = '';
  celebrate(played);
  lastShown = played;
  const out = aiOutcome();
  if (out) S.result = out;
  saveState();
  animateMove(played);
  render();
  if (S.result) finishAI();
  else friendMove();
}

async function friendMove() {
  const token = ++thinkToken;
  thinking = true;
  render();
  const started = Date.now();
  const res = await brain.ask({
    kind: 'move',
    fen: S.fen,
    kingless: S.kingless,
    moves: S.moves.slice(),
    level: S.level,
    seed: hashSeed(S.seed, S.moves.length),
    memory: S.memory,
    friendly: S.friendly,
    handicap: S.handicap,
  });
  const wait = MIN_THINK - (Date.now() - started);
  if (wait > 0) await delay(wait);
  if (token !== thinkToken || !S || S.kind !== 'ai') return;
  thinking = false;
  if (!res || !res.move) {
    render();
    return;
  }
  if (anim) stopAnim(true);
  const childLast = game.history()[game.history().length - 1];
  const played = game.move(res.move);
  if (!played) {
    render();
    return;
  }
  S.moves.push(played.uci);
  S.memory = res.memory;
  lastShown = played;
  friendNote = played.captured ? `took your ${TYPE[played.captured.toLowerCase()]}!` : `moved its ${TYPE[played.piece.toLowerCase()]}`;
  if (materialBalance(game, S.child) <= -300) S.wasBehind = true;
  const out = aiOutcome();
  if (out) S.result = out;
  // A big loss the child did not trade for: offer to take the move back.
  const lost = played.captured ? VALUE[played.captured.toLowerCase()] : 0;
  const gained = childLast && childLast.captured ? VALUE[childLast.captured.toLowerCase()] : 0;
  if (!S.result && settings.takebacks && takebacksAllowed() && lost >= 3 && lost > gained) {
    message = {
      text: `Oops! ${friendName()} took your ${TYPE[played.captured.toLowerCase()]}. Take your move back?`,
      kind: 'alert',
      buttons: [
        ['takeback', 'Take back', true],
        ['dismiss', 'No'],
      ],
    };
  } else if (message && message.kind !== 'celebrate') message = null;
  saveState();
  animateMove(played);
  render();
  if (S.result) finishAI();
}

function takebacksAllowed() {
  return S.mode === 'challenge' || S.level <= BEGINNER_MAX;
}

/** Undo to the child's previous turn. */
function undoAI(free) {
  if (!free && undoLeft() === 0) return;
  const wasThinking = thinking;
  thinkToken++;
  thinking = false;
  stopAnim(true);
  const minMoves = S.child === 'b' ? 1 : 0;
  if (!wasThinking && S.moves.length > minMoves && game.turn === S.child) S.moves.pop(); // the friend's reply
  if (S.moves.length > minMoves) S.moves.pop(); // the child's move
  if (!free) S.undos++;
  S.result = null;
  S.done = false;
  message = null;
  friendNote = '';
  marks = { hint: [], warn: [], danger: [], xs: [] };
  clearSelection();
  loadPosition();
  saveState();
  render();
  if (game.turn !== S.child) friendMove();
}

async function hintAI() {
  if (!childToMove() || hintsLeft() === 0) return;
  S.hints++;
  message = { text: 'Looking for a good move…', kind: 'note' };
  render();
  const token = thinkToken;
  const res = await brain.ask({ kind: 'hint', fen: S.fen, kingless: S.kingless, moves: S.moves.slice(), timeMs: 900 });
  if (token !== thinkToken || !S || S.kind !== 'ai' || !res || !res.move) return;
  const piece = game.get(res.move.from);
  marks.hint = [res.move.from, res.move.to];
  message = { text: `Try moving your ${TYPE[piece.toLowerCase()]} from ${res.move.from} to ${res.move.to}.`, kind: 'note' };
  saveState();
  render();
}

function finishAI() {
  const r = S.result;
  const score = r.winner === S.child ? 1 : r.winner ? 0 : 0.5;
  if (S.mode === 'friend' && !S.recorded) {
    S.recorded = true;
    store.recordGame(S.level, score, S.friendly);
    const childMoves = game.history().filter((x) => colorOf(x.piece) === S.child).length;
    if (score === 1) {
      earn(`beat-${S.level}`);
      if (r.reason === 'checkmate') earn('mate');
      if (S.wasBehind) earn('comeback');
      if (!S.undos && !S.hints) earn('solo');
    } else if (score === 0 && childMoves >= 20) earn('brave');
  }
  if (S.mode === 'challenge' && !S.recorded) {
    S.recorded = true;
    const stars = challengeGameStars(score);
    S.stars = stars;
    store.recordChallenge(S.challenge, S.round, stars);
    practiceStickers();
  }
  saveState();
  setTimeout(() => {
    if (S && S.result) showResult();
  }, settings.anim === 'off' ? 300 : 700);
}

function challengeGameStars(score) {
  if (score === 0) return 0;
  if (score === 0.5) return 1;
  if (S.rules === 'pawns') {
    const mine = game.board.filter((p) => p === 'P').length;
    const start = (S.fen.split(' ')[0].match(/P/g) || []).length;
    return mine * 2 >= start ? 3 : 2;
  }
  const lost = takenBy(other(S.child)).reduce((s, p) => s + VALUE[p.toLowerCase()], 0);
  return lost <= 3 ? 3 : lost <= 9 ? 2 : 1;
}

function resultCopy() {
  const r = S.result;
  const friend = friendName();
  const won = r.winner === S.child;
  const lost = r.winner && !won;
  const reason = {
    checkmate: won ? 'Checkmate!' : 'Checkmate.',
    stalemate: 'Stalemate: no legal moves, but no check either.',
    insufficient: 'Not enough pieces left for a checkmate.',
    fifty: 'Fifty moves without a capture or a pawn move.',
    threefold: 'The same position came up three times.',
    resign: won ? `${friend} gave up!` : 'You gave up this one.',
    promoted: won ? 'Your pawn reached the other side!' : `${friend}’s pawn reached the other side.`,
    wiped: won ? 'You captured all the pawns!' : 'All your pawns were captured.',
    stuck: 'Nobody can move!',
    army: won ? 'You captured the whole army!' : `${friend} captured your whole army.`,
    captures: `You captured ${S.goal} pieces!`,
  }[r.reason] || '';
  const title = won ? 'You won!' : lost ? `${friend} won this time` : 'It’s a draw!';
  return { title, reason, won, lost };
}

function stickersHTML(ids) {
  if (!ids || !ids.length) return '';
  return (
    '<p class="new-stickers-label">New stickers!</p><div class="sticker-row">' +
    ids
      .map((id) => stickerById(id))
      .filter(Boolean)
      .map((s) => stickerBadge(s, true))
      .join('') +
    '</div>'
  );
}

function showResult() {
  if (!S || !S.result || isModalOpen()) return;
  const { title, reason, won, lost } = resultCopy();
  const mine = takenBy(S.child).length;
  let body = `<p>${esc(reason)}</p>`;
  if (S.mode === 'friend') {
    body = `<div class="result-face">${avatarSVG(S.level, 'result-avatar')}</div>` + body;
    if (!won && mine) body += `<p>You captured ${mine} ${mine === 1 ? 'piece' : 'pieces'}. Well played!</p>`;
  } else {
    body = `<div class="result-stars">${starsHTML(S.stars || 0)}</div>` + body;
  }
  body += stickersHTML(S.earned);
  const buttons = [];
  if (S.mode === 'friend') {
    const next = store.suggestedLevel();
    if (lost && settings.takebacks && takebacksAllowed() && S.moves.length > 1) buttons.push({ label: 'Take back', value: 'takeback', primary: true });
    buttons.push({ label: 'Play again', value: 'again', primary: !buttons.length });
    if (won && next > S.level) buttons.push({ label: `Next: ${levelInfo(next).name}`, value: 'next', primary: true });
    buttons.push({ label: 'View board', value: null });
    buttons.push({ label: 'Home', value: 'home' });
  } else {
    const def = challengeById(S.challenge);
    if (won && S.round < def.rounds.length - 1) buttons.push({ label: 'Next round', value: 'next', primary: true });
    buttons.push({ label: won ? 'Play again' : 'Try again', value: 'again', primary: !buttons.length });
    if (lost && S.moves.length > 1) buttons.push({ label: 'Take back', value: 'takeback' });
    buttons.push({ label: 'View board', value: null });
    buttons.push({ label: 'Practice', value: 'practice' });
  }
  S.earned = [];
  saveState();
  openModal({ title, body, buttons }).then((v) => {
    if (v === 'takeback') undoAI(true);
    else if (v === 'again') again();
    else if (v === 'next') {
      if (S.mode === 'friend') startFriend(store.suggestedLevel());
      else startChallenge(S.challenge, S.round + 1);
    } else if (v === 'home') goHome();
    else if (v === 'practice') showScreen('practice');
  });
}

// ---- hunts -----------------------------------------------------------------------------------------------------

function childMoveHunt(move) {
  const def = challengeById(S.challenge);
  S.history.push({ hero: S.hero, left: S.left.slice(), moves: S.moves });
  const from = S.hero;
  const hit = S.left.find((t) => t.sq === move.to);
  S.hero = move.to;
  S.moves++;
  if (hit) S.left = S.left.filter((t) => t !== hit);
  const shown = { piece: S.puzzle.hero, from, to: move.to, captured: hit && hit.type ? hit.type : null, flags: 0, san: '' };
  lastShown = shown;
  loadPosition();
  if (hit) message = S.left.length ? { text: hit.type ? `Got it! ${S.left.length} to go.` : `A star! ${S.left.length} to go.`, kind: 'celebrate' } : null;
  else message = null;
  // A guarded piece bites back.
  if (S.puzzle.bite && S.left.length) {
    const fen = game.fen().replace(' w ', ' b ');
    const black = new Chess(fen, { kingless: true });
    const bite = black.moves().find((m) => m.to === S.hero);
    if (bite) {
      const after = black.move(bite.uci);
      after.flags = 0;
      S.bitten = { fen: black.fen().replace(' w ', ' w '), move: after };
      animateMove(shown);
      locked = true;
      saveState();
      setTimeout(() => {
        if (!S || !S.bitten) return;
        locked = false;
        loadPosition();
        animateMove(S.bitten.move);
        message = {
          text: `Oops! The ${TYPE[after.piece.toLowerCase()]} was guarding that square.`,
          kind: 'alert',
          buttons: [
            ['undo', 'Undo', true],
            ['restart', 'Start again'],
          ],
        };
        render();
      }, 900);
      render();
      return;
    }
  }
  saveState();
  animateMove(shown);
  render();
  if (!S.left.length) {
    S.done = true;
    const stars = huntStars(S.moves, S.puzzle.par);
    S.stars = stars;
    store.recordChallenge(S.challenge, S.round, stars);
    practiceStickers();
    saveState();
    setTimeout(() => showChallengeDone(def), 700);
  }
}

function undoHunt() {
  if (!S.history.length) return;
  const prev = S.history.pop();
  S.hero = prev.hero;
  S.left = prev.left;
  S.moves = prev.moves;
  S.bitten = null;
  S.done = false;
  message = null;
  lastShown = null;
  stopAnim(true);
  loadPosition();
  saveState();
  render();
}

function hintHunt() {
  // Show one move that is on a shortest path: try each move, keep one that lowers the fewest-moves count.
  const def = challengeById(S.challenge);
  const hero = S.puzzle.hero;
  let best = null;
  for (const m of game.moves({ square: S.hero })) {
    const left = S.left.filter((t) => t.sq !== m.to);
    if (!left.length) {
      best = m;
      break;
    }
    if (S.puzzle.bite) {
      // Never point at a square a black piece guards.
      const after = new Chess(huntFen(m.to, hero, left, S.puzzle.blockers).replace(' w ', ' b '), { kingless: true });
      if (after.moves().some((x) => x.to === m.to)) continue;
    }
    const n = solveFrom(hero, m.to, left);
    if (n >= 0 && (!best || n < best.n)) best = { from: m.from, to: m.to, n };
  }
  if (!best) return;
  marks.hint = [best.from, best.to];
  message = { text: `Try ${def.hero === 'N' || hero === 'N' ? 'jumping' : 'moving'} to ${best.to}.`, kind: 'note' };
  render();
}

function solveFrom(hero, sq, left) {
  // solveHunt counts squares 0..63 (rank * 8 + file); the game names them ("e4").
  const idx = (name) => (name.charCodeAt(1) - 49) * 8 + (name.charCodeAt(0) - 97);
  const targets = left.map((t) => ({ sq: idx(t.sq), type: t.type }));
  return solveHunt({ hero, start: idx(sq), targets, blockers: S.puzzle.blockers.map(idx), bite: S.puzzle.bite });
}

function showChallengeDone(def) {
  if (!S || !S.done) return;
  let line = '';
  if (S.kind === 'hunt') line = S.moves <= S.puzzle.par ? `${S.moves} moves: the fewest possible!` : `${S.moves} moves. Can you do it in ${S.puzzle.par}?`;
  else line = `Right first time: ${S.firstTry} of ${S.list.length}.`;
  const buttons = [];
  if (S.round < def.rounds.length - 1) buttons.push({ label: 'Next round', value: 'next', primary: true });
  buttons.push({ label: 'Play again', value: 'again', primary: !buttons.length });
  buttons.push({ label: 'Practice', value: 'practice' });
  const body = `<div class="result-stars">${starsHTML(S.stars || 0)}</div><p>${esc(line)}</p>` + stickersHTML(S.earned);
  S.earned = [];
  saveState();
  openModal({ title: S.stars === 3 ? 'Brilliant!' : 'You did it!', body, buttons }).then((v) => {
    if (v === 'next') startChallenge(S.challenge, S.round + 1);
    else if (v === 'again') startChallenge(S.challenge, S.round);
    else if (v === 'practice') showScreen('practice');
  });
}

function practiceStickers() {
  const def = challengeById(S.challenge);
  if (store.challengeStars(def.id).every((s) => s > 0)) earn(`practice-${def.id}`);
  if (store.totalStars() >= 30) earn('stars-30');
  if (store.totalStars() >= 60) earn('stars-60');
}

// ---- protect and checkmate puzzles ----------------------------------------------------------------------------------

function puzzleIntro() {
  const p = S.list[S.index];
  if (!p) return;
  if (S.kind === 'protect') {
    const piece = game.get(p.target);
    message = { text: `Your ${TYPE[piece.toLowerCase()]} is in danger! Move it somewhere safe.`, kind: 'note' };
  } else {
    message = { text: 'Find the move that checkmates the black king.', kind: 'note' };
  }
}

function childMoveProtect(move) {
  const p = S.list[S.index];
  const r = targetSafeAfter(game, move, p.target);
  const played = game.move({ from: move.from, to: move.to, promotion: move.promotion });
  if (!played) return;
  S.moves.push(played.uci);
  lastShown = played;
  marks.danger = [];
  if (r.safe) {
    if (!S.tries) S.firstTry++;
    message = { text: 'Safe! Well spotted.', kind: 'celebrate' };
    animateMove(played);
    render();
    nextPuzzleSoon();
    return;
  }
  S.tries++;
  message = { text: 'Hmm… is it really safe there?', kind: 'note' };
  locked = true;
  animateMove(played);
  render();
  setTimeout(() => {
    if (!S || S.kind !== 'protect') return;
    // Black shows why: it takes the piece.
    const g = new Chess(game.fen());
    const take = g.moves().find((m) => m.to === r.sq);
    if (take) {
      const t = game.move(take.uci);
      S.moves.push(t.uci);
      lastShown = t;
      animateMove(t);
    }
    locked = false;
    message = { text: `Oh no! The ${take ? TYPE[take.piece.toLowerCase()] : 'black piece'} could reach it. Try again!`, kind: 'alert', buttons: [['retry', 'Try again', true]] };
    saveState();
    render();
  }, 1000);
}

function childMoveMate(move) {
  const played = game.move({ from: move.from, to: move.to, promotion: move.promotion });
  if (!played) return;
  S.moves.push(played.uci);
  lastShown = played;
  if (game.isCheckmate()) {
    if (!S.tries) S.firstTry++;
    earn('mate-puzzle');
    message = { text: 'Checkmate! The king has nowhere to go.', kind: 'celebrate' };
    animateMove(played);
    render();
    nextPuzzleSoon();
    return;
  }
  S.tries++;
  message = {
    text: game.inCheck() ? 'Check! But the king can still escape. Try again!' : 'That isn’t check yet. Try again!',
    kind: 'alert',
    buttons: [['retry', 'Try again', true]],
  };
  animateMove(played);
  render();
}

function retryPuzzle() {
  S.moves = [];
  lastShown = null;
  message = null;
  marks = { hint: [], warn: [], danger: [], xs: [] };
  stopAnim(true);
  loadPosition();
  puzzleIntro();
  saveState();
  render();
}

function nextPuzzleSoon() {
  locked = true;
  saveState();
  setTimeout(() => {
    if (!S || (S.kind !== 'protect' && S.kind !== 'mate')) return;
    locked = false;
    S.index++;
    S.tries = 0;
    S.hintLevel = 0; // each puzzle's hints start with the gentle one
    S.moves = [];
    lastShown = null;
    marks = { hint: [], warn: [], danger: [], xs: [] };
    stopAnim(true);
    if (S.index >= S.list.length) {
      S.done = true;
      S.index = S.list.length - 1;
      const n = S.list.length;
      S.stars = S.firstTry >= n ? 3 : S.firstTry >= n - 1 ? 2 : 1;
      store.recordChallenge(S.challenge, S.round, S.stars);
      practiceStickers();
      saveState();
      render();
      showChallengeDone(challengeById(S.challenge));
      return;
    }
    loadPosition();
    puzzleIntro();
    saveState();
    render();
  }, 1500);
}

function hintPuzzle() {
  const p = S.list[S.index];
  if (S.kind === 'protect') {
    marks.xs = Array.from(blackAttacks(game));
    marks.danger = [p.target];
    message = { text: 'The crosses show every square a black piece can reach. Pick a square without one.', kind: 'note' };
  } else {
    S.hintLevel = (S.hintLevel || 0) + 1;
    const mates = [];
    for (const m of game.moves()) {
      game.move(m.uci);
      if (game.isCheckmate()) mates.push(m);
      game.undo();
    }
    if (!mates.length) return;
    const m = mates[0];
    marks.hint = S.hintLevel > 1 ? [m.from, m.to] : [m.from];
    const piece = game.get(m.from);
    message = { text: S.hintLevel > 1 ? `Move your ${TYPE[piece.toLowerCase()]} to ${m.to}.` : `Use your ${TYPE[piece.toLowerCase()]}!`, kind: 'note' };
    if (!S.tries) S.tries = 1; // a hint means it was not quite on your own
  }
  render();
}

// ---- controls -------------------------------------------------------------------------------------------------------

function again() {
  if (!S) return;
  if (S.kind === 'ai' && S.mode === 'friend') startFriend(S.level);
  else startChallenge(S.challenge, S.round);
}

async function confirmNew() {
  if (S.kind === 'ai' && S.mode === 'friend' && !S.result && S.moves.length > 2) {
    const ok = await openModal({
      title: 'Start a new game?',
      body: '<p>This game will be finished.</p>',
      buttons: [
        { label: 'New game', value: true, primary: true },
        { label: 'Keep playing', value: false },
      ],
    });
    if (!ok) return;
  }
  again();
}

function onControl(action) {
  if (isModalOpen() || !S) return;
  if (action === 'undo') {
    if (S.kind === 'ai') undoAI(false);
    else if (S.kind === 'hunt') undoHunt();
    else retryPuzzle();
  } else if (action === 'hint') {
    if (S.kind === 'ai') hintAI();
    else if (S.kind === 'hunt') hintHunt();
    else hintPuzzle();
  } else if (action === 'again') confirmNew();
  else if (action === 'menu') openMenu();
}

function onInfoButton(id) {
  if (id === 'takeback') undoAI(true);
  else if (id === 'dismiss') {
    message = null;
    render();
  } else if (id === 'undo') undoHunt();
  else if (id === 'restart') again();
  else if (id === 'retry') retryPuzzle();
}

// ---- modal ------------------------------------------------------------------------------------------------------------

let modalDone = null;

function isModalOpen() {
  return !$('#modal').hidden;
}

function openModal({ title, body = '', buttons = [], onClick = null }) {
  if (modalDone) closeModal(null);
  const modal = $('#modal');
  setText($('#modal-title'), title);
  $('.modal-body', modal).innerHTML = body;
  $('.modal-buttons', modal).innerHTML = buttons
    .map((b, i) => `<button type="button" data-index="${i}"${b.primary ? ' class="primary"' : ''}>${b.label}</button>`)
    .join('');
  modal.hidden = false;
  return new Promise((resolve) => {
    modalDone = { resolve, buttons, onClick };
  });
}

function closeModal(value) {
  const modal = $('#modal');
  modal.hidden = true;
  $('.modal-body', modal).innerHTML = '';
  const done = modalDone;
  modalDone = null;
  if (done) done.resolve(value);
}

function onModalClick(event) {
  if (!modalDone) return;
  if (event.target === $('#modal')) {
    closeModal(null);
    return;
  }
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.index !== undefined) {
    const spec = modalDone.buttons[Number(button.dataset.index)];
    if (spec.action) {
      spec.action(button);
      return;
    }
    closeModal(spec.value);
    return;
  }
  if (modalDone.onClick) modalDone.onClick(button);
}

function choosePromotion(color) {
  const pieces = ['q', 'r', 'b', 'n'].map((t) => (color === 'w' ? t.toUpperCase() : t));
  return openModal({
    title: 'Your pawn made it! It becomes…',
    body: `<div class="promo">${pieces.map((p) => `<button type="button" data-piece="${p.toLowerCase()}">${pieceSVG(p, '')}</button>`).join('')}</div>`,
    buttons: [{ label: 'Cancel', value: null }],
    onClick: (button) => {
      if (button.dataset.piece) closeModal(button.dataset.piece);
    },
  });
}

// ---- menu and settings ---------------------------------------------------------------------------------------------------

const SETTINGS = [
  { key: 'legal', label: 'Show where a piece can go', options: [[true, 'On'], [false, 'Off']] },
  {
    key: 'warn',
    label: 'Warn before a piece can be taken',
    options: [['all', 'Every piece'], ['big', 'Big pieces'], ['off', 'Off']],
    note: 'Games against friends only. Big pieces: knights, bishops, rooks and the queen.',
  },
  { key: 'takebacks', label: 'Friends offer a take-back after a big loss', options: [[true, 'On'], [false, 'Off']], note: 'Friends 1–6 and practice games.' },
  { key: 'hints', label: 'Hint button', options: [[true, 'On'], [false, 'Off']], note: `Friends 7–10 allow ${LIMIT} hints and ${LIMIT} undos a game.` },
  { key: 'anim', label: 'Moves', options: [['steps', 'Step by step'], ['smooth', 'Slide'], ['off', 'Jump']], note: 'Step by step leaves the least ghosting on e-ink.' },
  { key: 'squares', label: 'Dark squares', options: [['hatch', 'Striped'], ['grey', 'Grey']] },
  { key: 'coords', label: 'Letters and numbers on the board', options: [[true, 'On'], [false, 'Off']] },
];

function settingsHTML() {
  return SETTINGS.map(({ key, label, options, note }) => {
    const buttons = options
      .map(([value, text]) => {
        const on = settings[key] === value;
        return `<button type="button" data-setting="${key}" data-value="${value}" aria-pressed="${on}"${on ? ' class="on"' : ''}>${text}</button>`;
      })
      .join('');
    return `<div class="setting"><span class="setting-label">${label}</span><div class="seg">${buttons}</div>${note ? `<span class="setting-note">${note}</span>` : ''}</div>`;
  }).join('');
}

function applySetting(button) {
  const key = button.dataset.setting;
  const raw = button.dataset.value;
  store.setSetting(key, raw === 'true' ? true : raw === 'false' ? false : raw);
  if (key === 'anim') store.setSetting('animChosen', true);
  settings = store.settings();
  clearSelection();
  render();
}

function openSettings() {
  openModal({
    title: 'Settings',
    body: settingsHTML() + '<div class="menu-actions"><button type="button" data-menu="flash">Clear ghosting</button></div>',
    buttons: [{ label: 'Close', value: null, primary: true }],
    onClick: (button) => {
      if (button.dataset.menu === 'flash') {
        closeModal(null);
        flashScreen();
        return;
      }
      if (!button.dataset.setting) return;
      applySetting(button);
      $('#modal .modal-body').innerHTML = settingsHTML() + '<div class="menu-actions"><button type="button" data-menu="flash">Clear ghosting</button></div>';
    },
  });
}

function menuActions() {
  let html = '<div class="menu-actions">';
  if (S && S.kind === 'ai' && !S.result) html += '<button type="button" data-menu="resign">Give up</button>';
  if (S && S.kind === 'ai') html += '<button type="button" data-menu="flip">Turn board</button>';
  if (S && S.kind === 'ai') html += '<button type="button" data-menu="moves">Moves so far</button>';
  html += '<button type="button" data-menu="flash">Clear ghosting</button>';
  html += '</div>';
  return html;
}

function openMenu() {
  const body = () => menuActions() + '<h3 class="menu-h">Settings</h3>' + settingsHTML();
  openModal({
    title: 'Menu',
    body: body(),
    buttons: [
      { label: 'Home', value: 'home' },
      { label: 'Close', value: null, primary: true },
    ],
    onClick: (button) => {
      const item = button.dataset.menu;
      if (item === 'flash') {
        closeModal(null);
        flashScreen();
      } else if (item === 'flip') {
        closeModal(null);
        flipped = !flipped;
        stopAnim(true);
        render();
      } else if (item === 'moves') {
        showMoves();
      } else if (item === 'resign') {
        closeModal(null);
        giveUp();
      } else if (button.dataset.setting) {
        applySetting(button);
        $('#modal .modal-body').innerHTML = body();
      }
    },
  }).then((v) => {
    if (v === 'home') goHome();
  });
}

function showMoves() {
  const history = game.history();
  let html = '';
  const startBlack = S.fen.split(' ')[1] === 'b';
  history.forEach((m, i) => {
    const ply = i + (startBlack ? 1 : 0);
    if (ply % 2 === 0 || i === 0) html += `<span class="n">${Math.floor(ply / 2) + 1}.${ply % 2 ? '..' : ''}</span>`;
    html += `<span class="m${i === history.length - 1 ? ' cur' : ''}">${m.san}</span> `;
  });
  if (!history.length) html = '<span class="empty">No moves yet.</span>';
  openModal({ title: 'Moves so far', body: `<div class="moves">${html}</div>`, buttons: [{ label: 'Close', value: null, primary: true }] });
}

async function giveUp() {
  const ok = await openModal({
    title: 'Give up?',
    body: `<p>${esc(friendName())} wins this game. You can always try again!</p>`,
    buttons: [
      { label: 'Give up', value: true },
      { label: 'Keep playing', value: false, primary: true },
    ],
  });
  if (!ok) return;
  thinkToken++;
  thinking = false;
  S.result = { winner: other(S.child), reason: 'resign' };
  render();
  finishAI();
}

// Paint the screen black then white so the e-ink panel does a full refresh.
function flashScreen() {
  const flash = $('#flash');
  flash.className = '';
  flash.hidden = false;
  setTimeout(() => {
    flash.className = 'white';
    setTimeout(() => {
      flash.hidden = true;
    }, 250);
  }, 250);
}

// ---- screens ---------------------------------------------------------------------------------------------------------------

function showScreen(name) {
  screen = name;
  if (isModalOpen()) closeModal(null);
  for (const id of ['home', 'practice', 'friends', 'stickers', 'players']) show($('#' + id), id === name);
  show($('#app'), name === 'game');
  if (name === 'home') renderHome();
  if (name === 'practice') renderPractice();
  if (name === 'friends') renderFriends();
  if (name === 'stickers') renderStickers();
  if (name === 'players') renderPlayers();
  if (name === 'game') {
    layout();
    render();
    layout();
  }
  window.scrollTo(0, 0);
}

function goHome() {
  thinkToken++;
  thinking = false;
  stopAnim(true);
  if (S && (S.done || (S.kind === 'ai' && S.result))) store.saveSession(null);
  showScreen('home');
}

function renderHome() {
  setText($('#who-name'), childName());
  setHTML($('#practice-icon'), pieceSVG('N', 'big-piece'));
  setHTML($('#friends-icon'), avatarSVG(store.suggestedLevel(), 'big-avatar'));
  const saved = store.session();
  const live = saved && !saved.done && !(saved.kind === 'ai' && saved.result);
  show($('#resume'), Boolean(live));
  if (live) {
    if (saved.kind === 'ai' && saved.mode === 'friend') {
      setHTML($('#resume-icon'), avatarSVG(saved.level, 'big-avatar'));
      setText($('#resume-sub'), `Your game against ${levelInfo(saved.level).name}`);
    } else {
      const def = challengeById(saved.challenge);
      setHTML($('#resume-icon'), pieceSVG(def.icon, 'big-piece'));
      setText($('#resume-sub'), `${def.title}, round ${saved.round + 1}`);
    }
  }
}

function renderPractice() {
  setHTML($('#practice-total'), `${starSVG('on', 'st')} ${store.totalStars()}`);
  const html = CHALLENGES.map((def, i) => {
    const best = store.challengeStars(def.id);
    const rounds = def.rounds
      .map((_, r) => `<button type="button" class="round" data-challenge="${def.id}" data-round="${r}"><span class="round-n">Round ${r + 1}</span>${starsHTML(best[r] || 0)}</button>`)
      .join('');
    return (
      `<div class="card"><div class="card-top"><span class="card-icon">${pieceSVG(def.icon, 'card-piece')}</span>` +
      `<span class="card-text"><span class="card-title">${i + 1}. ${esc(def.title)}</span><span class="card-sub">${esc(def.learn)}</span></span></div>` +
      `<div class="rounds">${rounds}</div></div>`
    );
  }).join('');
  setHTML($('#challenge-list'), html);
}

function segHTML(name, options, value) {
  return options
    .map(([v, label]) => `<button type="button" data-pick="${name}" data-value="${v}" aria-pressed="${value === v}"${value === v ? ' class="on"' : ''}>${label}</button>`)
    .join('');
}

function renderFriends() {
  setHTML($('#pick-color'), segHTML('color', [['w', 'White'], ['b', 'Black'], ['r', 'Surprise me']], settings.color));
  setHTML($('#pick-friendly'), segHTML('friendly', [[true, 'On'], [false, 'Off']], settings.friendly));
  const next = store.suggestedLevel();
  const html = LEVELS.filter((l) => !l.hidden)
    .map((l) => {
      const r = store.levelRecord(l.level);
      const record = r.played ? `Won ${r.won} · lost ${r.lost}${r.drawn ? ` · drawn ${r.drawn}` : ''}` : 'Not played yet';
      const badge = l.level === next ? '<span class="badge-next">Try me next!</span>' : store.hasSticker(`beat-${l.level}`) ? '<span class="badge-beaten">Beaten</span>' : '';
      return (
        `<button type="button" class="card friend${l.level === next ? ' next' : ''}" data-level="${l.level}">${avatarSVG(l.level, 'card-avatar')}` +
        `<span class="card-text"><span class="card-title">${l.level}. ${esc(l.name)} ${badge}</span><span class="card-sub">${esc(l.blurb)}</span>` +
        `<span class="card-record">${record}</span></span></button>`
      );
    })
    .join('');
  setHTML($('#friend-list'), html);
}

function stickerBadge(s, earned) {
  const art = s.level ? avatarSVG(s.level, 'sticker-art') : s.icon === 'star' ? starSVG('on', 'sticker-art') : pieceSVG(s.icon, 'sticker-art');
  return `<div class="sticker${earned ? '' : ' locked'}"><span class="sticker-face">${earned ? art : '?'}</span><span class="sticker-title">${esc(s.title)}</span><span class="sticker-text">${esc(s.text)}</span></div>`;
}

function renderStickers() {
  const got = store.stickers();
  const n = STICKERS.filter((s) => got[s.id]).length;
  setText($('#stickers-title'), `${childName()}’s stickers: ${n} of ${STICKERS.length}`);
  setHTML($('#sticker-list'), STICKERS.map((s) => stickerBadge(s, Boolean(got[s.id]))).join(''));
}

function renderPlayers() {
  const me = store.current().id;
  const html = store
    .profiles()
    .map(
      (p) =>
        `<div class="player-row"><button type="button" class="${p.id === me ? 'on' : ''}" data-player="${p.id}">${esc(p.name)}${p.id === me ? ' ✓' : ''}</button>` +
        `<button type="button" class="small" data-rename="${p.id}">Rename</button>` +
        (store.profiles().length > 1 ? `<button type="button" class="small" data-remove="${p.id}">Remove</button>` : '') +
        '</div>',
    )
    .join('');
  setHTML($('#player-list'), html);
}

async function askName(title, value) {
  const name = await openModal({
    title,
    body: `<input type="text" class="name-input" maxlength="16" value="${esc(value || '')}" autocomplete="off">`,
    buttons: [
      { label: 'Save', primary: true, action: () => closeModal($('#modal .name-input').value) },
      { label: 'Cancel', value: null },
    ],
  });
  return name;
}

async function onScreenClick(e) {
  const btn = e.target.closest('button');
  if (!btn || isModalOpen()) return;
  const go = btn.dataset.go;
  if (go === 'home') showScreen('home');
  else if (go === 'practice' || go === 'friends' || go === 'stickers' || go === 'players') showScreen(go);
  else if (go === 'settings') openSettings();
  else if (go === 'resume') resume();
  else if (go === 'add-player') {
    setTimeout(() => {
      const input = $('#modal .name-input');
      if (input) input.focus();
    }, 50);
    const name = await askName('New player', '');
    if (name && name.trim()) {
      store.addProfile(name);
      renderPlayers();
    }
  } else if (btn.dataset.player) {
    store.switchTo(btn.dataset.player);
    showScreen('home');
  } else if (btn.dataset.rename) {
    const p = store.profiles().find((x) => x.id === btn.dataset.rename);
    const name = await askName('Rename player', p.name);
    if (name && name.trim()) store.rename(p.id, name);
    renderPlayers();
  } else if (btn.dataset.remove) {
    const p = store.profiles().find((x) => x.id === btn.dataset.remove);
    const ok = await openModal({
      title: `Remove ${p.name}?`,
      body: '<p>Their stars, stickers and games will be deleted.</p>',
      buttons: [
        { label: 'Remove', value: true },
        { label: 'Keep', value: false, primary: true },
      ],
    });
    if (ok) store.removeProfile(p.id);
    renderPlayers();
  } else if (btn.dataset.challenge) {
    startChallenge(btn.dataset.challenge, Number(btn.dataset.round));
  } else if (btn.dataset.level) {
    startFriend(Number(btn.dataset.level));
  } else if (btn.dataset.pick) {
    const raw = btn.dataset.value;
    store.setSetting(btn.dataset.pick, raw === 'true' ? true : raw === 'false' ? false : raw);
    settings = store.settings();
    renderFriends();
  }
}

function onKey(e) {
  if (e.key === 'Escape' && isModalOpen()) closeModal(null);
  if (e.key === 'Enter' && isModalOpen() && document.activeElement && document.activeElement.classList.contains('name-input')) {
    closeModal(document.activeElement.value);
  }
}

// ---- start -------------------------------------------------------------------------------------------------------------------

function init() {
  document.body.insertAdjacentHTML('afterbegin', pieceSprite());
  if (!settings.animChosen) settings.anim = FINE_POINTER ? 'smooth' : 'steps';

  $('#board').addEventListener('click', (e) => {
    const sq = e.target.closest('.sq');
    if (sq) tapSquare(sq.dataset.square);
  });
  $('#controls').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn) onControl(btn.dataset.action);
  });
  $('#info').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || isModalOpen()) return;
    if (btn.id === 'replay') replayLast();
    else if (btn.dataset.info) onInfoButton(btn.dataset.info);
  });
  for (const el of document.querySelectorAll('.screen')) el.addEventListener('click', onScreenClick);
  $('#modal').addEventListener('click', onModalClick);
  document.addEventListener('keydown', onKey);

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      stopAnim(true);
      layout();
    }, 120);
  });
  window.addEventListener('pagehide', saveState);

  brain.warmUp();
  showScreen('home');

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
