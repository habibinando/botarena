// BotArena — logic tests (node tests/logic.mjs)
// Covers the duel rules exactly: bid validity, lowest-bid wins, seat-A
// tiebreak, seat swap, scoring, capacity spend, no-valid-bid orders,
// draws, determinism (log + hash), all 5 bots, round-robin math, version
// comparison diff detection, and full 30-order duels in both legs.
import { generateDuelOrders, fnv1aHex, DUEL_START_CAPACITY } from '../game/src/orderGenerator.js';
import { validateBid, playDuel, playDuelLeg, duelLogHash, duelWinnerName } from '../game/src/duelEngine.js';
import { getBot, listBots, registerBot, callBotSafely } from '../game/src/botInterface.js';
import '../game/src/botSprint.js';
import '../game/src/botMarge.js';
import '../game/src/botTaktik.js';
import '../game/src/botTaktikV2.js';
import '../game/src/botZufall.js';
import { computeLeaderboard } from '../game/src/leaderboard.js';
import { compareBotVersions } from '../game/src/versionCompare.js';
import { exportDuelLog, importDuelLog } from '../game/src/duelLog.js';
import { createReplay, replayStep, replayExplainOrder } from '../game/src/replay.js';
import { stagedArenaState, stagedReplayState, stagedLeaderboardState, stagedCompareState } from '../game/src/shots.js';

let pass = 0;
let fail = 0;
const failures = [];
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; failures.push(name); console.error(`FAIL: ${name}`); }
}
function eq(name, a, b) { check(name, a === b); if (a !== b) console.error(`   got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); }

const sprint = getBot('Sprint');
const marge = getBot('Marge');
const taktik = getBot('Taktik');
const taktik2 = getBot('Taktik v2');
const zufall = getBot('Zufall-fix');

// --- order generation ---
{
  const o1 = generateDuelOrders(42);
  eq('orders: exactly 30', o1.length, 30);
  check('orders: size in 1..5', o1.every((o) => o.size >= 1 && o.size <= 5));
  check('orders: ceiling in 8..28', o1.every((o) => o.ceiling >= 8 && o.ceiling <= 28));
  check('orders: cost = 3 x size', o1.every((o) => o.cost === 3 * o.size));
  const o2 = generateDuelOrders(42);
  eq('orders: same seed -> identical JSON', JSON.stringify(o1), JSON.stringify(o2));
  check('orders: different seed -> different orders', JSON.stringify(generateDuelOrders(43)) !== JSON.stringify(o1));
  check('orders: all 30 distinct-ish (not all equal)', new Set(o1.map((o) => `${o.size}/${o.ceiling}`)).size > 10);
}

// --- bid validity ---
{
  const order = { size: 3, ceiling: 20, cost: 9 };
  check('valid: bid above cost, within ceiling, capacity ok', validateBid(10, order, 24).valid);
  check('valid: bid == ceiling is valid', validateBid(20, order, 24).valid);
  check('invalid: bid == cost (must be > cost)', !validateBid(9, order, 24).valid);
  check('invalid: bid below cost', !validateBid(5, order, 24).valid);
  check('invalid: bid above ceiling', !validateBid(21, order, 24).valid);
  check('invalid: insufficient capacity', !validateBid(10, order, 2).valid);
  check('invalid: capacity exactly size is ok', validateBid(10, order, 3).valid);
  check('invalid: pass is not valid (goes to nobody)', !validateBid(null, order, 24).valid);
  check('invalid: non-integer bid', !validateBid(10.5, order, 24).valid);
  check('reason: below-cost reason mentions cost', validateBid(5, order, 24).reason.includes('9'));
  check('reason: above-ceiling reason mentions ceiling', validateBid(21, order, 24).reason.includes('20'));
  check('reason: capacity reason mentions capacity', validateBid(10, order, 2).reason.includes('2'));
  // Impossible order: cost+1 > ceiling (size 5, ceiling 8..14) -> no valid bid possible.
  const impossible = { size: 5, ceiling: 10, cost: 15 };
  check('invalid: cost+1 above ceiling -> no valid bid exists', !validateBid(16, impossible, 24).valid && !validateBid(15, impossible, 24).valid);
}

// --- lowest bid wins / tiebreak / scoring / capacity ---
{
  const lowBot = { name: 'Low', fn: () => 10 };
  const highBot = { name: 'High', fn: () => 15 };
  const orders = [{ index: 0, size: 2, ceiling: 28, cost: 6 }];
  const leg = playDuelLeg(lowBot, highBot, orders, 1, 1);
  eq('lowest bid wins', leg.entries[0].winner, 'A');
  eq('winner earns bid - cost', leg.entries[0].points, 4);
  eq('winner capacity spent', leg.entries[0].capA, 22);
  eq('loser capacity untouched', leg.entries[0].capB, 24);
  const leg2 = playDuelLeg(highBot, lowBot, orders, 1, 1);
  eq('lowest bid wins from seat B too', leg2.entries[0].winner, 'B');
  eq('seat B winner earns bid - cost', leg2.entries[0].points, 4);

  // Tie: seat A wins.
  const tieA = { name: 'TieA', fn: () => 12 };
  const tieB = { name: 'TieB', fn: () => 12 };
  const tieLeg = playDuelLeg(tieA, tieB, orders, 1, 1);
  eq('tie: seat A wins', tieLeg.entries[0].winner, 'A');
  check('tie: reason names seat A priority', tieLeg.entries[0].why.includes('kursi A'));

  // No valid bid: nobody wins, nothing spent.
  const passBot = { name: 'Pass', fn: () => null };
  const noBidLeg = playDuelLeg(passBot, passBot, orders, 1, 1);
  eq('no valid bid: nobody wins', noBidLeg.entries[0].winner, null);
  eq('no valid bid: 0 points', noBidLeg.entries[0].points, 0);
  eq('no valid bid: capacity untouched', noBidLeg.entries[0].capA, 24);
  eq('no valid bid: score 0', noBidLeg.scoreA, 0);

  // Invalid bid loses to a valid one, even if lower.
  const cheatBot = { name: 'Cheat', fn: () => 5 }; // below cost 6
  const okBot = { name: 'Ok', fn: () => 20 };
  const invLeg = playDuelLeg(cheatBot, okBot, orders, 1, 1);
  eq('invalid low bid loses to valid bid', invLeg.entries[0].winner, 'B');
  check('invalid bid marked invalid', invLeg.entries[0].validA === false);
}

// --- seat swap / full duel ---
{
  const duel = playDuel(sprint, marge, 20261222);
  eq('duel: leg 1 has 30 entries', duel.leg1.entries.length, 30);
  eq('duel: leg 2 has 30 entries', duel.leg2.entries.length, 30);
  eq('duel: same 30 orders in both legs', JSON.stringify(duel.orders), JSON.stringify(generateDuelOrders(20261222)));
  check('duel: leg 2 entries use same orders as leg 1', duel.leg2.entries.every((e, i) => e.size === duel.leg1.entries[i].size && e.ceiling === duel.leg1.entries[i].ceiling));
  check('duel: totals are sums of leg scores with seats swapped',
    duel.totalA === duel.leg1.scoreA + duel.leg2.scoreB && duel.totalB === duel.leg1.scoreB + duel.leg2.scoreA);
  check('duel: capacity never negative', [...duel.leg1.entries, ...duel.leg2.entries].every((e) => e.capA >= 0 && e.capB >= 0));
  check('duel: capacity only decreases by order size on win', duel.leg1.entries.every((e, i) => {
    const prev = i === 0 ? DUEL_START_CAPACITY : duel.leg1.entries[i - 1].capA;
    return e.capA === prev || e.capA === prev - e.size;
  }));
  check('duel: winner field consistent with totals', (duel.winner === null) === (duel.totalA === duel.totalB));
  eq('duelWinnerName matches winner field', duelWinnerName(duel), duel.winner);
  check('duel: hash is 8 hex chars', /^[0-9a-f]{8}$/.test(duel.hash));
  eq('duel: hash recomputes', duelLogHash(duel), duel.hash);
  check('duel: score entries are running totals', duel.leg1.entries.every((e, i) => {
    const prev = i === 0 ? 0 : duel.leg1.entries[i - 1].scoreA;
    return e.scoreA === prev + (e.winner === 'A' ? e.points : 0);
  }));
}

// --- draw on equal totals ---
{
  const same = { name: 'Same', fn: (s) => s.cost + 1 };
  const duel = playDuel(same, same, 777);
  eq('identical bots: draw', duel.totalA, duel.totalB);
  eq('identical bots: winner null', duel.winner, null);
  eq('identical bots: result draw', duel.result, 'draw');
}

// --- determinism ---
{
  const d1 = playDuel(sprint, zufall, 12345);
  const d2 = playDuel(sprint, zufall, 12345);
  eq('determinism: identical duel log JSON', JSON.stringify(d1), JSON.stringify(d2));
  eq('determinism: identical hash', d1.hash, d2.hash);
  const d3 = playDuel(sprint, zufall, 12346);
  check('determinism: different seed -> different log', JSON.stringify(d1) !== JSON.stringify(d3));
  check('determinism: hash fn stable', fnv1aHex('abc') === fnv1aHex('abc'));
  check('determinism: hash fn differs on input', fnv1aHex('abc') !== fnv1aHex('abd'));
}

// --- all 5 bots deterministic + genuinely different ---
{
  check('bots: 5 built-in bots registered', listBots().length === 5);
  for (const bot of listBots()) {
    const a = playDuel(bot, sprint, 999);
    const b = playDuel(bot, sprint, 999);
    check(`bots: ${bot.name} deterministic across runs`, JSON.stringify(a) === JSON.stringify(b));
  }
  const results = {};
  for (const bot of listBots()) {
    results[bot.name] = JSON.stringify(playDuel(bot, marge, 555).leg1.entries.map((e) => [e.bidA, e.bidB]));
  }
  const uniq = new Set(Object.values(results));
  check('bots: strategies produce different bid patterns', uniq.size >= 4);
  // Sprint always bids cost+1 when possible; Marge never bids cost+1 when headroom allows more.
  const s = sprint.fn({ size: 2, ceiling: 28, cost: 6, capacity: 24, ordersLeft: 30, orderIndex: 0, leg: 1, seed: 1, botName: 'Sprint' });
  eq('Sprint bids cost+1', s, 7);
  const m = marge.fn({ size: 2, ceiling: 28, cost: 6, capacity: 24, ordersLeft: 30, orderIndex: 0, leg: 1, seed: 1, botName: 'Marge' });
  check('Marge bids above cost+1 when headroom exists', m > 7);
  const t1 = taktik.fn({ size: 4, ceiling: 28, cost: 12, capacity: 10, ordersLeft: 20, orderIndex: 10, leg: 1, seed: 1, botName: 'Taktik' });
  eq('Taktik v1 passes big order when capacity scarce', t1, null);
  const t2 = taktik2.fn({ size: 3, ceiling: 28, cost: 9, capacity: 10, ordersLeft: 20, orderIndex: 10, leg: 1, seed: 1, botName: 'Taktik v2' });
  eq('Taktik v2 passes size>=3 when capacity scarce (v1 would bid)', t2, null);
  const t1b = taktik.fn({ size: 2, ceiling: 28, cost: 6, capacity: 10, ordersLeft: 20, orderIndex: 10, leg: 1, seed: 1, botName: 'Taktik' });
  check('Taktik v1 bids small order when capacity scarce', t1b === 7);
  const z1 = zufall.fn({ size: 2, ceiling: 28, cost: 6, capacity: 24, ordersLeft: 30, orderIndex: 0, leg: 1, seed: 42, botName: 'Zufall-fix' });
  const z2 = zufall.fn({ size: 2, ceiling: 28, cost: 6, capacity: 24, ordersLeft: 30, orderIndex: 0, leg: 1, seed: 42, botName: 'Zufall-fix' });
  eq('Zufall-fix deterministic per seed+order', z1, z2);
  check('Zufall-fix bid in valid range or pass', z1 === null || (z1 > 6 && z1 <= 28));
  // callBotSafely: non-integer / throwing bot -> pass.
  const bad = callBotSafely({ name: 'Bad', fn: () => 7.5 }, { size: 1, ceiling: 20, cost: 3, capacity: 24, ordersLeft: 1, orderIndex: 0, leg: 1, seed: 1, botName: 'Bad' });
  check('callBotSafely: non-integer -> pass with reason', bad.bid === null && !!bad.invalidReason);
  const throwing = callBotSafely({ name: 'Throw', fn: () => { throw new Error('boom'); } }, { size: 1, ceiling: 20, cost: 3, capacity: 24, ordersLeft: 1, orderIndex: 0, leg: 1, seed: 1, botName: 'Throw' });
  check('callBotSafely: throwing bot -> pass with reason', throwing.bid === null && throwing.invalidReason.includes('boom'));
  // registerBot works for a custom bot.
  registerBot('UjiBot', (st) => st.cost + 1, 'bot uji');
  check('registerBot: custom bot retrievable', getBot('UjiBot') !== undefined);
  check('registerBot: custom bot plays a duel', playDuel(getBot('UjiBot'), sprint, 5).leg1.entries.length === 30);
}

// --- round-robin math ---
{
  const bots = [sprint, marge, taktik, taktik2, zufall];
  const lb = computeLeaderboard(bots, [7, 42, 99]);
  eq('leaderboard: 60 duels (10 pairs x 2 seats x 3 seeds)', lb.totalDuels, 60);
  eq('leaderboard: 5 rows', lb.rows.length, 5);
  for (const r of lb.rows) {
    eq(`leaderboard: ${r.name} played 24`, r.played, 24);
    check(`leaderboard: ${r.name} W+D+L = played`, r.wins + r.draws + r.losses === r.played);
    eq(`leaderboard: ${r.name} points = 3W + D`, r.points, r.wins * 3 + r.draws);
    check(`leaderboard: ${r.name} avgScore consistent`, Math.abs(r.avgScore - r.scoreFor / r.played) < 1e-9);
  }
  check('leaderboard: total wins == total losses', lb.rows.reduce((a, r) => a + r.wins, 0) === lb.rows.reduce((a, r) => a + r.losses, 0));
  check('leaderboard: total points consistent', lb.rows.reduce((a, r) => a + r.points, 0) === lb.rows.reduce((a, r) => a + (r.wins * 3 + r.draws), 0));
  check('leaderboard: sorted by points desc', lb.rows.every((r, i) => i === 0 || lb.rows[i - 1].points >= r.points));
  check('leaderboard: every duel has 60 entries', lb.duels.every((d) => d.leg1.entries.length === 30 && d.leg2.entries.length === 30));
}

// --- version comparison ---
{
  const cmp = compareBotVersions(taktik, taktik2, [sprint, marge, zufall]);
  eq('compare: 9 summaries (3 opponents x 3 seeds)', cmp.summaries.length, 9);
  check('compare: summaries carry both scores', cmp.summaries.every((s) => typeof s.scoreX === 'number' && typeof s.scoreY === 'number'));
  check('compare: totalDiff = sum of diffs', cmp.totalDiff === cmp.summaries.reduce((a, s) => a + s.diff, 0));
  check('compare: v1 vs v2 differ on at least one order', cmp.changedOrders.length > 0);
  check('compare: changed orders have old != new outcome',
    cmp.changedOrders.every((c) => c.oldWinner !== c.newWinner || c.oldPoints !== c.newPoints));
  check('compare: changed orders reference real seeds/opponents',
    cmp.changedOrders.every((c) => [101, 202, 303].includes(c.seed) && ['Sprint', 'Marge', 'Zufall-fix'].includes(c.opponent)));
  check('compare: changed orders have leg 1 or 2 and order 1..30',
    cmp.changedOrders.every((c) => (c.leg === 1 || c.leg === 2) && c.orderNo >= 1 && c.orderNo <= 30));
}

// --- duel log export/import ---
{
  const duel = playDuel(sprint, marge, 31337);
  const json = exportDuelLog(duel);
  const back = importDuelLog(json);
  check('duelLog: import round-trips, hash ok', back.hashOk && back.log.hash === duel.hash);
  eq('duelLog: imported log identical', JSON.stringify(back.log), JSON.stringify(duel));
  const tampered = JSON.parse(json);
  tampered.totalA += 100;
  let threw = false;
  try { const r = importDuelLog(JSON.stringify(tampered)); check('duelLog: tampered log detected by hash', r.hashOk === false); }
  catch { threw = true; }
  check('duelLog: tampered log does not throw, reports hash mismatch', !threw);
  let badThrew = false;
  try { importDuelLog('bukan json'); } catch { badThrew = true; }
  check('duelLog: invalid JSON throws', badThrew);
  let shortThrew = false;
  try { importDuelLog(JSON.stringify({ game: 'BotArena', orders: [] })); } catch { shortThrew = true; }
  check('duelLog: incomplete log throws', shortThrew);
}

// --- replay ---
{
  const rp = createReplay(sprint, marge, 20261222);
  eq('replay: 60 steps', rp.steps.length, 60);
  eq('replay: step 0 is leg 1 order 1', replayStep(rp, 0).orderNo, 1);
  eq('replay: step 0 leg 1', replayStep(rp, 0).leg, 1);
  eq('replay: step 30 is leg 2 order 1', replayStep(rp, 30).leg, 2);
  eq('replay: step 30 order 1', replayStep(rp, 30).orderNo, 1);
  eq('replay: out of range -> null', replayStep(rp, 60), null);
  eq('replay: cursor -1 -> null', replayStep(rp, -1), null);
  const lines = replayExplainOrder(replayStep(rp, 0), rp.log);
  check('replay: explanation mentions bid/cost/ceiling', lines.join(' ').includes('plafon') && lines.join(' ').includes('biaya'));
  eq('replay: log hash matches live duel', rp.log.hash, playDuel(sprint, marge, 20261222).hash);
}

// --- staged shot states ---
{
  const arena = stagedArenaState();
  check('shots: cover staged duel exists', arena.log && arena.log.leg1.entries.length === 30);
  eq('shots: cover cursor mid-duel', arena.cursor, 13);
  const rp = stagedReplayState();
  eq('shots: replay staged cursor', rp.cursor, 11);
  check('shots: replay staged has 60 steps', rp.steps.length === 60);
  const lb = stagedLeaderboardState([sprint, marge, taktik, taktik2, zufall]);
  eq('shots: leaderboard staged 60 duels', lb.totalDuels, 60);
  const cmp = stagedCompareState();
  check('shots: compare staged has summaries', cmp.summaries.length === 9);
  check('shots: compare staged lists changed orders', cmp.changedOrders.length > 0);
}

// --- full duel completes for every bot pair ---
{
  const bots = listBots().filter((b) => b.name !== 'UjiBot');
  let allOk = true;
  for (const a of bots) for (const b of bots) {
    const d = playDuel(a, b, 2024);
    if (d.leg1.entries.length !== 30 || d.leg2.entries.length !== 30) allOk = false;
  }
  check('full duels: every bot pair completes 30+30 orders', allOk);
}

console.log(`\nBotArena logic tests: ${pass} passed, ${fail} failed (${pass + fail} total)`);
if (fail > 0) { console.error('Failures:', failures.join(', ')); process.exit(1); }
