// BotArena — botTaktikV2.js
// Taktik v2: same adaptive idea as Taktik v1, different parameters — so a
// version comparison has a real X vs Y.
//  - Stricter saving: passes on size >= 3 while capacity is below 2x the
//    orders left (v1: size >= 4 below 1.5x).
//  - Greedier when plentiful: bids cost + 3 instead of + 2, and cost + 2
//    (not + 1) when tight — it trades win rate for margin.
import { registerBot } from './botInterface.js';

export function bidTaktikV2(state) {
  if (state.cost + 1 > state.ceiling) return null;
  if (state.capacity < state.size) return null;
  if (state.size >= 3 && state.capacity < state.ordersLeft * 2) return null;
  const plentiful = state.capacity >= state.ordersLeft * 2;
  const bid = state.cost + (plentiful ? 3 : 2);
  return bid <= state.ceiling ? bid : null;
}

export const botTaktikV2 = registerBot('Taktik v2', bidTaktikV2,
  'Taktik v2: lebih hemat (lewati ukuran ≥ 3 bila kapasitas < 2× sisa pesanan) tapi lebih rakus saat melimpah: bid biaya + 3 (v1: + 2), + 2 saat ketat (v1: + 1).');
