// BotArena — botMarge.js
// Marge: bids for margin. Takes a large slice of the room between its cost
// and the price ceiling (60% of the headroom, at least +2 over cost), so
// each order it wins pays well — at the price of losing the cheap ones.
import { registerBot } from './botInterface.js';

export function bidMarge(state) {
  const headroom = state.ceiling - state.cost;
  if (headroom < 2) return null; // cost+2 would already break the ceiling
  if (state.capacity < state.size) return null;
  const margin = Math.max(2, Math.ceil(headroom * 0.6));
  const bid = Math.min(state.ceiling, state.cost + margin);
  return bid > state.cost ? bid : null;
}

export const botMarge = registerBot('Marge', bidMarge,
  'Bid untuk margin: ambil 60% ruang antara biaya dan plafon (minimal +2), tiap pesanan yang menang dibayar mahal.');
