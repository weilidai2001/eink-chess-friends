// Stickers: earned for things worth celebrating, many of them in games the child loses.
import { LEVELS } from './levels.js';
import { CHALLENGES } from './challenges.js';

export const STICKERS = [
  { id: 'first-move', icon: 'P', title: 'First Move', text: 'Played your first move' },
  { id: 'capture', icon: 'N', title: 'Gotcha!', text: 'Captured a piece' },
  { id: 'check', icon: 'K', title: 'Check!', text: 'Put the king in check' },
  { id: 'queen', icon: 'q', title: 'Queen Catcher', text: 'Captured a queen' },
  { id: 'castle', icon: 'R', title: 'Safe King', text: 'Castled your king' },
  { id: 'promote', icon: 'Q', title: 'Pawn Power', text: 'Turned a pawn into a new piece' },
  { id: 'en-passant', icon: 'p', title: 'Sneaky Pawn', text: 'Captured en passant' },
  { id: 'fork', icon: 'n', title: 'Fork!', text: 'Attacked two pieces with one move' },
  { id: 'five-captures', icon: 'B', title: 'Collector', text: 'Captured 5 pieces in one game' },
  { id: 'marathon', icon: 'r', title: 'Marathon', text: 'Played 40 moves in one game' },
  { id: 'brave', icon: 'b', title: 'Never Give Up', text: 'Played a long game to the very end' },
  { id: 'mate', icon: 'k', title: 'Checkmate!', text: 'Won a game by checkmate' },
  { id: 'comeback', icon: 'star', title: 'Comeback', text: 'Won after being behind' },
  { id: 'solo', icon: 'K', title: 'All By Myself', text: 'Won without undo or hints' },
  { id: 'mate-puzzle', icon: 'Q', title: 'Puzzle Solver', text: 'Solved a checkmate puzzle' },
  { id: 'stars-30', icon: 'star', title: 'Star Collector', text: 'Earned 30 practice stars' },
  { id: 'stars-60', icon: 'star', title: 'Superstar', text: 'Earned 60 practice stars' },
]
  .concat(CHALLENGES.map((c) => ({ id: `practice-${c.id}`, icon: c.icon, title: c.title, text: 'Played every round' })))
  .concat(LEVELS.filter((l) => !l.hidden).map((l) => ({ id: `beat-${l.level}`, level: l.level, title: `Beat ${l.name}`, text: `Won against friend ${l.level}` })));

export function stickerById(id) {
  return STICKERS.find((s) => s.id === id) || null;
}
