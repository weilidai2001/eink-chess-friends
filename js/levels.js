// The ten computer friends, from Sleepy Pawn to Grandmaster, as data. The AI in ai.js reads these
// profiles; tune a friend here without touching the AI. Level 0 is not offered to players: friendly
// mode slides towards it when a child keeps losing to Sleepy Pawn.
//
// Awareness values are chances per move of noticing something. Budgets count what the friend does
// in its last ten moves: captures and checks are limits, offers (leaving a piece for the child to
// take) are a target it tries to reach. The gaps grow towards the top of the ladder on purpose.

const heuristic = (p) => Object.assign({ engine: 'heuristic' }, p);

export const LEVELS = [
  {
    level: 0,
    name: 'Snoozing Pawn',
    hidden: true,
    profile: heuristic({
      captureAwareness: 0.02,
      dangerAwareness: 0,
      pieceValueAwareness: 0,
      checkAwareness: 0,
      mateAwareness: 0,
      threatAwareness: 0,
      positionalAwareness: 0,
      blunderProbability: 0.8,
      noise: 160,
      budget: { pawnCaptures: 1, pieceCaptures: 0, checks: 0, offers: 4 },
      offerMaxValue: 900,
    }),
  },
  {
    level: 1,
    name: 'Sleepy Pawn',
    says: 'Yawn… is it my turn?',
    blurb: 'Hardly ever takes your pieces and forgets to look after its own.',
    profile: heuristic({
      captureAwareness: 0.05,
      dangerAwareness: 0.05,
      pieceValueAwareness: 0,
      checkAwareness: 0,
      mateAwareness: 0.05,
      threatAwareness: 0,
      positionalAwareness: 0,
      blunderProbability: 0.65,
      noise: 140,
      budget: { pawnCaptures: 1, pieceCaptures: 0, checks: 0, offers: 3 },
      offerMaxValue: 900,
    }),
  },
  {
    level: 2,
    name: 'Little Mouse',
    says: 'Squeak! A pawn for me?',
    blurb: 'Nibbles a pawn now and then, and leaves pieces lying around.',
    profile: heuristic({
      captureAwareness: 0.35,
      dangerAwareness: 0.15,
      pieceValueAwareness: 0.1,
      checkAwareness: 0.1,
      mateAwareness: 0.15,
      threatAwareness: 0.05,
      positionalAwareness: 0.1,
      blunderProbability: 0.5,
      noise: 120,
      budget: { pawnCaptures: 2, pieceCaptures: 1, checks: 1, offers: 2 },
      offerMaxValue: 500,
    }),
  },
  {
    level: 3,
    name: 'Clever Rabbit',
    says: 'Hop, hop, here I come!',
    blurb: 'Takes pieces sometimes, but hardly ever sees your attacks coming.',
    profile: heuristic({
      captureAwareness: 0.6,
      dangerAwareness: 0.3,
      pieceValueAwareness: 0.3,
      checkAwareness: 0.2,
      mateAwareness: 0.35,
      threatAwareness: 0.15,
      positionalAwareness: 0.2,
      blunderProbability: 0.4,
      noise: 100,
      budget: { pawnCaptures: 3, pieceCaptures: 2, checks: 2, offers: 1 },
      offerMaxValue: 330,
    }),
  },
  {
    level: 4,
    name: 'Curious Fox',
    says: 'Ooh, what is that piece doing there?',
    blurb: 'Spots easy captures, but still makes plenty of mistakes.',
    profile: heuristic({
      captureAwareness: 0.65,
      dangerAwareness: 0.35,
      pieceValueAwareness: 0.5,
      checkAwareness: 0.35,
      mateAwareness: 0.6,
      threatAwareness: 0.25,
      positionalAwareness: 0.35,
      blunderProbability: 0.32,
      noise: 80,
      budget: { pawnCaptures: 4, pieceCaptures: 3, checks: 3, offers: 1 },
      offerMaxValue: 330,
    }),
  },
  {
    level: 5,
    name: 'Young Knight',
    says: 'A knight is worth three pawns, you know.',
    blurb: 'Knows what each piece is worth and makes fair trades.',
    profile: heuristic({
      captureAwareness: 0.65,
      dangerAwareness: 0.3,
      pieceValueAwareness: 1,
      checkAwareness: 0.5,
      mateAwareness: 0.85,
      threatAwareness: 0.35,
      positionalAwareness: 0.5,
      blunderProbability: 0.3,
      noise: 60,
      budget: { pawnCaptures: 6, pieceCaptures: 3, checks: 4, offers: 0 },
      offerMaxValue: 0,
    }),
  },
  {
    level: 6,
    name: 'Brave Knight',
    says: 'I guard my pieces. Can you guard yours?',
    blurb: 'Looks after its pieces and sees your threats coming.',
    profile: heuristic({
      captureAwareness: 0.85,
      dangerAwareness: 0.5,
      pieceValueAwareness: 1,
      checkAwareness: 0.6,
      mateAwareness: 1,
      threatAwareness: 0.4,
      positionalAwareness: 0.7,
      blunderProbability: 0.25,
      noise: 60,
      budget: { pawnCaptures: 8, pieceCaptures: 4, checks: 5, offers: 0 },
      offerMaxValue: 0,
    }),
  },
  {
    level: 7,
    name: 'Castle Guardian',
    says: 'I think one move ahead.',
    blurb: 'Looks a move ahead and uses simple tricks.',
    profile: { engine: 'search', depth: 2, noise: 80, blunderProbability: 0.15, blunderRange: 300, missCaptures: 0.5 },
  },
  {
    level: 8,
    name: 'Chess Wizard',
    says: 'Watch out for my forks and pins!',
    blurb: 'Knows forks, pins and short combinations.',
    profile: { engine: 'search', depth: 3, noise: 35, blunderProbability: 0.06, blunderRange: 180, missCaptures: 0.25 },
  },
  {
    level: 9,
    name: 'Royal Champion',
    says: 'A real game, then.',
    blurb: 'Plays strong, careful chess.',
    profile: { engine: 'best', maxDepth: 4, timeMs: 1500 },
  },
  {
    level: 10,
    name: 'Grandmaster',
    says: 'Good luck!',
    blurb: 'The strongest friend: thinks many moves ahead.',
    profile: { engine: 'best', maxDepth: 8, timeMs: 3000 },
  },
];

export const MAX_LEVEL = 10;

export function levelInfo(level) {
  return LEVELS[Math.max(0, Math.min(MAX_LEVEL, level))];
}
