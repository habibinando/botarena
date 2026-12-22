// BotArena — botTaktik.js
// Taktik v1: adapts to remaining capacity and orders left.
//  - Saves capacity when it is scarce: passes on big orders (size >= 4)
//    while capacity is below 1.5x the orders left.
//  - Bids cost + 2 when capacity is plentiful (>= 2x orders left),
//    cost + 1 when capacity is tight — cheap when it must stretch.
import { registerBot } from './botInterface.js';

export function bidTaktik(state) {
  if (state.cost + 1 > state.ceiling) return null;
  if (state.capacity < state.size) return null;
  if (state.size >= 4 && state.capacity < state.ordersLeft * 1.5) return null;
  const plentiful = state.capacity >= state.ordersLeft * 2;
  const bid = state.cost + (plentiful ? 2 : 1);
  return bid <= state.ceiling ? bid : null;
}

export const botTaktik = registerBot('Taktik', bidTaktik,
  'Taktik v1: hemat kapasitas saat menipis (lewati pesanan besar bila kapasitas < 1,5× sisa pesanan), bid biaya + 2 saat kapasitas melimpah, + 1 saat ketat.');
