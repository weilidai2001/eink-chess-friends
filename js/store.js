// Everything kept between visits, in one localStorage entry: players, each player's progress
// (friends beaten, practice stars, stickers, how friendly each friend should be) and settings.

const KEY = 'chess-friends:v1';

export const DEFAULT_SETTINGS = {
  legal: true, // show where a piece can go
  warn: 'big', // warn before leaving a piece to be taken: 'all' | 'big' | 'off'
  takebacks: true, // friends offer a take-back after a big mistake
  hints: true,
  friendly: true, // friends adapt to how the game is going
  color: 'w', // 'w' | 'b' | 'r'
  anim: 'steps',
  squares: 'hatch',
  coords: true,
};

function blankProgress() {
  return { levels: {}, handicap: {}, challenges: {}, stickers: {}, games: 0 };
}

function fresh() {
  return {
    version: 1,
    profiles: [
      { id: 'p1', name: 'Player 1' },
      { id: 'p2', name: 'Player 2' },
    ],
    current: 'p1',
    progress: { p1: blankProgress(), p2: blankProgress() },
    sessions: {},
    settings: Object.assign({}, DEFAULT_SETTINGS),
  };
}

let data = load();

function load() {
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem(KEY));
  } catch (e) {
    d = null;
  }
  if (!d || d.version !== 1 || !Array.isArray(d.profiles) || !d.profiles.length) return fresh();
  d.settings = Object.assign({}, DEFAULT_SETTINGS, d.settings);
  d.progress = d.progress || {};
  d.sessions = d.sessions || {};
  for (const p of d.profiles) d.progress[p.id] = Object.assign(blankProgress(), d.progress[p.id]);
  if (!d.profiles.some((p) => p.id === d.current)) d.current = d.profiles[0].id;
  return d;
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (e) {
    // Private mode or full storage: everything still works for this visit.
  }
}

export function settings() {
  return data.settings;
}

export function setSetting(key, value) {
  data.settings[key] = value;
  save();
}

export function profiles() {
  return data.profiles;
}

export function current() {
  return data.profiles.find((p) => p.id === data.current) || data.profiles[0];
}

export function switchTo(id) {
  if (data.profiles.some((p) => p.id === id)) data.current = id;
  save();
}

export function rename(id, name) {
  const p = data.profiles.find((x) => x.id === id);
  const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (p && clean) p.name = clean;
  save();
}

export function addProfile(name) {
  const id = 'p' + Date.now().toString(36);
  data.profiles.push({ id, name: 'Player' });
  data.progress[id] = blankProgress();
  rename(id, name || `Player ${data.profiles.length}`);
  data.current = id;
  save();
  return id;
}

export function removeProfile(id) {
  if (data.profiles.length <= 1) return;
  data.profiles = data.profiles.filter((p) => p.id !== id);
  delete data.progress[id];
  delete data.sessions[id];
  if (data.current === id) data.current = data.profiles[0].id;
  save();
}

export function progress() {
  const id = current().id;
  if (!data.progress[id]) data.progress[id] = blankProgress();
  return data.progress[id];
}

// ---- games against the friends ----------------------------------------------------------------------

export function levelRecord(level) {
  const p = progress();
  return Object.assign({ played: 0, won: 0, lost: 0, drawn: 0, streak: 0 }, p.levels[level]);
}

export function handicap(level) {
  return Number(progress().handicap[level]) || 0;
}

/**
 * Record a finished game. score: 1 win, 0.5 draw, 0 loss for the child. In friendly mode the
 * friend's handicap moves so the child wins about three games in four: up 0.4 after a loss,
 * down 0.12 after a win.
 */
export function recordGame(level, score, friendly) {
  const p = progress();
  const r = levelRecord(level);
  r.played++;
  if (score === 1) {
    r.won++;
    r.streak++;
  } else if (score === 0) {
    r.lost++;
    r.streak = 0;
  } else {
    r.drawn++;
  }
  p.levels[level] = r;
  p.games = (p.games || 0) + 1;
  if (friendly) {
    let h = handicap(level);
    if (score === 1) h -= 0.12;
    else if (score === 0) h += 0.4;
    else h += 0.1;
    p.handicap[level] = Math.round(Math.max(-0.5, Math.min(1.5, h)) * 100) / 100;
  }
  save();
  return r;
}

/** The friend to try next: after three wins against one, or two in a row. */
export function suggestedLevel() {
  let best = 1;
  for (let level = 1; level <= 10; level++) {
    const r = levelRecord(level);
    if (r.won >= 3 || r.streak >= 2) best = Math.min(10, level + 1);
  }
  return best;
}

// ---- practice ------------------------------------------------------------------------------------------

export function challengeStars(id) {
  const c = progress().challenges[id];
  return c && Array.isArray(c.best) ? c.best.slice() : [0, 0, 0];
}

export function recordChallenge(id, round, stars) {
  const p = progress();
  const c = p.challenges[id] || { best: [0, 0, 0], played: 0 };
  c.best[round] = Math.max(c.best[round] || 0, stars);
  c.played = (c.played || 0) + 1;
  p.challenges[id] = c;
  save();
  return c.best;
}

export function totalStars() {
  const all = progress().challenges;
  let n = 0;
  for (const id of Object.keys(all)) for (const s of all[id].best || []) n += s || 0;
  return n;
}

// ---- stickers -------------------------------------------------------------------------------------------

export function hasSticker(id) {
  return Boolean(progress().stickers[id]);
}

/** Give a sticker; true if it is new. */
export function giveSticker(id) {
  const p = progress();
  if (p.stickers[id]) return false;
  p.stickers[id] = Date.now();
  save();
  return true;
}

export function stickers() {
  return progress().stickers;
}

// ---- the game in progress, one per player ---------------------------------------------------------------------

export function session() {
  return data.sessions[current().id] || null;
}

export function saveSession(s) {
  if (s) data.sessions[current().id] = s;
  else delete data.sessions[current().id];
  save();
}
