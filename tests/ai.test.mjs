import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../js/engine.js';
import { chooseMove, hintMove, moveDanger, freeCaptures, friendlyAdjust, newMemory, runRequest, makeRng } from '../js/ai.js';
import { LEVELS } from '../js/levels.js';

// Positions from random play, so every friend is tried in openings, middlegames and endgames.
function randomPositions(n, seed) {
  const rng = makeRng(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const g = new Chess();
    const plies = Math.floor(rng() * 60);
    for (let p = 0; p < plies && !g.outcome(); p++) {
      const moves = g.moves();
      g.move(moves[Math.floor(rng() * moves.length)].uci);
    }
    if (!g.outcome()) out.push(g.fen());
  }
  return out;
}

test('every friend plays only legal moves', () => {
  const fens = randomPositions(25, 7);
  for (let level = 0; level <= 10; level++) {
    for (const fen of fens) {
      const g = new Chess(fen);
      const r = chooseMove(g, { level, seed: 1, memory: newMemory(), timeScale: 0.02 });
      assert.ok(r && r.move, `L${level} gave no move`);
      assert.ok(g.move(r.move), `L${level} illegal ${r.move.uci} in ${fen}`);
    }
  }
});

test('same seed, same move', () => {
  const g = new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3');
  for (const level of [2, 5, 7]) {
    const a = chooseMove(g, { level, seed: 42 }).move.uci;
    const b = chooseMove(g, { level, seed: 42 }).move.uci;
    assert.equal(a, b, `L${level}`);
  }
});

test('Sleepy Pawn keeps to its budget: no piece captures while it has other moves', () => {
  const rng = makeRng(3);
  for (let gameNo = 0; gameNo < 6; gameNo++) {
    const g = new Chess();
    let memory = newMemory();
    let pawnTakes = [];
    for (let ply = 0; ply < 80 && !g.outcome(); ply++) {
      if (g.turn === 'w') {
        const moves = g.moves();
        g.move(moves[Math.floor(rng() * moves.length)].uci);
        continue;
      }
      const options = g.moves();
      const r = chooseMove(g, { level: 1, seed: Math.floor(rng() * 1e9), memory });
      memory = r.memory;
      const m = g.move(r.move);
      const quietExists = options.some((o) => !o.captured);
      if (m.captured && quietExists) assert.equal(m.captured, 'P', `Sleepy Pawn took a ${m.captured}`);
      pawnTakes.push(m.captured === 'P' && quietExists ? 1 : 0);
      const last10 = pawnTakes.slice(-10).reduce((s, x) => s + x, 0);
      assert.ok(last10 <= 1, 'more than one pawn capture in ten moves');
    }
  }
});

test('the searching friends never miss a mate in one', () => {
  const fen = '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1';
  for (const level of [7, 8, 9, 10]) {
    for (let seed = 1; seed <= 5; seed++) {
      const g = new Chess(fen);
      const r = chooseMove(g, { level, seed, timeScale: 0.2 });
      g.move(r.move);
      assert.ok(g.isCheckmate(), `L${level} seed ${seed} played ${r.move.uci}`);
    }
  }
});

test('the strongest friends take a free queen', () => {
  const g = new Chess('rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3');
  for (const level of [9, 10]) assert.equal(chooseMove(g, { level, seed: 1, timeScale: 0.2 }).move.uci, 'f3h4', `L${level}`);
});

test('hint finds checkmate', () => {
  const g = new Chess('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
  assert.equal(hintMove(g, 500).uci, 'h5f7');
});

test('warning: moving the queen where a pawn takes it', () => {
  const g = new Chess('rnbqkbnr/ppp2ppp/8/3pp3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3');
  const d = moveDanger(g, { from: 'd1', to: 'g4' });
  assert.equal(d.piece, 'Q');
  assert.equal(d.square, 'g4');
  assert.equal(d.attacker, 'c8');
  assert.ok(d.loss >= 300);
  const safe = moveDanger(g, { from: 'g1', to: 'f3' });
  assert.equal(safe.loss, 0);
});

test('warning: a move that allows mate in one', () => {
  const g = new Chess('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2');
  assert.equal(moveDanger(g, { from: 'g2', to: 'g4' }).mateThreat, true);
  assert.equal(moveDanger(g, { from: 'e2', to: 'e4' }).mateThreat, false);
});

test('free captures and friendly mode', () => {
  const g = new Chess('rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3');
  assert.equal(freeCaptures(g)[0].to, 'h4');
  const down = new Chess('rnbqkbnr/pppppppp/8/8/8/8/8/4K3 b kq - 0 1'); // White (the child) has only a king
  const adj = friendlyAdjust(down, 'b', newMemory());
  assert.ok(adj.ease >= 1 && adj.gifts >= 2);
  const up = new Chess('4k3/8/8/8/8/8/PPPPPPPP/RNBQKBNR b KQ - 0 1');
  assert.ok(friendlyAdjust(up, 'b', newMemory()).ease < 0);
});

test('worker requests replay the game first', () => {
  const r = runRequest({ kind: 'move', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e4'], level: 3, seed: 9 });
  const g = new Chess();
  g.move('e4');
  assert.ok(g.move(r.move), 'a legal black reply');
  const h = runRequest({ kind: 'hint', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', moves: [], timeMs: 300 });
  assert.equal(h.move.uci, 'h5f7');
});

test('the ladder is complete and in order', () => {
  assert.deepEqual(LEVELS.map((l) => l.level), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const l of LEVELS.filter((x) => !x.hidden)) assert.ok(l.name && l.blurb && l.says, `level ${l.level} text`);
});
