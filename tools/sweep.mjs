// Try profile changes for one level without editing levels.js, against a simulated child.
//   node tools/sweep.mjs --level 3 --kid kid5 --games 60 --set captureAwareness=0.6,dangerAwareness=0.4 [--set ...]
// Each --set is one arm; the first arm is always the level as it is. Every arm runs on two seeds.

import { Chess } from '../js/engine.js';
import { LEVELS } from '../js/levels.js';
import { kid5, kid8, friend, makeRng } from './players.mjs';

const args = process.argv.slice(2);
const get = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const level = Number(get('level', 3));
const kid = get('kid', 'kid5') === 'kid8' ? kid8 : kid5;
const games = Number(get('games', 60));
const arms = [''];
args.forEach((a, i) => {
  if (a === '--set') arms.push(args[i + 1]);
});
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function playGame(white, black, rng) {
  const game = new Chess();
  for (let ply = 0; ply < 160; ply++) {
    const out = game.outcome();
    if (out) return out.winner === 'w' ? 1 : out.winner === 'b' ? 0 : 0.5;
    const m = (game.turn === 'w' ? white : black)(game, rng);
    game.move(m.uci || m);
  }
  const out = game.outcome();
  if (out) return out.winner === 'w' ? 1 : out.winner === 'b' ? 0 : 0.5;
  let mat = 0;
  for (const p of game.board) if (p) mat += (p === p.toUpperCase() ? 1 : -1) * VALUE[p.toLowerCase()];
  return mat >= 3 ? 1 : mat <= -3 ? 0 : 0.5;
}

const original = JSON.parse(JSON.stringify(LEVELS[level].profile));
for (const arm of arms) {
  const profile = JSON.parse(JSON.stringify(original));
  if (arm) {
    for (const pair of arm.split(',')) {
      const [k, v] = pair.split('=');
      if (k.startsWith('budget.')) {
        if (!profile.budget) profile.budget = { pawnCaptures: 99, pieceCaptures: 99, checks: 99, offers: 0 };
        profile.budget[k.slice(7)] = Number(v);
      }
      else profile[k] = Number(v);
    }
  }
  LEVELS[level].profile = profile;
  const results = [1, 2].map((seed) => {
    const rng = makeRng(seed * 7919 + level);
    let score = 0;
    for (let g = 0; g < games; g++) {
      const ai = friend(level);
      score += g % 2 === 0 ? playGame(kid, ai, rng) : 1 - playGame(ai, kid, rng);
    }
    return Math.round((100 * score) / games);
  });
  console.log(`${(arm || 'as is').padEnd(60)} child scores ${results.join('% / ')}%`);
}
LEVELS[level].profile = original;
