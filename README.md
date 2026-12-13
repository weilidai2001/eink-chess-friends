# Chess Friends

Chess practice for children, made for a black-and-white e-ink tablet (Boox Note Air 2) and playable
in any browser. Built for two learners: a five-year-old who knows how the pieces move, and an
eight-year-old beginner to intermediate. Static files, no build step, no dependencies, no server,
works offline. The board, pieces and rules engine come from [E-ink Chess](https://github.com/weilidai2001/eink-chess).

## What is in it

**Practice**: twelve small challenges, three rounds each, one to three stars per round.

| # | Challenge | Learns |
|---|---|---|
| 1–5 | King Steps, Rook Roads, Bishop Slides, Queen Quest, Knight Adventure | How each piece moves: collect stars in the fewest moves. Later rounds add pawns in the way. |
| 6 | Pawn Battle | Pawn moves and promotion: first pawn to the far side wins, against a friend. |
| 7 | Treasure Hunt | Capturing: take every black piece. |
| 8 | Sneaky Guards | Guarded pieces bite back: take the unguarded ones first. |
| 9 | Protect the Queen | Spotting threats: move the attacked piece to safety. Hint shows every square black reaches. |
| 10 | Capture Five | Attacking: capture 3 / 5 / 8 pieces against a very sleepy friend. |
| 11 | Checkmate in One | 14 puzzles, from queen-and-king mates to Légal's mate. |
| 12 | Mini Chess | Real games with small armies; capturing the whole army also wins. |

Hunts and Protect puzzles are made fresh each time, and checked so every one can be solved; hunts
know the fewest moves possible, which sets the stars.

**Play a game**: ten computer friends.

| Level | Friend | Plays like |
|---|---|---|
| 1 | Sleepy Pawn | Hardly ever takes your pieces; leaves its own lying around |
| 2 | Little Mouse | Nibbles a pawn now and then |
| 3 | Clever Rabbit | Takes pieces sometimes, rarely sees attacks coming |
| 4 | Curious Fox | Spots easy captures, still makes plenty of mistakes |
| 5 | Young Knight | Knows what pieces are worth, makes fair trades |
| 6 | Brave Knight | Guards its pieces, sees threats |
| 7 | Castle Guardian | Looks a move ahead, simple tricks |
| 8 | Chess Wizard | Forks, pins, short combinations |
| 9 | Royal Champion | Strong, careful chess |
| 10 | Grandmaster | Searches as deep as it can in 3 seconds |

**Helpers**, all switchable in Settings: dots showing where a piece can go; a "Careful!" warning
before leaving a piece where it can be taken or allowing a mate (every piece / big pieces / off);
friends 1–6 offer a take-back after a big loss; Hint highlights a good move; Undo (unlimited up to
friend 6, three a game above). No timers and no negative scores.

**Celebrations and stickers**: captures, checks, promotions, castling, en passant and forks get a
cheer in the strip under the board, and 39 stickers to collect, many of them earnable in a game you
lose ("Gotcha!", "Fork!", "Never Give Up"). Each player has their own stickers, stars and record:
**Change** on the home screen switches player, renames or adds one.

## How the friends think

The idea: beginners lose pieces in ways a normal chess engine, even turned down, never would, and a
five-year-old needs to win often. So levels 1–6 are not a weakened engine but a configurable
*beginner* ([js/levels.js](js/levels.js) holds every friend as data; [js/ai.js](js/ai.js) is the
brain):

- **Perception, not strength.** Each move the friend looks at every legal move one ply deep, but only
  *notices* a capture, a threat to its own pieces, a check, a mate or a mate threat against itself
  with the chances in its profile (capture awareness, danger awareness, check/mate/threat awareness),
  values pieces correctly only as far as its piece-value awareness goes, and adds noise.
- **Believable mistakes**: leave a piece where the child can take it, miss a capture, waste a move,
  forget to defend. Always legal.
- **A budget per ten moves**: Sleepy Pawn takes at most one pawn and no pieces, gives no checks and
  tries to offer three pieces; Little Mouse 2 / 1 / 1 / 2; Clever Rabbit 3 / 2 / 2 / 1. This stops
  unlucky streaks.
- **Friendly mode** (on by default, per game choice): during the game the friend eases off when the
  child is 3+ points behind or has lost the queen, offers more pieces when the child keeps missing
  free captures, and tightens up when the child is 5+ ahead. Between games each friend's handicap
  moves up 0.4 after a loss and down 0.12 after a win, which settles near a three-in-four win rate.
  After three wins (or two in a row) the next friend is suggested.
- Levels 7–8 score every move with a 2- or 3-ply alpha-beta search plus quiescence, then choose with
  noise, sometimes miss a capture, and now and then pick a slightly worse move. Levels 9–10 use
  iterative deepening within 1.5 s and 3 s. Everything runs in a Web Worker (main thread on browsers
  that cannot), with seeded randomness so games replay exactly.

I used my own search rather than Stockfish for levels 8–10: it keeps the app dependency-free and
offline, and already plays far above what an eight-year-old needs.

### Calibration

`npm run calibrate` plays simulated children against every friend: *kid5* moves at random but grabs
a capture half the time and spots a mate in one 30% of the time; *kid8* usually checks captures and
whether a square is safe. Games stop at 160 plies; an unfinished game goes to whoever is 3+ points
ahead. Child's score, fixed difficulty, mean of two seeds of 40 games:

| | L1 | L2 | L3 | L4 | L5 | L6 | L7 | L8 |
|---|---|---|---|---|---|---|---|---|
| kid5 | 90% | 91% | 78% | 62% | 43% | 17% | 10% | 0% |
| kid8 | 94% | 97% | 94% | 84% | 79% | 51% | 19% | 0% |

Each friend against the one below scores 53% (L1 v L0) up to 80–100% at the top, so the steps
between low levels are small and those between high levels large. Friendly mode lifts the middle:
kid5 scores 65% against L5 and 44% against L6. These are stand-ins: watch your children play and
tune the profiles; `node tools/sweep.mjs --level 3 --kid kid5 --set captureAwareness=0.5` tries a
change without editing anything.

## On a Boox

Open the page in the browser and use **Add to Home screen** for a full-screen app. In the E-Ink
Center, **HD** or **Normal** refresh shows the striped dark squares best. Moves animate in three still
frames (less ghosting); **Menu → Clear ghosting** flashes the panel.

## Development

```bash
npm test          # rules engine, the friends, the challenge generators (Node 18+)
npm run calibrate # simulated children against every friend (about two minutes)
npm start         # serves on http://localhost:8643
```

| File | What it does |
|---|---|
| `js/engine.js` | Rules engine from E-ink Chess, plus kingless practice boards |
| `js/levels.js` | The ten friends as data: awareness, mistakes, budgets, search depth |
| `js/ai.js` | The friends' brains, hints, the "Careful!" check, friendly mode |
| `js/ai-worker.js`, `js/brain.js` | Thinking in a Web Worker, with a main-thread fallback |
| `js/challenges.js` | Practice challenges: generators, solver, puzzles, win rules |
| `js/stickers.js`, `js/store.js` | Stickers; players, progress and settings in localStorage |
| `js/pieces.js` | Piece artwork, stars and the friends' portraits |
| `js/app.js` | Screens, board, taps, celebrations |
| `tools/` | Calibration: simulated children, ladder and parameter sweeps |

Like E-ink Chess, new code avoids optional chaining and class fields, and CSS avoids `inset`,
`aspect-ratio` and flex `gap`, for older e-reader browsers. When you change a cached file, bump
`CACHE` in `sw.js` so installed copies update.

## License

MIT
