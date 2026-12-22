// BotArena — versionCompare.js
// Version comparison (Banding Versi): run bot version X and version Y
// against the same three opponents on the same seeds, through the real
// duel engine, and list every order where the result changed.
import { playDuel } from './duelEngine.js';

export const COMPARE_SEEDS = [101, 202, 303];

// compareBotVersions(botX, botY, opponents, seeds): for each opponent and
// seed, duel X vs opponent and Y vs opponent, then diff them order by order.
// A changed order = same leg + order number, but a different winner or a
// different points total for the compared bot.
// Returns { summaries, changedOrders, totalDiff }.
export function compareBotVersions(botX, botY, opponents, seeds = COMPARE_SEEDS) {
  const summaries = [];
  const changedOrders = [];
  let totalDiff = 0;
  for (const opp of opponents) {
    for (const seed of seeds) {
      const duelX = playDuel(botX, opp, seed);
      const duelY = playDuel(botY, opp, seed);
      const scoreX = duelScoreFor(duelX, botX.name);
      const scoreY = duelScoreFor(duelY, botY.name);
      const diff = scoreY - scoreX;
      totalDiff += diff;
      summaries.push({
        opponent: opp.name, seed,
        scoreX, scoreY, diff,
        winnerX: duelX.winner, winnerY: duelY.winner,
        hashX: duelX.hash, hashY: duelY.hash,
      });
      for (const legNo of [1, 2]) {
        const entriesX = legNo === 1 ? duelX.leg1.entries : duelX.leg2.entries;
        const entriesY = legNo === 1 ? duelY.leg1.entries : duelY.leg2.entries;
        for (let k = 0; k < entriesX.length; k++) {
          const ex = entriesX[k];
          const ey = entriesY[k];
          const winnerX = entryWinnerForBot(ex, duelX, botX.name);
          const winnerY = entryWinnerForBot(ey, duelY, botY.name);
          const pointsX = entryPointsForBot(ex, duelX, botX.name);
          const pointsY = entryPointsForBot(ey, duelY, botY.name);
          if (winnerX !== winnerY || pointsX !== pointsY) {
            changedOrders.push({
              seed, opponent: opp.name, leg: legNo, orderNo: ex.orderNo,
              size: ex.size, ceiling: ex.ceiling, cost: ex.cost,
              oldWinner: winnerX, newWinner: winnerY,
              oldPoints: pointsX, newPoints: pointsY,
              oldBid: entryBidForBot(ex, duelX, botX.name),
              newBid: entryBidForBot(ey, duelY, botY.name),
            });
          }
        }
      }
    }
  }
  return { summaries, changedOrders, totalDiff };
}

function duelScoreFor(duel, botName) {
  return botName === duel.botA ? duel.totalA : duel.totalB;
}

// entryWinnerForBot: 'bot' if the compared bot won this order, 'lawan' if
// the opponent won it, 'tak-ada' if nobody won it.
function entryWinnerForBot(entry, duel, botName) {
  if (!entry.winner) return 'tak-ada';
  const seatOfBot = botName === duel.botA ? 'A' : 'B';
  return entry.winner === seatOfBot ? 'bot' : 'lawan';
}

function entryPointsForBot(entry, duel, botName) {
  if (!entry.winner) return 0;
  const seatOfBot = botName === duel.botA ? 'A' : 'B';
  return entry.winner === seatOfBot ? entry.points : 0;
}

function entryBidForBot(entry, duel, botName) {
  const seatOfBot = botName === duel.botA ? 'A' : 'B';
  return seatOfBot === 'A' ? entry.bidA : entry.bidB;
}
