// Simulated children for calibrating the computer friends. Crude on purpose: they stand in for
// "knows how the pieces move" (kid5) and "a keen beginner" (kid8), so the ladder can be measured
// rather than guessed. Real children are the final judges.

import { makeRng, moveDanger, chooseMove } from '../js/ai.js';

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

function mates(game, m) {
  game.move(m.uci);
  const mate = game.isCheckmate();
  game.undo();
  return mate;
}

/** Five-year-old: knows the moves, grabs a capture half the time, sometimes sees a mate. */
export function kid5(game, rng) {
  const moves = game.moves();
  if (rng() < 0.3) {
    const mate = moves.find((m) => mates(game, m));
    if (mate) return mate;
  }
  const caps = moves.filter((m) => m.captured);
  if (caps.length && rng() < 0.5) return pick(caps, rng);
  return pick(moves, rng);
}

/** Eight-year-old beginner: likes captures, often (not always) checks whether a piece is safe. */
export function kid8(game, rng) {
  const moves = game.moves();
  if (rng() < 0.7) {
    const mate = moves.find((m) => mates(game, m));
    if (mate) return mate;
  }
  const lookCaptures = rng() < 0.8;
  const lookDanger = rng() < 0.6;
  let best = null;
  let top = -Infinity;
  for (const m of moves) {
    let s = 0;
    if (lookCaptures && m.captured) s += VALUE[m.captured.toLowerCase()] * 100;
    if (lookDanger) {
      const d = moveDanger(game, m);
      if (d) s -= d.loss;
    }
    s += 60 * gaussian(rng);
    if (s > top) {
      top = s;
      best = m;
    }
  }
  return best;
}

function gaussian(rng) {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/** A computer friend as a player function, with its own memory across the game. */
export function friend(level, options = {}) {
  let memory = null;
  let ply = 0;
  const play = (game, rng) => {
    const r = chooseMove(game, {
      level,
      seed: Math.floor(rng() * 4294967296),
      memory,
      friendly: Boolean(options.friendly),
      handicap: options.handicap || 0,
      timeScale: options.timeScale || 1,
    });
    memory = r.memory;
    ply++;
    return r.move;
  };
  play.reset = () => {
    memory = null;
    ply = 0;
  };
  return play;
}

export { makeRng };
