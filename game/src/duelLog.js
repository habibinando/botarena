// BotArena — duelLog.js
// JSON export and import of a full duel log (the developer page feature).
// exportDuelLog(log) -> a JSON string; importDuelLog(text) -> a validated
// log object (throws on bad input). The hash inside the log is re-checked
// on import so a tampered log is caught.
import { duelLogHash } from './duelEngine.js';

// exportDuelLog(log): serialise a finished duel log for download / copy.
export function exportDuelLog(log) {
  return JSON.stringify(log, null, 2);
}

// importDuelLog(text): parse + validate an exported duel log.
// Returns { log, hashOk } — hashOk is false when the log was edited.
export function importDuelLog(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(`JSON tidak valid: ${err.message}`);
  }
  if (!parsed || parsed.game !== 'BotArena') throw new Error('Bukan log duel BotArena (field game hilang).');
  if (!Array.isArray(parsed.orders) || parsed.orders.length !== 30) throw new Error('Log harus memuat 30 pesanan.');
  if (!parsed.leg1 || !Array.isArray(parsed.leg1.entries) || parsed.leg1.entries.length !== 30) throw new Error('Leg 1 log tidak lengkap (30 entri).');
  if (!parsed.leg2 || !Array.isArray(parsed.leg2.entries) || parsed.leg2.entries.length !== 30) throw new Error('Leg 2 log tidak lengkap (30 entri).');
  if (typeof parsed.seed !== 'number' || typeof parsed.botA !== 'string' || typeof parsed.botB !== 'string') {
    throw new Error('Log kehilangan seed / nama bot.');
  }
  const recomputed = duelLogHash(parsed);
  return { log: parsed, hashOk: recomputed === parsed.hash, recomputedHash: recomputed };
}

// downloadDuelLog(log, filename): trigger a browser download of the log.
export function downloadDuelLog(log, filename) {
  const blob = new Blob([exportDuelLog(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `botarena-duel-${log.seed}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
