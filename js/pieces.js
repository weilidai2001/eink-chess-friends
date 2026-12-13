// Original high-contrast chess pieces, drawn for e-ink on a 100×100 grid (shared with E-ink Chess),
// plus the stars and the computer friends' portraits.
// White pieces: white fill, black outline and black detail. Black pieces: black
// fill with white seams and white detail. Both sit on a white halo so they stay
// distinct on hatched squares. The detail (brickwork, crosses, jewelled bands,
// mane) is drawn inside the outlines, so it never changes a piece's shape.

const rect = (x1, y1, x2, y2, r) =>
  `M${x1 + r} ${y1}H${x2 - r}Q${x2} ${y1} ${x2} ${y1 + r}V${y2 - r}Q${x2} ${y2} ${x2 - r} ${y2}` +
  `H${x1 + r}Q${x1} ${y2} ${x1} ${y2 - r}V${y1 + r}Q${x1} ${y1} ${x1 + r} ${y1}Z`;

const circle = (cx, cy, r) => `M${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}Z`;

const diamond = (cx, cy, r) => `M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z`;

// shapes: filled outlines, painted in order. lines: bold details in the contrast
// colour. fine: thin pattern lines in the contrast colour. dots: small filled
// details in the contrast colour.
const DESIGNS = {
  p: {
    shapes: [
      'M42 50C42 62 34 68 30 77L70 77C66 68 58 62 58 50Z',
      rect(24, 77, 76, 88, 3),
      rect(34, 43, 66, 51, 4),
      circle(50, 31, 12),
    ],
  },
  r: {
    shapes: [
      'M34 38L66 38L68 72L32 72Z',
      rect(22, 78, 78, 88, 3),
      rect(28, 70, 72, 79, 2),
      rect(28, 30, 72, 39, 2),
      'M26 12H36V20H43V12H57V20H64V12H74V31H26Z',
    ],
    // brickwork: mortar courses across the body, joints staggered course by course
    fine: [
      'M43 20V30',
      'M57 20V30',
      'M33.5 46.5H66.5',
      'M33 55H67',
      'M32.5 63.5H67.5',
      'M50 39V46.5',
      'M42 46.5V55',
      'M58 46.5V55',
      'M50 55V63.5',
      'M42 63.5V70',
      'M58 63.5V70',
    ],
  },
  n: {
    shapes: [
      'M30 80C30 70 36 62 47 54C40 57 34 60 28 61C22 62 17 59 16 54L17 47C22 36 32 24 46 18L52 7L57 17C72 22 82 46 76 80Z',
      rect(24, 78, 78, 88, 3),
    ],
    lines: ['M61 24C70 34 73 52 70 72'],
    // brow, mouth, and the mane's locks between the mane line and the neck
    fine: [
      'M32.5 28.5Q37 26.5 41.5 29',
      'M17.5 57Q21 58.5 25 58',
      'M66.6 32.9L71.5 30.5',
      'M70 44.3L75.5 42',
      'M71.1 57.5L77 56',
      'M70.8 65L77.4 64',
    ],
    dots: [circle(37, 33, 3.6), circle(21.5, 52, 2)],
  },
  b: {
    shapes: [
      rect(24, 79, 76, 88, 3),
      rect(32, 70, 68, 79, 3),
      'M38 66C28 54 32 38 50 22C68 38 72 54 62 66Z',
      rect(34, 62, 66, 70, 3),
      circle(50, 16, 6.5),
    ],
    // a cross on the mitre and a banded collar
    lines: ['M50 37V53', 'M43.5 44.5H56.5'],
    fine: ['M36 66H64'],
  },
  q: {
    shapes: [
      rect(22, 80, 78, 88, 3),
      rect(28, 72, 72, 81, 3),
      'M30 73L16 32L30 52L33 26L42 48L50 22L58 48L67 26L70 52L84 32L70 73Z',
      circle(16, 29, 5),
      circle(33, 23, 5),
      circle(50, 18, 5.5),
      circle(67, 23, 5),
      circle(84, 29, 5),
    ],
    // a jewelled band round the foot of the crown
    fine: ['M27.5 62Q50 56 72.5 62', 'M29.5 68.5Q50 62.5 70.5 68.5'],
    dots: [circle(38, 63.2, 1.7), circle(44, 62.5, 1.7), circle(50, 62.3, 1.7), circle(56, 62.5, 1.7), circle(62, 63.2, 1.7)],
  },
  k: {
    shapes: [
      rect(22, 80, 78, 88, 3),
      rect(28, 72, 72, 81, 3),
      'M30 73C20 60 20 44 33 40C42 37 47 43 50 50C53 43 58 37 67 40C80 44 80 60 70 73Z',
      'M50 52C43 44 43 34 50 29C57 34 57 44 50 52Z',
      'M46 6H54V12H60V20H54V30H46V20H40V12H46Z',
    ],
    // a band of diamonds under the crown, and a rib up the middle arch
    fine: ['M33 64Q50 58 67 64', 'M31 70.5Q50 64.5 69 70.5', 'M50 35V46'],
    dots: [diamond(40, 65.2, 2.4), diamond(50, 64.3, 2.4), diamond(60, 65.2, 2.4)],
  },
};

function symbol(color, type) {
  const { shapes, lines = [], fine = [], dots = [] } = DESIGNS[type];
  const fill = color === 'w' ? '#fff' : '#000';
  const ink = color === 'w' ? '#000' : '#fff';
  const paths = (list) => list.map((d) => `<path d="${d}"/>`).join('');
  return (
    `<symbol id="pc-${color}${type}" viewBox="0 0 100 100">` +
    `<g fill="#fff" stroke="#fff" stroke-width="9" stroke-linejoin="round">${paths(shapes)}</g>` +
    `<g fill="${fill}" stroke="${ink}" stroke-width="${color === 'w' ? 3.5 : 2.6}" stroke-linejoin="round">${paths(shapes)}</g>` +
    `<g fill="none" stroke="${ink}" stroke-width="3.2" stroke-linecap="round">${paths(lines)}</g>` +
    `<g fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round">${paths(fine)}</g>` +
    `<g fill="${ink}">${paths(dots)}</g>` +
    '</symbol>'
  );
}

// ---- stars and the computer friends' portraits -------------------------------------------------

function starPath(cx, cy, outer, inner) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  }
  return d + 'Z';
}

const STAR = starPath(50, 53, 42, 18);

// A star to collect on the board: black with a white halo so it shows on hatched squares.
const starSymbol =
  '<symbol id="mk-star" viewBox="0 0 100 100">' +
  `<path d="${STAR}" fill="#fff" stroke="#fff" stroke-width="12" stroke-linejoin="round"/>` +
  `<path d="${STAR}" fill="#000" stroke="#000" stroke-width="3" stroke-linejoin="round"/>` +
  `<path d="${starPath(50, 53, 16, 7)}" fill="#fff"/>` +
  '</symbol>' +
  // Outline star for "not earned yet" and a filled one for results.
  `<symbol id="mk-star-on" viewBox="0 0 100 100"><path d="${STAR}" fill="#000" stroke="#000" stroke-width="6" stroke-linejoin="round"/></symbol>` +
  `<symbol id="mk-star-off" viewBox="0 0 100 100"><path d="${STAR}" fill="#fff" stroke="#000" stroke-width="6" stroke-linejoin="round"/></symbol>`;

const line = (d, w = 4) => `<path d="${d}" fill="none" stroke="#000" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d) => `<path d="${d}" fill="#fff" stroke="#000" stroke-width="4" stroke-linejoin="round"/>`;
const blob = (d) => `<path d="${d}" fill="#000"/>`;
const ellipse = (cx, cy, rx, ry) => `M${cx + rx} ${cy}A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}A${rx} ${ry} 0 1 1 ${cx + rx} ${cy}Z`;
const usePiece = (id) => `<use href="#pc-${id}" x="6" y="4" width="88" height="88"/>`;

const AVATARS = {
  // Sleepy Pawn: a pawn with its eyes shut, snoozing.
  1:
    usePiece('wp') +
    line('M43.5 31.5Q46.5 34.5 49 31.5', 2.6) +
    line('M51 31.5Q53.5 34.5 56.5 31.5', 2.6) +
    line('M66 8H77L66 19H77', 3.4) +
    line('M80 24H87L80 31H87', 3),
  // Little Mouse: round ears, whiskers.
  2:
    shape(circle(27, 32, 17)) +
    shape(circle(73, 32, 17)) +
    blob(circle(27, 32, 8)) +
    blob(circle(73, 32, 8)) +
    shape(ellipse(50, 61, 30, 27)) +
    blob(circle(39, 56, 4.5)) +
    blob(circle(61, 56, 4.5)) +
    blob(circle(50, 71, 5.5)) +
    line('M41 71L17 65M41 75L17 80M59 71L83 65M59 75L83 80', 2.6),
  // Clever Rabbit: long ears, buck teeth.
  3:
    shape(ellipse(37, 27, 9, 23)) +
    shape(ellipse(63, 27, 9, 23)) +
    blob(ellipse(37, 29, 3.5, 14)) +
    blob(ellipse(63, 29, 3.5, 14)) +
    shape(circle(50, 65, 26)) +
    blob(circle(40, 60, 4.5)) +
    blob(circle(60, 60, 4.5)) +
    blob('M45 70H55L50 76Z') +
    shape(rect(44.5, 78, 55.5, 87, 1.5)) +
    line('M50 78V87', 2.4),
  // Curious Fox: pointed ears and snout.
  4:
    shape('M50 90L17 47L20 9L40 31H60L80 9L83 47Z') +
    blob('M24 17L26 38L36 31Z') +
    blob('M76 17L74 38L64 31Z') +
    blob(circle(38, 50, 4.5)) +
    blob(circle(62, 50, 4.5)) +
    blob(circle(50, 81, 5.5)) +
    line('M25 54Q38 67 50 62Q62 67 75 54', 3),
  5: usePiece('wn'),
  6: usePiece('bn'),
  7: usePiece('wr'),
  // Chess Wizard: a starry hat and a long beard.
  8:
    shape('M50 4L78 57H22Z') +
    blob(starPath(50, 36, 10, 4.5)) +
    shape(rect(13, 55, 87, 65, 4)) +
    blob(circle(40, 72, 3.8)) +
    blob(circle(60, 72, 3.8)) +
    shape('M29 79Q50 74 71 79Q71 95 50 98Q29 95 29 79Z') +
    line('M42 85Q50 89 58 85', 2.4),
  9: usePiece('bq'),
  10: usePiece('bk'),
};

const avatarSymbols = Object.keys(AVATARS)
  .map(
    (n) =>
      `<symbol id="av-${n}" viewBox="0 0 100 100">` +
      '<circle cx="50" cy="50" r="47" fill="#fff" stroke="#000" stroke-width="4"/>' +
      `<g transform="translate(13 12) scale(0.74)">${AVATARS[n]}</g>` +
      '</symbol>',
  )
  .join('');

/** One hidden <svg> holding the twelve pieces, the stars and the friends' portraits. */
export function pieceSprite() {
  const symbols = [];
  for (const color of ['w', 'b']) for (const type of 'pnbrqk') symbols.push(symbol(color, type));
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">${symbols.join('')}${starSymbol}${avatarSymbols}</svg>`;
}

/** A computer friend's round portrait. */
export function avatarSVG(level, className = 'avatar') {
  const n = Math.max(1, Math.min(10, level));
  return `<svg class="${className}" viewBox="0 0 100 100" aria-hidden="true"><use href="#av-${n}"/></svg>`;
}

/** A star: 'board' (to collect), 'on' (earned) or 'off' (not yet). */
export function starSVG(kind = 'board', className = 'star') {
  const id = kind === 'on' ? 'mk-star-on' : kind === 'off' ? 'mk-star-off' : 'mk-star';
  return `<svg class="${className}" viewBox="0 0 100 100" aria-hidden="true"><use href="#${id}"/></svg>`;
}

/** Three stars, `n` of them filled. */
export function starsHTML(n, total = 3, className = 'stars') {
  let html = `<span class="${className}" aria-label="${n} of ${total} stars">`;
  for (let i = 0; i < total; i++) html += starSVG(i < n ? 'on' : 'off', 'st');
  return html + '</span>';
}

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** "White knight" for "N". */
export function pieceLabel(letter) {
  return `${letter === letter.toUpperCase() ? 'White' : 'Black'} ${NAMES[letter.toLowerCase()]}`;
}

/** Markup for a piece given as a FEN letter ("N" white knight, "q" black queen). */
// The view box trims the empty margin round the artwork (halo included), so pieces fill more of
// their square and are easier to see.
export function pieceSVG(letter, className = 'piece') {
  const color = letter === letter.toUpperCase() ? 'w' : 'b';
  const type = letter.toLowerCase();
  const label = pieceLabel(letter);
  return `<svg class="${className}" viewBox="4 1 92 92" role="img" aria-label="${label}"><use href="#pc-${color}${type}"/></svg>`;
}
