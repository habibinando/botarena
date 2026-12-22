// BotArena — orderGenerator.js
// Seeded, deterministic delivery-order generator: one duel = exactly 30 orders.
// Each order: size 1–5 capacity units, price ceiling 8–28 points.
// Same seed -> byte-identical order list, every time.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// FNV-1a 32-bit hash of a string — used for the duel-log hash and for
// per-order seeded randomness (Zufall-fix). Returns an 8-hex string.
export function fnv1aHex(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export const DUEL_ORDER_COUNT = 30;
export const DUEL_START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

// generateDuelOrders(seed): the 30 delivery orders of a duel, in play order.
export function generateDuelOrders(seed) {
  const rand = mulberry32(Number(seed) >>> 0);
  const orders = [];
  for (let i = 0; i < DUEL_ORDER_COUNT; i++) {
    const size = 1 + Math.floor(rand() * 5); // 1..5 capacity units
    const ceiling = 8 + Math.floor(rand() * 21); // 8..28 points
    orders.push({ index: i, size, ceiling, cost: COST_PER_UNIT * size });
  }
  return orders;
}
