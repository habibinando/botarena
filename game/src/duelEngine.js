// BotArena — duelEngine.js
// The sealed-bid duel engine. Rules, exactly as the bounty states them:
//  - A duel = 30 delivery orders, generated deterministically from a seed.
//  - Each bot starts each leg with 24 capacity units.
//  - On every order both bots see size, ceiling and their own capacity.
//  - A bid is valid only if: bid > cost (cost = 3 x size), bid <= ceiling,
//    and the bot has enough capacity left (capacity >= size).
//  - Lowest valid bid wins the order. Equal bids: fixed seat priority —
//    seat A wins ties (shown in the UI).
//  - Winner spends the capacity (capacity -= size) and earns bid - cost.
//  - An order with no valid bid goes to nobody.
//  - The same 30 orders are played twice with seats swapped (leg 1: A vs B;
//    leg 2: B vs A, fresh 24 capacity each). Higher total score wins the
//    duel; equal totals = draw.
//  - Determinism: same seed + same two bots -> byte-identical duel log.
import { generateDuelOrders, fnv1aHex, DUEL_START_CAPACITY } from './orderGenerator.js';
import { callBotSafely } from './botInterface.js';

export const SEAT_TIE_PRIORITY = 'A'; // seat A wins equal bids, always

// validateBid(bid, order, capacity): the three validity gates, with the reason.
export function validateBid(bid, order, capacity) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'Pass — bot tidak menawar.' };
  if (!Number.isInteger(bid)) return { valid: false, reason: `Bid ${String(bid)} bukan bilangan bulat.` };
  if (bid <= order.cost) return { valid: false, reason: `Bid ${bid} ≤ biaya ${order.cost} (3 × ${order.size}).` };
  if (bid > order.ceiling) return { valid: false, reason: `Bid ${bid} > plafon ${order.ceiling}.` };
  if (capacity < order.size) return { valid: false, reason: `Kapasitas ${capacity} < ukuran ${order.size}.` };
  return { valid: true, reason: `Bid ${bid} valid (biaya ${order.cost} < ${bid} ≤ plafon ${order.ceiling}, kapasitas cukup).` };
}

// playDuelLeg(botA, botB, orders, leg): one leg, seats fixed for the leg.
// botA sits in seat A, botB in seat B for this leg.
export function playDuelLeg(botA, botB, orders, leg, seed) {
  let capA = DUEL_START_CAPACITY;
  let capB = DUEL_START_CAPACITY;
  let scoreA = 0;
  let scoreB = 0;
  const entries = [];
  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    const ordersLeft = orders.length - i;
    const stateA = { size: order.size, ceiling: order.ceiling, cost: order.cost, capacity: capA, ordersLeft, orderIndex: i, leg, seed, botName: botA.name };
    const stateB = { size: order.size, ceiling: order.ceiling, cost: order.cost, capacity: capB, ordersLeft, orderIndex: i, leg, seed, botName: botB.name };
    const rawA = callBotSafely(botA, stateA);
    const rawB = callBotSafely(botB, stateB);
    const bidA = rawA.bid;
    const bidB = rawB.bid;
    const checkA = validateBid(bidA, order, capA);
    const checkB = validateBid(bidB, order, capB);
    if (rawA.invalidReason) checkA.reason = rawA.invalidReason;
    if (rawB.invalidReason) checkB.reason = rawB.invalidReason;
    let winner = null; // 'A' | 'B' | null
    let points = 0;
    let why = '';
    if (checkA.valid && checkB.valid) {
      if (bidA < bidB) { winner = 'A'; points = bidA - order.cost; }
      else if (bidB < bidA) { winner = 'B'; points = bidB - order.cost; }
      else { winner = 'A'; points = bidA - order.cost; why = `Seri ${bidA} = ${bidB} — prioritas kursi A menang.`; }
    } else if (checkA.valid) { winner = 'A'; points = bidA - order.cost; }
    else if (checkB.valid) { winner = 'B'; points = bidB - order.cost; }
    if (winner === 'A') {
      capA -= order.size; scoreA += points;
      if (!why) why = `Bid A ${bidA} terendah & valid → A menang +${points} poin.`;
    } else if (winner === 'B') {
      capB -= order.size; scoreB += points;
      if (!why) why = `Bid B ${bidB} terendah & valid → B menang +${points} poin.`;
    } else {
      why = 'Tidak ada bid valid — pesanan tidak jatuh ke siapa pun.';
    }
    entries.push({
      leg, orderIndex: i, orderNo: i + 1, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bidA, bidB, validA: checkA.valid, validB: checkB.valid,
      reasonA: checkA.reason, reasonB: checkB.reason,
      winner, points, why, scoreA, scoreB, capA, capB,
    });
  }
  return { leg, entries, scoreA, scoreB, capA, capB };
}

// playDuel(botA, botB, seed): the full duel — leg 1 (A vs B) then leg 2
// (B vs A, same 30 orders, fresh capacity). Returns the complete duel log.
export function playDuel(botA, botB, seed) {
  const orders = generateDuelOrders(seed);
  const leg1 = playDuelLeg(botA, botB, orders, 1, seed);
  const leg2 = playDuelLeg(botB, botA, orders, 2, seed);
  // Leg 2 is played with seats swapped: leg2.scoreA belongs to botB, leg2.scoreB to botA.
  const totalA = leg1.scoreA + leg2.scoreB;
  const totalB = leg1.scoreB + leg2.scoreA;
  const winner = totalA > totalB ? botA.name : totalB > totalA ? botB.name : null;
  const log = {
    game: 'BotArena', version: 1, seed: Number(seed) >>> 0,
    botA: botA.name, botB: botB.name,
    orders, leg1, leg2,
    totalA, totalB, winner,
    result: winner === null ? 'draw' : `${winner} menang`,
  };
  log.hash = duelLogHash(log);
  return log;
}

// duelLogHash(log): short FNV-1a hash of the canonical duel log (8 hex chars).
export function duelLogHash(log) {
  const canonical = JSON.stringify({
    seed: log.seed, botA: log.botA, botB: log.botB,
    orders: log.orders,
    leg1: log.leg1.entries, leg2: log.leg2.entries,
    totalA: log.totalA, totalB: log.totalB,
  });
  return fnv1aHex(canonical);
}

// duelWinnerName(log): the duel winner's bot name, or null on a draw.
export function duelWinnerName(log) {
  if (log.totalA > log.totalB) return log.botA;
  if (log.totalB > log.totalA) return log.botB;
  return null;
}

// legScoreForBot(log, botName, leg): that bot's score in one leg.
export function legScoreForBot(log, botName, leg) {
  const l = leg === 1 ? log.leg1 : log.leg2;
  if (leg === 1) return botName === log.botA ? l.scoreA : l.scoreB;
  return botName === log.botA ? l.scoreB : l.scoreA; // leg 2 seats are swapped
}
