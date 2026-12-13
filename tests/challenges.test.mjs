import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess, parseSquare } from '../js/engine.js';
import { CHALLENGES, makeHunt, solveHunt, huntStars, makeProtect, mateFen, matingMoves, pawnBattleOutcome, onlyKingLeft } from '../js/challenges.js';

test('fewest moves for a hunt', () => {
  const sq = (n) => (n.charCodeAt(1) - 49) * 8 + (n.charCodeAt(0) - 97);
  assert.equal(solveHunt({ hero: 'R', start: sq('a1'), targets: [{ sq: sq('a8') }], blockers: [] }), 1);
  assert.equal(solveHunt({ hero: 'N', start: sq('a1'), targets: [{ sq: sq('a2') }], blockers: [] }), 3);
  assert.equal(solveHunt({ hero: 'R', start: sq('a1'), targets: [{ sq: sq('a8') }], blockers: [sq('a4')] }), 3);
  assert.equal(solveHunt({ hero: 'B', start: sq('a1'), targets: [{ sq: sq('a2') }], blockers: [] }), -1);
  // A knight guarded by a pawn: take the pawn first (d1, xd7, d6, xc6), never Rc1xc6.
  const guarded = { hero: 'R', start: sq('a1'), targets: [{ sq: sq('c6'), type: 'n' }, { sq: sq('d7'), type: 'p' }], blockers: [], bite: true };
  assert.equal(solveHunt(guarded), 4);
  // A rook guards its whole line: it can never be reached safely.
  const hopeless = { hero: 'R', start: sq('b1'), targets: [{ sq: sq('a6'), type: 'r' }, { sq: sq('c8'), type: 'b' }], blockers: [], bite: true };
  assert.equal(solveHunt(hopeless), -1);
});

test('every hunt round can be solved, for many seeds', () => {
  for (const def of CHALLENGES.filter((c) => c.kind === 'hunt')) {
    def.rounds.forEach((spec, round) => {
      for (let seed = 1; seed <= 15; seed++) {
        const p = makeHunt(def, round, seed * 31 + round);
        assert.ok(p, `${def.id} round ${round + 1} seed ${seed}`);
        assert.ok(p.par > 0);
        const g = new Chess(p.fen, { kingless: true });
        assert.ok(g.moves({ square: p.start }).length > 0, `${def.id}: hero can move`);
        if (p.hero === 'B') {
          const shade = (n) => (n.charCodeAt(0) + n.charCodeAt(1)) % 2;
          for (const t of p.targets) assert.equal(shade(t.sq), shade(p.start), 'bishop stars on its colour');
        }
        if (p.bite) {
          g.turn = 'b';
          assert.ok(!g.moves().some((m) => m.to === p.start), `${def.id}: hero not attacked at the start`);
        }
      }
    });
  }
});

test('protect puzzles: the piece is attacked and can be saved', () => {
  const def = CHALLENGES.find((c) => c.id === 'protect');
  def.rounds.forEach((spec, round) => {
    for (let seed = 1; seed <= 8; seed++) {
      const p = makeProtect(def, round, seed);
      assert.ok(p, `round ${round + 1} seed ${seed}`);
      const g = new Chess(p.fen);
      assert.ok(g.isAttacked(parseSquare(p.target), 'b'));
      assert.ok(p.safeMoves >= 2);
      assert.equal(g.inCheck(), false);
    }
  });
});

test('every checkmate puzzle has a mate for White', () => {
  const def = CHALLENGES.find((c) => c.id === 'mate');
  for (const round of def.rounds) {
    for (const entry of round.puzzles) {
      const fen = mateFen(entry);
      assert.equal(fen.split(' ')[1], 'w', entry);
      assert.ok(matingMoves(fen).length >= 1, entry);
    }
  }
});

test('pawn battle ends on the far rank, or when nobody can move', () => {
  const opts = { kingless: true };
  const g = new Chess('8/1P6/8/8/8/8/6p1/8 w - - 0 1', opts);
  g.move({ from: 'b7', to: 'b8', promotion: 'q' });
  assert.deepEqual(pawnBattleOutcome(g), { winner: 'w', reason: 'promoted' });
  const stuck = new Chess('8/8/8/3p4/3P4/8/8/8 w - - 0 1', opts);
  assert.deepEqual(pawnBattleOutcome(stuck), { winner: null, reason: 'stuck' });
  assert.equal(pawnBattleOutcome(new Chess('8/8/8/3p4/3P4/8/P7/8 w - - 0 1', opts)), null, 'White can still move');
  assert.deepEqual(pawnBattleOutcome(new Chess('8/8/8/3p4/3P4/8/P7/8 b - - 0 1', opts)), { winner: 'w', reason: 'stuck' }, 'Black is stuck and has fewer pawns');
  assert.equal(onlyKingLeft(new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), 'b'), true);
});

test('stars for hunts', () => {
  assert.equal(huntStars(5, 5), 3);
  assert.equal(huntStars(7, 5), 2);
  assert.equal(huntStars(9, 5), 1);
});
