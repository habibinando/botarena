// BotArena — shots.js
// Staged states for the 4 screenshots (?shot=cover|replay|leaderboard|compare).
// Every state is produced by the real duel engine / leaderboard / compare
// code — nothing is faked, only the seed and the cursor are chosen.
import { getBot } from './botInterface.js';
import { playDuel } from './duelEngine.js';
import { createReplay } from './replay.js';
import { computeLeaderboard } from './leaderboard.js';
import { compareBotVersions } from './versionCompare.js';

// stagedArenaState(): cover — Sprint vs Marge, seed 20261222, mid-duel
// (leg 1, order 14 played: cursor 13), scores and capacities visible.
export function stagedArenaState() {
  const log = playDuel(getBot('Sprint'), getBot('Marge'), 20261222);
  return { log, cursor: 13 };
}

// stagedReplayState(): replay — same duel, stepped to order 12 of leg 1.
export function stagedReplayState() {
  const replay = createReplay(getBot('Sprint'), getBot('Marge'), 20261222);
  replay.cursor = 11;
  return replay;
}

// stagedLeaderboardState(): full round-robin of all 5 built-in bots.
export function stagedLeaderboardState(bots) {
  return computeLeaderboard(bots);
}

// stagedCompareState(): Taktik v1 vs Taktik v2 against Sprint, Marge,
// Zufall-fix on seeds 101/202/303.
export function stagedCompareState() {
  return compareBotVersions(
    getBot('Taktik'), getBot('Taktik v2'),
    [getBot('Sprint'), getBot('Marge'), getBot('Zufall-fix')],
  );
}
