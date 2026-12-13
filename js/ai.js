// The computer friends' brains.
//
// Levels 1–6 ("heuristic"): look at every legal move one ply deep, but only *notice* captures,
// threats, checks and mates with the chances set in levels.js, add noise, and make deliberate,
// believable mistakes (leave a piece to be taken, miss a capture, waste a move, forget to defend).
// A budget over the last ten moves caps captures and checks and makes sure pieces get offered, so
// an unlucky streak cannot wipe out a five-year-old's army.
//
// Levels 7–8 ("search"): score every move with a shallow alpha-beta search plus quiescence, then
// pick with noise and the odd near-miss. Levels 9–10 ("best"): iterative deepening with a time limit.
//
// Everything is plain data in and out (memory is JSON) so it runs the same in a Web Worker, on the
// main thread and in Node tests. Randomness is seeded, so a game can be replayed exactly.

import { Chess, squareName } from './engine.js';
import { LEVELS } from './levels.js';

export const VALUE = { p: 100, n: 300, b: 315, r: 500, q: 900, k: 0 };
const PV = { P: 100, N: 300, B: 315, R: 500, Q: 900, K: 0, p: 100, n: 300, b: 315, r: 500, q: 900, k: 0 };
const KING_ATTACKER = 10000;
export const MATE = 100000;
const INF = 1000000;

const KNIGHT = [33, 31, 18, 14, -33, -31, -18, -14];
const KING = [1, -1, 16, -16, 15, 17, -15, -17];
const DIAGONAL = [15, 17, -15, -17];
const STRAIGHT = [1, -1, 16, -16];

const other = (c) => (c === 'w' ? 'b' : 'w');
const colorOf = (p) => (p < 'a' ? 'w' : 'b');
const typeOf = (p) => p.toLowerCase();
const off = (sq) => (sq & 0x88) !== 0;

// ---- randomness ---------------------------------------------------------------------------

/** Small seeded generator (mulberry32): returns a function giving floats in [0, 1). */
export function makeRng(seed) {
  let a = seed >>> 0 || 0x9e3779b9;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A 32-bit seed from any mix of strings and numbers. */
export function hashSeed() {
  let h = 2166136261;
  const text = Array.prototype.join.call(arguments, '|');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function gaussian(rng) {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

function pickOne(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

function weighted(pairs, rng) {
  const total = pairs.reduce((s, p) => s + p[1], 0);
  if (total <= 0) return null;
  let r = rng() * total;
  for (const [key, w] of pairs) {
    r -= w;
    if (r < 0) return key;
  }
  return pairs[pairs.length - 1][0];
}

// ---- evaluation -----------------------------------------------------------------------------
// Piece-square tables from the "Simplified Evaluation Function" (White's view, a8 first).

const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  e: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
};

// PSQ[letter][0x88 square] = material + placement, from that piece's own side. 'E'/'e' are the
// kings' endgame tables.
const PSQ = {};
(function buildTables() {
  for (const t of 'pnbrqke') {
    const white = new Array(128).fill(0);
    const black = new Array(128).fill(0);
    const base = t === 'e' ? 0 : VALUE[t];
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        white[r * 16 + f] = base + PST[t][(7 - r) * 8 + f];
        black[r * 16 + f] = base + PST[t][r * 8 + f];
      }
    }
    PSQ[t.toUpperCase()] = white;
    PSQ[t] = black;
  }
})();

const centreDistance = (sq) => Math.max(3 - (sq >> 4), (sq >> 4) - 4, 0) + Math.max(3 - (sq & 7), (sq & 7) - 4, 0);
const kingDistance = (a, b) => Math.max(Math.abs((a >> 4) - (b >> 4)), Math.abs((a & 7) - (b & 7)));

/** Static score in centipawns for the side to move. */
export function evaluate(game) {
  const b = game.board;
  let white = 0;
  let black = 0;
  let nonPawn = 0;
  let wk = -1;
  let bk = -1;
  for (let sq = 0; sq < 120; sq++) {
    if (sq & 0x88) {
      sq += 7;
      continue;
    }
    const p = b[sq];
    if (!p) continue;
    if (p === 'K') wk = sq;
    else if (p === 'k') bk = sq;
    else {
      if (p < 'a') white += PSQ[p][sq];
      else black += PSQ[p][sq];
      if (p !== 'P' && p !== 'p') nonPawn += PV[p];
    }
  }
  const end = nonPawn <= 1300;
  if (wk >= 0) white += end ? PSQ.E[wk] : PSQ.K[wk];
  if (bk >= 0) black += end ? PSQ.e[bk] : PSQ.k[bk];
  // Winning endgames: drive the lone king to the edge and walk your own king over, so a strong
  // friend actually finishes the game instead of wandering.
  if (end && wk >= 0 && bk >= 0 && Math.abs(white - black) > 350) {
    const winnerK = white > black ? wk : bk;
    const loserK = white > black ? bk : wk;
    const push = centreDistance(loserK) * 12 + (7 - kingDistance(winnerK, loserK)) * 5;
    if (white > black) white += push;
    else black += push;
  }
  const score = white - black;
  return game.turn === 'w' ? score : -score;
}

/** Material of `color` minus the other side's, in centipawns (kings not counted). */
export function materialBalance(game, color) {
  let s = 0;
  const b = game.board;
  for (let sq = 0; sq < 120; sq++) {
    if (sq & 0x88) {
      sq += 7;
      continue;
    }
    const p = b[sq];
    if (p) s += (colorOf(p) === color ? 1 : -1) * PV[p];
  }
  return s;
}

function countPieces(game, color, type) {
  let n = 0;
  const letter = color === 'w' ? type.toUpperCase() : type;
  for (const p of game.board) if (p === letter) n++;
  return n;
}

// ---- threats ---------------------------------------------------------------------------------

/** The cheapest piece of colour `by` attacking `sq`: { value, sq }, or null if none. */
function leastAttacker(b, sq, by) {
  if (by === 'w') {
    if (!off(sq - 15) && b[sq - 15] === 'P') return { value: 100, sq: sq - 15 };
    if (!off(sq - 17) && b[sq - 17] === 'P') return { value: 100, sq: sq - 17 };
  } else {
    if (!off(sq + 15) && b[sq + 15] === 'p') return { value: 100, sq: sq + 15 };
    if (!off(sq + 17) && b[sq + 17] === 'p') return { value: 100, sq: sq + 17 };
  }
  const n = by === 'w' ? 'N' : 'n';
  for (const d of KNIGHT) if (!off(sq + d) && b[sq + d] === n) return { value: 300, sq: sq + d };
  let best = null;
  const consider = (value, at) => {
    if (!best || value < best.value) best = { value, sq: at };
  };
  const [bishop, rook, queen, king] = by === 'w' ? ['B', 'R', 'Q', 'K'] : ['b', 'r', 'q', 'k'];
  for (const d of DIAGONAL) {
    for (let t = sq + d; !off(t); t += d) {
      const p = b[t];
      if (p) {
        if (p === bishop) consider(315, t);
        else if (p === queen) consider(900, t);
        break;
      }
    }
  }
  for (const d of STRAIGHT) {
    for (let t = sq + d; !off(t); t += d) {
      const p = b[t];
      if (p) {
        if (p === rook) consider(500, t);
        else if (p === queen) consider(900, t);
        break;
      }
    }
  }
  if (!best) for (const d of KING) if (!off(sq + d) && b[sq + d] === king) return { value: KING_ATTACKER, sq: sq + d };
  return best;
}

/** What `color` stands to lose on `sq` if the other side captures there first (rough exchange). */
function hangLoss(game, sq, color) {
  const p = game.board[sq];
  if (!p || colorOf(p) !== color || typeOf(p) === 'k') return 0;
  const att = leastAttacker(game.board, sq, other(color));
  if (!att) return 0;
  const v = PV[p];
  if (!game.isAttacked(sq, color)) return v;
  return att.value < v ? v - att.value : 0;
}

/** The worst loss `color` faces right now: { loss, sq } (sq -1 when nothing hangs). */
export function riskFor(game, color) {
  let worst = { loss: 0, sq: -1 };
  const b = game.board;
  for (let sq = 0; sq < 120; sq++) {
    if (sq & 0x88) {
      sq += 7;
      continue;
    }
    const p = b[sq];
    if (!p || colorOf(p) !== color) continue;
    const loss = hangLoss(game, sq, color);
    if (loss > worst.loss) worst = { loss, sq };
  }
  return worst;
}

/** Whether the side to move has a mate in one. */
function hasMateInOne(game) {
  for (const r of game._legalMoves()) {
    const u = game._make(r);
    const mate = game.kingAttacked(game.turn) && !game._hasLegalMove();
    game._unmake(u);
    if (mate) return true;
  }
  return false;
}

function allowsMate(game, m) {
  const u = game._make(m);
  const mate = hasMateInOne(game);
  game._unmake(u);
  return mate;
}

function pstDelta(m) {
  const letter = m.piece;
  return PSQ[letter][m.to] - PSQ[letter][m.from];
}

/** Captures the side to move can make that win material: [{ from, to, piece, captured, gain }]. */
export function freeCaptures(game) {
  const us = game.turn;
  const them = other(us);
  const out = [];
  for (const m of game._legalMoves()) {
    if (!m.captured) continue;
    const v = PV[m.captured];
    const defended = game.isAttacked(m.to, them);
    const gain = defended ? v - PV[m.piece] : v;
    if (gain > 0 || (!defended && v > 0)) out.push({ from: squareName(m.from), to: squareName(m.to), piece: m.piece, captured: m.captured, gain });
  }
  return out.sort((a, b) => b.gain - a.gain);
}

/**
 * What a move by the side to move puts in danger, for the "Careful!" warning:
 * { loss, square, piece, attacker, mateThreat } — the worst new loss after the move.
 */
export function moveDanger(game, move) {
  const us = game.turn;
  const from = typeof move.from === 'string' ? move.from : squareName(move.from);
  const to = typeof move.to === 'string' ? move.to : squareName(move.to);
  const m = game._legalMoves().find((x) => squareName(x.from) === from && squareName(x.to) === to && (!x.promotion || x.promotion === (move.promotion || 'q')));
  if (!m) return null;
  const before = riskFor(game, us);
  const u = game._make(m);
  const after = riskFor(game, us);
  let attacker = null;
  if (after.sq >= 0) {
    const att = leastAttacker(game.board, after.sq, other(us));
    if (att) attacker = squareName(att.sq);
  }
  const mateThreat = hasMateInOne(game);
  const piece = after.sq >= 0 ? game.board[after.sq] : null;
  game._unmake(u);
  const worse = after.loss > before.loss || (after.sq !== before.sq && after.loss > 0);
  return {
    loss: worse ? after.loss : 0,
    square: worse && after.sq >= 0 ? squareName(after.sq) : null,
    piece: worse ? piece : null,
    attacker: worse ? attacker : null,
    mateThreat,
  };
}

// ---- search ----------------------------------------------------------------------------------

function orderScore(m, killers) {
  if (m.captured) return 100000 + PV[m.captured] * 10 - PV[m.piece] / 10;
  if (m.promotion) return 90000 + VALUE[m.promotion];
  if (killers) {
    for (const k of killers) if (k && k.from === m.from && k.to === m.to) return 80000;
  }
  return pstDelta(m);
}

function ordered(moves, killers) {
  for (const m of moves) m.order = orderScore(m, killers);
  return moves.sort((a, b) => b.order - a.order);
}

function checkTime(ctx) {
  if ((++ctx.nodes & 1023) === 0 && ctx.deadline && Date.now() > ctx.deadline) ctx.stop = true;
}

function quiesce(game, alpha, beta, ctx, qdepth) {
  checkTime(ctx);
  const stand = evaluate(game);
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  if (qdepth >= 8) return alpha;
  const us = game.turn;
  const moves = game._pseudoMoves().filter((m) => m.captured || m.promotion === 'q');
  ordered(moves, null);
  for (const m of moves) {
    if (m.captured && !m.promotion && stand + PV[m.captured] + 200 < alpha) continue; // hopeless
    const u = game._make(m);
    if (game.kingAttacked(us)) {
      game._unmake(u);
      continue;
    }
    const score = -quiesce(game, -beta, -alpha, ctx, qdepth + 1);
    game._unmake(u);
    if (score >= beta) return score;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(game, depth, alpha, beta, ply, ctx) {
  checkTime(ctx);
  if (ctx.stop) return 0;
  const us = game.turn;
  const inCheck = game.kingAttacked(us);
  if (inCheck && ply < ctx.maxPly) depth++;
  if (depth <= 0) return quiesce(game, alpha, beta, ctx, 0);
  const killers = ctx.killers[ply] || (ctx.killers[ply] = [null, null]);
  const moves = ordered(game._pseudoMoves(), killers);
  let legal = 0;
  let best = -INF;
  for (const m of moves) {
    const u = game._make(m);
    if (game.kingAttacked(us)) {
      game._unmake(u);
      continue;
    }
    legal++;
    const score = -negamax(game, depth - 1, -beta, -alpha, ply + 1, ctx);
    game._unmake(u);
    if (ctx.stop) return 0;
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) {
      if (!m.captured) {
        killers[1] = killers[0];
        killers[0] = { from: m.from, to: m.to };
      }
      break;
    }
  }
  if (!legal) return inCheck ? -MATE + ply : 0;
  return best;
}

function newContext(timeMs) {
  return { nodes: 0, deadline: 0, stop: false, killers: [], maxPly: 24, timeMs };
}

/** Score every legal move with a search `depth` plies deep (1 = just this move, then quiescence). */
function scoreRoot(game, depth, margin, ctx) {
  const moves = ordered(game._legalMoves(), null);
  let best = -INF;
  const scored = [];
  for (const m of moves) {
    const u = game._make(m);
    const alpha = best > -INF ? best - margin : -INF;
    const s = -negamax(game, depth - 1, -INF, -alpha, 1, ctx);
    game._unmake(u);
    if (ctx.stop) break; // out of time: keep what was scored completely
    scored.push({ m, s });
    if (s > best) best = s;
  }
  if (!scored.length) scored.push({ m: moves[0], s: 0 });
  return { scored, best: best > -INF ? best : 0 };
}

/** Iterative deepening alpha-beta: the best move found within the time and depth limits. */
export function searchBest(game, { maxDepth = 4, timeMs = 1000, rng = null } = {}) {
  const ctx = newContext(timeMs);
  let moves = ordered(game._legalMoves(), null);
  if (!moves.length) return null;
  if (rng) {
    // Equal moves in a different order each game, so the strong friends do not always open the same way.
    for (let i = moves.length - 1; i > 0; i--) {
      if (moves[i].captured || moves[i - 1].captured) continue;
      if (rng() < 0.5) {
        const t = moves[i];
        moves[i] = moves[i - 1];
        moves[i - 1] = t;
      }
    }
  }
  let best = moves[0];
  let bestScore = 0;
  const start = Date.now();
  for (let depth = 1; depth <= maxDepth; depth++) {
    ctx.deadline = depth === 1 ? 0 : start + timeMs;
    let alpha = -INF;
    let iterBest = null;
    const scores = new Map();
    for (const m of moves) {
      const u = game._make(m);
      const s = -negamax(game, depth - 1, -INF, -alpha, 1, ctx);
      game._unmake(u);
      if (ctx.stop) break;
      scores.set(m, s);
      if (s > alpha) {
        alpha = s;
        iterBest = m;
      }
    }
    if (ctx.stop) {
      // A move that beat the previous best before time ran out is still worth playing.
      if (iterBest && iterBest !== best && scores.get(iterBest) > bestScore) best = iterBest;
      break;
    }
    best = iterBest || best;
    bestScore = alpha;
    moves = [best].concat(moves.filter((m) => m !== best).sort((a, b) => (scores.get(b) || -INF) - (scores.get(a) || -INF)));
    if (Math.abs(bestScore) > MATE - 200) break;
    if (Date.now() - start > timeMs * 0.45) break;
  }
  return { m: best, score: bestScore, nodes: ctx.nodes, ms: Date.now() - start };
}

// ---- the heuristic friends (levels 1–6) ----------------------------------------------------------

function analyse(game) {
  const us = game.turn;
  const before = riskFor(game, us).loss;
  return game._legalMoves().map((m) => {
    const capType = m.captured ? typeOf(m.captured) : null;
    const gain = (capType ? VALUE[capType] : 0) + (m.promotion ? VALUE[m.promotion] - 100 : 0);
    const pos = pstDelta(m);
    const u = game._make(m);
    const check = game.kingAttacked(game.turn);
    const mate = check && !game._hasLegalMove();
    const risk = riskFor(game, us).loss;
    const movedLoss = hangLoss(game, m.to, us);
    game._unmake(u);
    return { m, capType, gain, check, mate, risk, movedLoss, pos, offer: risk >= 100 && risk > before };
  });
}

function windowTotals(mem) {
  const t = { pawnCap: 0, pieceCap: 0, check: 0, offer: 0 };
  for (const w of mem.window) {
    if (w.pawnCap) t.pawnCap++;
    if (w.pieceCap) t.pieceCap++;
    if (w.check) t.check++;
    if (w.offer) t.offer++;
  }
  return t;
}

function withinBudget(i, P, used, seen) {
  if (i.mate && !seen.mate && P.mateAwareness < 0.5) return false; // misses the mate, believably
  const B = P.budget;
  if (!B) return true;
  if (i.mate && seen.mate) return true;
  if (i.capType === 'p' && used.pawnCap >= B.pawnCaptures) return false;
  if (i.capType && i.capType !== 'p' && used.pieceCap >= B.pieceCaptures) return false;
  if (i.check && used.check >= B.checks) return false;
  return true;
}

function heuristicMove(game, P, mem, rng, adj) {
  const infos = analyse(game);
  if (infos.length === 1) return { info: infos[0], mistake: null };
  const seen = {
    danger: rng() < P.dangerAwareness,
    check: rng() < P.checkAwareness,
    mate: rng() < P.mateAwareness,
    threat: rng() < P.threatAwareness,
  };
  const used = windowTotals(mem);
  let pool = infos.filter((i) => withinBudget(i, P, used, seen));
  if (!pool.length) pool = infos;

  // Offers: leave a piece where the child can take it. A target per ten moves, more when the
  // child is struggling (friendly mode), never in the first three moves.
  const target = (P.budget ? P.budget.offers : 0) + adj.gifts;
  const offerMax = Math.max(P.offerMaxValue || 0, adj.gifts ? 500 : 0);
  const offers = pool.filter((i) => i.offer && i.movedLoss >= 100 && i.movedLoss <= offerMax && !i.mate && !i.capType);
  let mistake = null;
  if (target > 0 && mem.count >= 3 && offers.length) {
    const expected = (target * Math.min(10, mem.count + 1)) / 10;
    if (used.offer + 0.5 < expected && rng() < 0.7) mistake = 'offer';
  }
  if (!mistake && rng() < P.blunderProbability) {
    const canOffer = offers.length && target > 0 && used.offer < target + 1;
    mistake = weighted(
      [
        ['offer', canOffer ? 1 : 0],
        ['miss', pool.some((i) => i.capType) ? 1.5 : 0],
        ['waste', 2],
        ['forget', 1],
      ],
      rng,
    );
  }

  if (mistake === 'offer') return { info: pickOne(offers, rng), mistake };
  if (mistake === 'waste') {
    const quiet = pool.filter((i) => !i.capType && !i.check && !i.mate && !i.m.promotion);
    if (quiet.length) {
      quiet.sort((a, b) => a.pos - b.pos);
      return { info: pickOne(quiet.slice(0, Math.max(1, Math.ceil(quiet.length / 3))), rng), mistake };
    }
  }
  if (mistake === 'miss') {
    const quiet = pool.filter((i) => !i.capType);
    if (quiet.length) pool = quiet;
  }
  if (mistake === 'forget') {
    seen.danger = false;
    seen.threat = false;
  }

  const pva = P.pieceValueAwareness;
  const pv = (x) => (x > 0 ? pva * x + (1 - pva) * 200 : 0);
  // Reaching the last rank is exciting enough that even sleepy friends notice it now and then.
  const promoteSeen = rng() < Math.max(0.3, P.captureAwareness);
  for (const i of pool) {
    let s = 0;
    if (i.m.promotion && promoteSeen) s += pv(VALUE[i.m.promotion] - 100);
    const captureGain = i.capType ? VALUE[i.capType] : 0;
    if (captureGain && mistake !== 'miss' && rng() < P.captureAwareness) s += pv(captureGain);
    if (seen.danger) s -= pv(i.risk);
    if (seen.check && i.check) s += 60;
    if (i.mate && seen.mate) s += 50000;
    s += P.positionalAwareness * i.pos;
    s += P.noise * gaussian(rng);
    i.score = s;
  }
  pool.sort((a, b) => b.score - a.score);
  if (seen.threat && !(pool[0].mate && seen.mate)) {
    // Look at the best few: does the move let the child mate next move?
    for (let k = 0; k < Math.min(8, pool.length); k++) {
      if (!allowsMate(game, pool[k].m)) return { info: pool[k], mistake };
    }
  }
  return { info: pool[0], mistake };
}

// ---- the searching friends (levels 7–10) -------------------------------------------------------------

function searchMove(game, P, rng, timeScale) {
  const ctx = newContext(0);
  ctx.deadline = Date.now() + 4000 * timeScale; // a safety net on slow devices
  const margin = Math.max(3 * P.noise, P.blunderRange || 0) + 50;
  const { scored, best } = scoreRoot(game, P.depth, margin, ctx);
  let sane = scored.filter((x) => !(x.s < -MATE / 2 && best > -MATE / 2));
  // Now and then it simply does not see a capture (but never misses a mate).
  if (P.missCaptures && rng() < P.missCaptures) {
    const quiet = sane.filter((x) => !x.m.captured && x.s < MATE / 2);
    if (quiet.length && !sane.some((x) => x.s > MATE / 2)) sane = quiet;
  }
  const top0 = sane.reduce((m, x) => Math.max(m, x.s), -INF);
  if (rng() < P.blunderProbability) {
    const near = sane.filter((x) => x.s < top0 && x.s >= top0 - P.blunderRange);
    if (near.length) return { m: pickOne(near, rng).m, mistake: 'slip' };
  }
  let pick = null;
  let top = -INF;
  for (const x of sane) {
    const mateNow = x.s > MATE / 2;
    const s = mateNow ? x.s : x.s + P.noise * gaussian(rng);
    if (s > top) {
      top = s;
      pick = x.m;
    }
  }
  return { m: pick || scored[0].m, mistake: null };
}

// ---- the controller ------------------------------------------------------------------------------------

export function newMemory() {
  return { window: [], count: 0, missed: 0 };
}

function normaliseMemory(mem) {
  const m = mem && typeof mem === 'object' ? mem : {};
  return {
    window: Array.isArray(m.window) ? m.window.slice(-10) : [],
    count: Number(m.count) || 0,
    missed: Number(m.missed) || 0,
  };
}

/**
 * Friendly mode's in-game adjustment: how much easier (ease, in levels) and how many extra pieces
 * to offer per ten moves, from the child's position.
 */
export function friendlyAdjust(game, aiColor, mem) {
  const child = other(aiColor);
  const balance = materialBalance(game, child) / 100;
  let ease = 0;
  let gifts = 0;
  if (balance <= -3) {
    ease += 0.5;
    gifts += 1;
  }
  if (balance <= -6) {
    ease += 0.5;
    gifts += 1;
  }
  if (countPieces(game, aiColor, 'q') > countPieces(game, child, 'q')) ease += 0.5; // the child lost their queen
  if (balance >= 5) ease -= 0.5; // comfortably winning: look after pieces better
  if (mem && mem.missed >= 2) gifts += 1;
  return { ease, gifts, balance };
}

/** Bookkeeping after the child's move: did they miss a free capture? */
export function noteChildMove(memory, hadFreeCapture, captured) {
  const mem = normaliseMemory(memory);
  if (captured) mem.missed = 0;
  else if (hadFreeCapture) mem.missed++;
  return mem;
}

function tagFor(game, m) {
  const us = game.turn;
  const before = riskFor(game, us).loss;
  const u = game._make(m);
  const check = game.kingAttacked(game.turn);
  const risk = riskFor(game, us).loss;
  game._unmake(u);
  const capType = m.captured ? typeOf(m.captured) : null;
  return { pawnCap: capType === 'p', pieceCap: Boolean(capType && capType !== 'p'), check, offer: risk >= 100 && risk > before };
}

function publicMove(m) {
  return { from: squareName(m.from), to: squareName(m.to), promotion: m.promotion || null, uci: squareName(m.from) + squareName(m.to) + (m.promotion || '') };
}

/**
 * The computer's move for the side to move.
 * opts: { level 1–10, seed, memory, friendly, handicap (levels easier from past results), timeScale }
 * Returns { move, memory, played (level used for this move), mistake } or null when there is no move.
 */
export function chooseMove(game, opts) {
  const level = Math.max(0, Math.min(10, Number(opts.level) || 1));
  const rng = makeRng(opts.seed === undefined ? hashSeed(game.fen()) : opts.seed);
  const mem = normaliseMemory(opts.memory);
  const timeScale = opts.timeScale || 1;
  if (!game._hasLegalMove()) return null;
  const aiColor = game.turn;
  let adj = { ease: 0, gifts: 0 };
  let eff = level;
  if (opts.friendly) {
    adj = friendlyAdjust(game, aiColor, mem);
    eff = Math.max(0, Math.min(10, level - (Number(opts.handicap) || 0) - adj.ease));
  }
  let played = Math.floor(eff);
  if (rng() < eff - played) played++;
  const P = LEVELS[played].profile;

  let m;
  let mistake = null;
  if (P.engine === 'heuristic') {
    const r = heuristicMove(game, P, mem, rng, adj);
    m = r.info.m;
    mistake = r.mistake;
  } else if (P.engine === 'search') {
    const r = searchMove(game, P, rng, timeScale);
    m = r.m;
    mistake = r.mistake;
  } else {
    m = searchBest(game, { maxDepth: P.maxDepth, timeMs: P.timeMs * timeScale, rng }).m;
  }
  mem.window.push(tagFor(game, m));
  if (mem.window.length > 10) mem.window.shift();
  mem.count++;
  return { move: publicMove(m), memory: mem, played, mistake };
}

/** A good move for the side to move, for the Hint button. */
export function hintMove(game, timeMs = 900) {
  if (!game._hasLegalMove()) return null;
  const r = searchBest(game, { maxDepth: 4, timeMs });
  return r ? publicMove(r.m) : null;
}

/**
 * One request from the app, as plain data (also what the Web Worker receives):
 * { kind: 'move' | 'hint', fen, kingless, moves: [uci], level, seed, memory, friendly, handicap, timeScale }
 */
export function runRequest(req) {
  const game = new Chess(req.fen, { kingless: Boolean(req.kingless) });
  for (const uci of req.moves || []) if (!game.move(uci)) break;
  if (req.kind === 'hint') return { move: hintMove(game, req.timeMs || 900) };
  return chooseMove(game, req);
}
