// Practice challenges: small boards with one idea each, built for a five-year-old first.
// Each challenge has three rounds that get a little harder. Positions for the hunts and the
// "Protect" puzzles are made fresh each time (seeded), and checked so every one can be solved;
// the hunts also know the fewest moves needed, which sets the stars.

import { Chess, squareName, parseSquare } from './engine.js';
import { makeRng } from './ai.js';

export const CHALLENGES = [
  {
    id: 'king',
    kind: 'hunt',
    title: 'King Steps',
    learn: 'The king takes one step at a time, any way.',
    goal: 'Walk the king to every star.',
    hero: 'K',
    icon: 'K',
    rounds: [
      { stars: 3, blockers: 0, near: 3 },
      { stars: 4, blockers: 3, near: 4 },
      { stars: 5, blockers: 6 },
    ],
  },
  {
    id: 'rook',
    kind: 'hunt',
    title: 'Rook Roads',
    learn: 'The rook zooms along straight lines, as far as it likes.',
    goal: 'Drive the rook to every star.',
    hero: 'R',
    icon: 'R',
    rounds: [
      { stars: 3, blockers: 0 },
      { stars: 4, blockers: 4 },
      { stars: 5, blockers: 8 },
    ],
  },
  {
    id: 'bishop',
    kind: 'hunt',
    title: 'Bishop Slides',
    learn: 'The bishop slides on diagonals and stays on its own colour.',
    goal: 'Slide the bishop to every star.',
    hero: 'B',
    icon: 'B',
    rounds: [
      { stars: 3, blockers: 0 },
      { stars: 4, blockers: 3 },
      { stars: 5, blockers: 6 },
    ],
  },
  {
    id: 'queen',
    kind: 'hunt',
    title: 'Queen Quest',
    learn: 'The queen moves like a rook and a bishop together.',
    goal: 'Fly the queen to every star.',
    hero: 'Q',
    icon: 'Q',
    rounds: [
      { stars: 4, blockers: 0 },
      { stars: 5, blockers: 5 },
      { stars: 6, blockers: 9 },
    ],
  },
  {
    id: 'knight',
    kind: 'hunt',
    title: 'Knight Adventure',
    learn: 'The knight jumps in an L: two squares, then one to the side. It can jump over pieces!',
    goal: 'Jump the knight to every star.',
    hero: 'N',
    icon: 'N',
    rounds: [
      { stars: 2, blockers: 0, maxPar: 3 },
      { stars: 3, blockers: 0, maxPar: 6 },
      { stars: 4, blockers: 5, maxPar: 9 },
    ],
  },
  {
    id: 'pawns',
    kind: 'pawns',
    title: 'Pawn Battle',
    learn: 'Pawns march forward and take diagonally. On the first move they may take two steps.',
    goal: 'Get a pawn to the other side first!',
    icon: 'P',
    rounds: [
      { fen: '8/2p1p1p1/8/8/8/8/1P1P1P2/8 w - - 0 1', level: 1 },
      { fen: '8/1pp1pp1p/8/8/8/8/P1PP1PP1/8 w - - 0 1', level: 2 },
      { fen: '8/pppppppp/8/8/8/8/PPPPPPPP/8 w - - 0 1', level: 3 },
    ],
  },
  {
    id: 'treasure',
    kind: 'hunt',
    title: 'Treasure Hunt',
    learn: 'Land on a piece to capture it.',
    goal: 'Capture every black piece.',
    icon: 'q',
    rounds: [
      { hero: 'R', targets: 'ppp', blockers: 0 },
      { hero: 'Q', targets: 'pnbr', blockers: 0 },
      { hero: 'N', targets: 'pbnr', blockers: 0, maxPar: 10 },
    ],
  },
  {
    id: 'guards',
    kind: 'hunt',
    bite: true,
    title: 'Sneaky Guards',
    learn: 'A guarded piece bites back! Take the unguarded ones first.',
    goal: 'Capture them all, but never land where a black piece can take you.',
    icon: 'n',
    rounds: [
      { hero: 'R', targets: 'pnb', blockers: 0 },
      { hero: 'Q', targets: 'pnbr', blockers: 0 },
      { hero: 'Q', targets: 'pnbn', blockers: 2 },
    ],
  },
  {
    id: 'protect',
    kind: 'protect',
    title: 'Protect the Queen',
    learn: 'Look out! If a black piece can reach your piece, it can take it.',
    goal: 'Move your piece to a square no black piece can reach.',
    icon: 'Q',
    rounds: [
      { puzzles: 4, attackers: 1, extras: 0, target: 'q' },
      { puzzles: 4, attackers: 2, extras: 1, target: 'q' },
      { puzzles: 4, attackers: 3, extras: 2, target: 'rnb' },
    ],
  },
  {
    id: 'capture5',
    kind: 'game',
    title: 'Capture Five',
    learn: 'Attack! Find pieces you can take.',
    goal: 'Capture pieces to win.',
    icon: 'b',
    rounds: [
      { fen: 'start', captures: 3, level: 0 },
      { fen: 'start', captures: 5, level: 1 },
      { fen: 'start', captures: 8, level: 2 },
    ],
  },
  {
    id: 'mate',
    kind: 'mate',
    title: 'Checkmate in One',
    learn: 'Checkmate: the king is attacked and has no way out.',
    goal: 'Find the move that checkmates the black king.',
    icon: 'k',
    rounds: [
      { puzzles: ['7k/Q7/6K1/8/8/8/8/8 w - - 0 1', 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', '7k/8/6K1/8/8/8/8/R7 w - - 0 1', '7k/8/6PK/8/8/8/8/Q7 w - - 0 1'] },
      {
        puzzles: [
          '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
          '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1',
          '2k5/7R/8/8/8/8/8/R5K1 w - - 0 1',
          '7k/8/5N2/8/8/8/8/6RK w - - 0 1',
          '6k1/5p1p/6p1/8/8/2B5/8/3Q2K1 w - - 0 1',
        ],
      },
      {
        puzzles: [
          'moves: e4 f6 d4 g5',
          'moves: e4 e5 Qh5 Nc6 Bc4 Nf6',
          '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
          '3r2k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1',
          'moves: e4 e5 Nf3 d6 Bc4 Nc6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1 Bxf7+ Ke7',
        ],
      },
    ],
  },
  {
    id: 'mini',
    kind: 'game',
    title: 'Mini Chess',
    learn: 'A real game with fewer pieces. Win by checkmate or by taking every piece but the king.',
    goal: 'Checkmate, or capture the whole army!',
    icon: 'r',
    rounds: [
      { fen: '4k2r/3ppp2/8/8/8/8/3PPP2/4K2R w - - 0 1', level: 1, army: true },
      { fen: '3qk1n1/2pppp2/8/8/8/8/2PPPP2/3QK1N1 w - - 0 1', level: 2, army: true },
      { fen: '2bqk1nr/1ppppp2/8/8/8/8/1PPPPP2/2BQK1NR w - - 0 1', level: 3, army: true },
    ],
  },
];

export function challengeById(id) {
  return CHALLENGES.find((c) => c.id === id) || null;
}

/** Stars for a hunt: three for the fewest moves, two if close, one for finishing. */
export function huntStars(moves, par) {
  if (moves <= par) return 3;
  if (moves <= par + 2) return 2;
  return 1;
}

// ---- hunts -----------------------------------------------------------------------------------
// Squares here are 0..63 (rank * 8 + file); the board shown is built from them as a FEN.

const STEPS = {
  K: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],
  N: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]],
};
const RAYS = {
  R: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  B: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
};
RAYS.Q = RAYS.R.concat(RAYS.B);

const fr = (sq) => [sq & 7, sq >> 3];
const at = (f, r) => (f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f);
const name64 = (sq) => 'abcdefgh'[sq & 7] + ((sq >> 3) + 1);
const shade = (sq) => ((sq & 7) + (sq >> 3)) % 2;

/** Squares a piece on `from` reaches: `solid` squares stop it and cannot be entered, `prey` stop it but can be taken. */
function reach(type, from, solid, prey) {
  const [f, r] = fr(from);
  const out = [];
  const t = type.toUpperCase();
  if (STEPS[t]) {
    for (const [df, dr] of STEPS[t]) {
      const to = at(f + df, r + dr);
      if (to >= 0 && !solid.has(to)) out.push(to);
    }
    return out;
  }
  for (const [df, dr] of RAYS[t]) {
    for (let k = 1; k < 8; k++) {
      const to = at(f + df * k, r + dr * k);
      if (to < 0 || solid.has(to)) break;
      out.push(to);
      if (prey.has(to)) break;
    }
  }
  return out;
}

/** Squares a black piece attacks; `occupied` blocks its lines. */
function attacksOf(type, from, occupied) {
  if (type === 'p') {
    const [f, r] = fr(from);
    return [at(f - 1, r - 1), at(f + 1, r - 1)].filter((s) => s >= 0);
  }
  return reach(type, from, new Set(), occupied);
}

function attackedBy(blacks, mask, occupied) {
  const hit = new Set();
  blacks.forEach((b, i) => {
    if (!(mask & (1 << i))) return;
    for (const s of attacksOf(b.type, b.sq, occupied)) hit.add(s);
  });
  return hit;
}

/**
 * Fewest moves to collect every target, or -1 if it cannot be done.
 * targets: [{ sq, type? }] — stars have no type and do not block; pieces block and are captured.
 */
export function solveHunt({ hero, start, targets, blockers, bite }) {
  const n = targets.length;
  const full = (1 << n) - 1;
  const solid = new Set(blockers);
  const pieces = targets.map((t, i) => ({ type: t.type, sq: t.sq, i })).filter((t) => t.type);
  const seen = new Map();
  const key = (sq, mask) => mask * 64 + sq;
  let frontier = [{ sq: start, mask: full }];
  seen.set(key(start, full), 0);
  for (let depth = 0; depth < 40 && frontier.length; depth++) {
    const next = [];
    for (const { sq, mask } of frontier) {
      const prey = new Set(pieces.filter((p) => mask & (1 << p.i)).map((p) => p.sq));
      for (const to of reach(hero, sq, solid, prey)) {
        let m = mask;
        targets.forEach((t, i) => {
          if (m & (1 << i) && t.sq === to) m &= ~(1 << i);
        });
        if (bite) {
          const occupied = new Set(blockers);
          occupied.add(to);
          pieces.forEach((p) => {
            if (m & (1 << p.i)) occupied.add(p.sq);
          });
          const alive = pieces.filter((p) => m & (1 << p.i));
          if (attackedBy(alive, (1 << alive.length) - 1, occupied).has(to)) continue;
        }
        if (m === 0) return depth + 1;
        const k = key(to, m);
        if (!seen.has(k)) {
          seen.set(k, depth + 1);
          next.push({ sq: to, mask: m });
        }
      }
    }
    frontier = next;
  }
  return -1;
}

function shuffled(list, rng) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

function chebyshev(a, b) {
  const [fa, ra] = fr(a);
  const [fb, rb] = fr(b);
  return Math.max(Math.abs(fa - fb), Math.abs(ra - rb));
}

/** A fresh hunt for round `round` (0-based) of challenge `def`. */
export function makeHunt(def, round, seed) {
  const spec = def.rounds[round];
  const made = huntFrom(def, spec, round, seed);
  if (made) return made;
  // Should not happen with the rounds above; if it does, a lighter version of the round.
  const lighter = Object.assign({}, spec, { blockers: 0, maxPar: 30 });
  if (lighter.targets) lighter.targets = lighter.targets.slice(0, -1);
  else lighter.stars = Math.max(2, lighter.stars - 1);
  return huntFrom(def, lighter, round, seed + 1);
}

function huntFrom(def, spec, round, seed) {
  const rng = makeRng(seed);
  const hero = spec.hero || def.hero;
  const bite = Boolean(def.bite);
  const targetTypes = spec.targets || null;
  const count = targetTypes ? targetTypes.length : spec.stars;
  let fallback = null;
  for (let attempt = 0; attempt < 4000; attempt++) {
    const squares = shuffled([...Array(64).keys()], rng);
    const start = squares.pop();
    const blockers = [];
    const targets = [];
    for (const sq of squares) {
      if (targets.length < count) {
        const type = targetTypes ? targetTypes[targets.length] : null;
        if (hero === 'B' && shade(sq) !== shade(start)) continue;
        if (type === 'p' && ((sq >> 3) === 0 || (sq >> 3) === 7)) continue;
        if (spec.near && chebyshev(sq, start) > spec.near) continue;
        targets.push({ sq, type });
      } else if (blockers.length < spec.blockers) {
        if ((sq >> 3) === 0 || (sq >> 3) === 7) continue; // blockers are pawns
        blockers.push(sq);
      } else break;
    }
    if (targets.length < count || blockers.length < spec.blockers) continue;
    if (bite) {
      const pieces = targets.map((t) => ({ type: t.type, sq: t.sq }));
      const occupied = new Set(blockers.concat([start], pieces.map((p) => p.sq)));
      const all = (1 << pieces.length) - 1;
      const hits = attackedBy(pieces, all, occupied);
      if (hits.has(start)) continue;
      // The lesson needs at least one piece that is guarded at the start.
      if (!pieces.some((p) => hits.has(p.sq))) continue;
    }
    const par = solveHunt({ hero, start, targets, blockers, bite });
    if (par < 0) continue;
    // Not trivially one move per target on every try, and not a marathon for small children.
    const maxPar = spec.maxPar || count * 2 + (hero === 'K' ? 2 : 0);
    if (par > maxPar) continue;
    const puzzle = { hero, start: name64(start), targets: targets.map((t) => ({ sq: name64(t.sq), type: t.type })), blockers: blockers.map(name64), par, bite };
    if (round === 0 || par > count || hero === 'N' || hero === 'K') return finishHunt(puzzle);
    if (!fallback) fallback = puzzle;
  }
  return fallback ? finishHunt(fallback) : null;
}

function finishHunt(p) {
  p.fen = huntFen(p.start, p.hero, p.targets, p.blockers);
  return p;
}

/** The FEN for a hunt with the hero on `heroSq` and the `left` targets still on the board. */
export function huntFen(heroSq, hero, left, blockers) {
  const board = {};
  for (const b of blockers) board[b] = 'P';
  for (const t of left) if (t.type) board[t.sq] = t.type;
  board[heroSq] = hero;
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = board['abcdefgh'[f] + (r + 1)];
      if (p) {
        if (empty) row += empty;
        row += p;
        empty = 0;
      } else empty++;
    }
    rows.push(row + (empty || ''));
  }
  return rows.join('/') + ' w - - 0 1';
}

// ---- protect -----------------------------------------------------------------------------------

/** Squares (names) black attacks in the position. */
export function blackAttacks(game) {
  const hit = new Set();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = r * 16 + f;
      if (game.isAttacked(sq, 'b')) hit.add(squareName(sq));
    }
  }
  return hit;
}

/** Whether `game` (white to move, as a puzzle) has its target piece on `sq` safe after the move. */
export function targetSafeAfter(game, move, targetSq) {
  const g = new Chess(game.fen());
  const played = g.move(move);
  if (!played) return { legal: false };
  const sq = played.from === targetSq ? played.to : targetSq;
  const piece = g.get(sq);
  const safe = Boolean(piece) && piece === piece.toUpperCase() && !g.isAttacked(parseSquare(sq), 'b');
  return { legal: true, safe, sq };
}

function protectCandidate(spec, rng) {
  const squares = shuffled([...Array(64).keys()], rng);
  const take = (ok) => {
    const i = squares.findIndex(ok);
    return i < 0 ? -1 : squares.splice(i, 1)[0];
  };
  const board = {};
  const notEdgeRank = (s) => (s >> 3) !== 0 && (s >> 3) !== 7;
  const wk = take(() => true);
  const bk = take((s) => chebyshev(s, wk) > 1);
  board[wk] = 'K';
  board[bk] = 'k';
  const targetType = spec.target.length === 1 ? spec.target : spec.target[Math.floor(rng() * spec.target.length)];
  const tq = take(() => true);
  board[tq] = targetType.toUpperCase();
  for (let i = 0; i < spec.extras; i++) {
    const s = take(notEdgeRank);
    board[s] = 'P';
  }
  const pool = 'pnbr'.split('').filter((t) => t !== targetType);
  for (let i = 0; i < spec.attackers; i++) {
    const type = pool[Math.floor(rng() * pool.length)];
    const s = take(type === 'p' ? notEdgeRank : () => true);
    board[s] = type;
  }
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = board[r * 8 + f];
      if (p) {
        if (empty) row += empty;
        row += p;
        empty = 0;
      } else empty++;
    }
    rows.push(row + (empty || ''));
  }
  return { fen: rows.join('/') + ' w - - 0 1', target: name64(tq) };
}

/** One "save your piece" puzzle: { fen, target } with the target attacked and a real choice to make. */
export function makeProtect(def, round, seed) {
  const spec = def.rounds[round];
  const rng = makeRng(seed);
  for (let attempt = 0; attempt < 5000; attempt++) {
    const c = protectCandidate(spec, rng);
    let g;
    try {
      g = new Chess(c.fen);
    } catch (e) {
      continue;
    }
    if (g.inCheck()) continue; // white not in check
    g.turn = 'b';
    const blackInCheck = g.inCheck();
    g.turn = 'w';
    if (blackInCheck) continue;
    const tsq = parseSquare(c.target);
    if (!g.isAttacked(tsq, 'b')) continue;
    // The target must be really in danger: not "defended against a dearer attacker".
    const moves = g.moves();
    let safe = 0;
    let unsafeTarget = 0;
    let targetMoves = 0;
    for (const m of moves) {
      const r = targetSafeAfter(g, m, c.target);
      if (r.safe) safe++;
      if (m.from === c.target) {
        targetMoves++;
        if (!r.safe) unsafeTarget++;
      }
    }
    if (safe < 2 || unsafeTarget < 2 || targetMoves < 4) continue;
    // Keep it about the target: every way out should still leave it able to move somewhere.
    return { fen: c.fen, target: c.target, safeMoves: safe };
  }
  return null;
}

// ---- checkmate in one ----------------------------------------------------------------------------

/** The puzzle's FEN: written out, or played from the start ("moves: e4 e5 …"). */
export function mateFen(entry) {
  if (!entry.startsWith('moves:')) return entry;
  const g = new Chess();
  for (const san of entry.slice(6).trim().split(/\s+/)) {
    if (!g.move(san)) throw new Error(`Bad puzzle move ${san}`);
  }
  return g.fen();
}

/** Every mating move in the position, as UCI. */
export function matingMoves(fen) {
  const g = new Chess(fen);
  return g
    .moves()
    .filter((m) => {
      g.move(m.uci);
      const mate = g.isCheckmate();
      g.undo();
      return mate;
    })
    .map((m) => m.uci);
}

// ---- pawn battle ---------------------------------------------------------------------------------------

/** Pawn Battle result after a move: { winner: 'w' | 'b' | null, reason } or null while it goes on. */
export function pawnBattleOutcome(game) {
  for (let f = 0; f < 8; f++) {
    if (game.board[7 * 16 + f] && game.board[7 * 16 + f] < 'a') return { winner: 'w', reason: 'promoted' };
    if (game.board[f] && game.board[f] >= 'a') return { winner: 'b', reason: 'promoted' };
  }
  if (game.moves().length) return null;
  let w = 0;
  let b = 0;
  for (const p of game.board) {
    if (p === 'P') w++;
    if (p === 'p') b++;
  }
  if (!w) return { winner: 'b', reason: 'wiped' };
  if (!b) return { winner: 'w', reason: 'wiped' };
  if (w === b) return { winner: null, reason: 'stuck' };
  return { winner: w > b ? 'w' : 'b', reason: 'stuck' };
}

/** "Capture the army" games: true when `color` has nothing left but the king. */
export function onlyKingLeft(game, color) {
  for (const p of game.board) {
    if (!p) continue;
    const mine = color === 'w' ? p < 'a' : p >= 'a';
    if (mine && p.toLowerCase() !== 'k') return false;
  }
  return true;
}
