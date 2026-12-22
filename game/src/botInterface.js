// BotArena — botInterface.js
// The bot interface every bot (built-in or user-added) implements.
// A bot is a JavaScript function receiving the VISIBLE state only and
// returning one hidden integer bid, or null to pass.
//   bidBot(visibleState) -> integer bid | null (pass)
// visibleState: { size, ceiling, cost, capacity, ordersLeft, orderIndex,
//                 leg, seed, botName }
//   size       — this order's size in capacity units (1..5)
//   ceiling    — this order's price ceiling in points (8..28)
//   cost       — this bot's cost for the order: 3 points x size
//   capacity   — this bot's own remaining capacity (starts at 24 per leg)
//   ordersLeft — orders still to play in this leg, including this one
//   orderIndex — 0-based order number in the leg (0..29)
//   leg        — 1 or 2 (leg 2 swaps the seats)
//   seed       — the duel seed (so a bot can seed its own randomness)
//   botName    — the bot's own registered name
// A bot NEVER sees the opponent's capacity, the opponent's bid, or future
// orders. Return contract: an integer, or null to pass. Anything else is
// treated as a pass and logged as invalid.

export const BOT_INTERFACE_DOC = `function bidBot(state) {
  // state = { size, ceiling, cost, capacity, ordersLeft,
  //           orderIndex, leg, seed, botName }
  // return an integer bid, or null to pass
}`;

const botRegistry = new Map();

// registerBot(name, fn, description): add a bot to the arena. The function
// must be deterministic: same visible state -> same bid.
export function registerBot(name, fn, description = '') {
  if (typeof name !== 'string' || !name.trim()) throw new Error('Nama bot harus teks tidak kosong.');
  if (typeof fn !== 'function') throw new Error('Bot harus sebuah fungsi.');
  botRegistry.set(name, { name, fn, description });
  return botRegistry.get(name);
}

export function getBot(name) { return botRegistry.get(name); }
export function listBots() { return [...botRegistry.values()]; }
export function botNames() { return [...botRegistry.keys()]; }
export function hasBot(name) { return botRegistry.has(name); }

// callBotSafely(bot, state): invoke a bot and normalise its answer.
// Returns { bid, invalidReason } — bid is an integer or null (pass).
export function callBotSafely(bot, state) {
  let raw;
  try {
    raw = bot.fn(state);
  } catch (err) {
    return { bid: null, invalidReason: `Bot error: ${err && err.message ? err.message : 'error'}` };
  }
  if (raw === null || raw === undefined) return { bid: null, invalidReason: null };
  if (typeof raw !== 'number' || !Number.isInteger(raw)) {
    return { bid: null, invalidReason: `Bid bukan bilangan bulat (${String(raw)})` };
  }
  return { bid: raw, invalidReason: null };
}
