// Measure the ladder: simulated children against each friend, and each friend against the next.
//   node tools/calibrate.mjs [--games 40] [--seed 1] [--only kids|ladder] [--friendly]
// Games stop at 160 plies; an unfinished game goes to whoever is 3+ points of material ahead.
// Scores are from the first-named player's side: win 1, draw ½.

import { Chess } from '../js/engine.js';
import { kid5, kid8, friend, makeRng } from './players.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const GAMES = Number(opt('games', 40));
const SEED = Number(opt('seed', 1));
const ONLY = opt('only', '');
const FRIENDLY = args.includes('--friendly');
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function material(game) {
  let s = 0;
  for (const p of game.board) if (p) s += (p === p.toUpperCase() ? 1 : -1) * VALUE[p.toLowerCase()];
  return s;
}

/** One game; returns 1 / 0.5 / 0 for White, and how it ended. */
function playGame(white, black, rng) {
  const game = new Chess();
  if (white.reset) white.reset();
  if (black.reset) black.reset();
  for (let ply = 0; ply < 160; ply++) {
    const out = game.outcome();
    if (out) return { score: out.winner === 'w' ? 1 : out.winner === 'b' ? 0 : 0.5, how: out.reason };
    const mover = game.turn === 'w' ? white : black;
    const m = mover(game, rng);
    if (!game.move(m.uci || m)) throw new Error('illegal move ' + JSON.stringify(m));
  }
  const out = game.outcome();
  if (out) return { score: out.winner === 'w' ? 1 : out.winner === 'b' ? 0 : 0.5, how: out.reason };
  const mat = material(game);
  return { score: mat >= 3 ? 1 : mat <= -3 ? 0 : 0.5, how: 'material' };
}

/** `a` against `b`, colours alternating. Returns a's score share and how many were mates. */
function match(makeA, makeB, games, seed) {
  const rng = makeRng(seed);
  let score = 0;
  let mates = 0;
  for (let g = 0; g < games; g++) {
    const a = makeA();
    const b = makeB();
    const aWhite = g % 2 === 0;
    const r = aWhite ? playGame(a, b, rng) : playGame(b, a, rng);
    score += aWhite ? r.score : 1 - r.score;
    if (r.how === 'checkmate') mates++;
  }
  return { pct: Math.round((100 * score) / games), mates };
}

const kids = { kid5: () => kid5, kid8: () => kid8 };
const t0 = Date.now();

if (!ONLY || ONLY === 'kids') {
  console.log(`Children vs friends (${GAMES} games each, seed ${SEED}${FRIENDLY ? ', friendly mode' : ''}): child's score %, (checkmates)`);
  for (const [name, make] of Object.entries(kids)) {
    const row = [];
    for (let level = 0; level <= 8; level++) {
      const r = match(make, () => friend(level, { friendly: FRIENDLY }), GAMES, SEED * 1000 + level);
      row.push(`L${level} ${String(r.pct).padStart(3)}% (${r.mates})`);
    }
    console.log(name.padEnd(5), row.join('  '));
  }
}

if (!ONLY || ONLY === 'ladder') {
  console.log(`\nEach friend vs the one below (${GAMES} games, levels 8+ fewer): higher level's score %`);
  const row = [];
  for (let level = 1; level <= 10; level++) {
    const n = level >= 9 ? Math.max(4, Math.round(GAMES / 8)) : level >= 8 ? Math.max(6, Math.round(GAMES / 4)) : GAMES;
    const fast = level >= 9 ? 0.1 : 1;
    const r = match(() => friend(level, { timeScale: fast }), () => friend(level - 1, { timeScale: fast }), n, SEED * 77 + level);
    row.push(`L${level}>L${level - 1} ${r.pct}%`);
  }
  console.log(row.join('  '));
}

console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)}s`);
