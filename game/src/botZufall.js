// BotArena — botZufall.js
// Zufall-fix: seeded pseudo-random bidding, deterministic per seed.
// The randomness for each order is derived from a hash of
// (seed, bot name, leg, order index) — never from Math.random or time —
// so the same seed + same bots always produce the same duel log.
// Strategy: 15% pass, otherwise a uniform random bid in [cost+1, ceiling].
import { registerBot } from './botInterface.js';
import { mulberry32, fnv1aHex } from './orderGenerator.js';

export function bidZufall(state) {
  const key = `${state.seed}|${state.botName}|leg${state.leg}|order${state.orderIndex}`;
  const rand = mulberry32(parseInt(fnv1aHex(key), 16));
  if (rand() < 0.15) return null; // pass acak 15%
  if (state.cost + 1 > state.ceiling) return null;
  if (state.capacity < state.size) return null;
  const span = state.ceiling - state.cost; // >= 1 here
  return state.cost + 1 + Math.floor(rand() * span);
}

export const botZufall = registerBot('Zufall-fix', bidZufall,
  'Acak tersegel (seeded): 15% pass, sisanya bid acak merata antara biaya + 1 dan plafon — deterministik per seed.');
