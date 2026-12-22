// BotArena — botSprint.js
// Sprint: bids low for volume. Always the lowest valid bid (cost + 1)
// whenever one exists, so it wins as many orders as possible and spends
// its capacity fast. Passes only when no valid bid exists.
import { registerBot } from './botInterface.js';

export function bidSprint(state) {
  const lowest = state.cost + 1;
  if (lowest > state.ceiling) return null; // no valid bid possible
  if (state.capacity < state.size) return null; // cannot carry this order
  return lowest;
}

export const botSprint = registerBot('Sprint', bidSprint,
  'Bid rendah untuk volume: selalu bid biaya + 1 bila valid, supaya menang sebanyak mungkin pesanan.');
