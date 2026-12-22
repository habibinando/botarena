// BotArena — leaderboard.js
// Round-robin leaderboard (Klasemen): every built-in bot plays every other
// bot, both seat orders, on the same seeds, through the real duel engine.
// League points: 3 per win, 1 per draw. Averages are per-duel totals.
import { playDuel } from './duelEngine.js';

export const LEADERBOARD_SEEDS = [7, 42, 99];

// computeLeaderboard(bots, seeds, onProgress): full round-robin.
// Returns { rows, duels, totalDuels } where rows are sorted by points,
// then average score, then wins.
export function computeLeaderboard(bots, seeds = LEADERBOARD_SEEDS, onProgress) {
  const stats = new Map();
  for (const b of bots) {
    stats.set(b.name, { name: b.name, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0 });
  }
  const duels = [];
  let done = 0;
  const total = bots.length * (bots.length - 1) * seeds.length; // each unordered pair, both seat orders, each seed
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        // Seat order 1: bots[i] = A, bots[j] = B.
        const d1 = playDuel(bots[i], bots[j], seed);
        recordDuel(stats, d1);
        duels.push(d1); done++;
        if (onProgress) onProgress(done, total);
        // Seat order 2: bots[j] = A, bots[i] = B (same seed, swapped seats).
        const d2 = playDuel(bots[j], bots[i], seed);
        recordDuel(stats, d2);
        duels.push(d2); done++;
        if (onProgress) onProgress(done, total);
      }
    }
  }
  const rows = [...stats.values()].map((r) => ({
    ...r,
    avgScore: r.played ? r.scoreFor / r.played : 0,
    avgAgainst: r.played ? r.scoreAgainst / r.played : 0,
  }));
  rows.sort((a, b) => b.points - a.points || b.avgScore - a.avgScore || b.wins - a.wins || a.name.localeCompare(b.name));
  return { rows, duels, totalDuels: duels.length };
}

function recordDuel(stats, duel) {
  const a = stats.get(duel.botA);
  const b = stats.get(duel.botB);
  a.played++; b.played++;
  a.scoreFor += duel.totalA; a.scoreAgainst += duel.totalB;
  b.scoreFor += duel.totalB; b.scoreAgainst += duel.totalA;
  if (duel.totalA > duel.totalB) { a.wins++; b.losses++; a.points += 3; }
  else if (duel.totalB > duel.totalA) { b.wins++; a.losses++; b.points += 3; }
  else { a.draws++; b.draws++; a.points += 1; b.points += 1; }
}
