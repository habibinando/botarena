// BotArena — renderArena.js
// Rendering for all five screens: Arena, Replay, Klasemen (leaderboard),
// Banding Versi (version comparison) and Pengembang (developer page).
// Every table is drawn from a real duel log produced by duelEngine.js.
import { replayExplainOrder } from './replay.js';

export function esc(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function bidCell(bid, valid) {
  if (bid === null || bid === undefined) return '<span class="muted">PASS</span>';
  return valid ? `<b>${bid}</b>` : `<b style="color:#ff7a7a">${bid} ✗</b>`;
}

function winnerCell(step, log) {
  if (!step.winner) return '<span class="muted">— tak ada —</span>';
  const name = step.winner === 'A' ? (step.leg === 1 ? log.botA : log.botB) : (step.leg === 1 ? log.botB : log.botA);
  return `<span class="win-badge ${step.winner.toLowerCase()}">${esc(name)} (kursi ${step.winner})</span>`;
}

// renderArenaTable(log, cursor): the 60-step duel history; cursor is the
// flat step index (0..59) currently shown, or -1 before the duel starts.
export function renderArenaTable(log, cursor) {
  if (!log) return '<tr><td colspan="12" class="muted">Belum ada duel.</td></tr>';
  const steps = [...log.leg1.entries, ...log.leg2.entries];
  return steps.map((s, i) => {
    const cls = i === cursor ? 'current' : s.winner === 'A' ? 'win-a' : s.winner === 'B' ? 'win-b' : 'nobody';
    return `<tr class="${cls}"><td>${s.orderNo}</td><td>${s.leg}</td><td>${s.size}</td><td>${s.ceiling}</td><td>${s.cost}</td>` +
      `<td>${bidCell(s.bidA, s.validA)}</td><td>${bidCell(s.bidB, s.validB)}</td>` +
      `<td>${winnerCell(s, log)}</td><td class="num">${s.winner ? '+' + s.points : '0'}</td>` +
      `<td class="num">${s.scoreA}–${s.scoreB}</td><td class="num">${s.capA}–${s.capB}</td>` +
      `<td>${esc(s.why)}</td></tr>`;
  }).join('');
}

// renderArenaOrderDetail(step, log): the current order, explained in full.
export function renderArenaOrderDetail(step, log) {
  if (!step) return '<p>Pilih dua bot lalu tekan <b>Duel Baru</b>. Setiap pesanan menampilkan bid kedua bot, pemenang, dan alasannya.</p>';
  const lines = replayExplainOrder(step, log);
  return `<p class="big">Leg ${step.leg} · Pesanan #${step.orderNo} dari 30 — ukuran ${step.size}, plafon ${step.ceiling}, biaya ${step.cost}</p>` +
    lines.map((l) => `<p>${esc(l)}</p>`).join('');
}

// renderReplayTable(replay, cursor): same history, replay flavour.
export function renderReplayTable(replay, cursor) {
  if (!replay) return '<tr><td colspan="11" class="muted">Belum ada replay.</td></tr>';
  const log = replay.log;
  return replay.steps.map((s, i) => {
    const cls = i === cursor ? 'current' : s.winner === 'A' ? 'win-a' : s.winner === 'B' ? 'win-b' : 'nobody';
    return `<tr class="${cls}"><td>${s.orderNo}</td><td>${s.leg}</td><td>${s.size}</td><td>${s.ceiling}</td><td>${s.cost}</td>` +
      `<td>${bidCell(s.bidA, s.validA)}</td><td>${bidCell(s.bidB, s.validB)}</td>` +
      `<td>${winnerCell(s, log)}</td><td class="num">${s.winner ? '+' + s.points : '0'}</td>` +
      `<td class="num">${s.scoreA}–${s.scoreB}</td><td>${esc(s.why)}</td></tr>`;
  }).join('');
}

// renderLeaderboardRows(result): klasemen rows, already sorted.
export function renderLeaderboardRows(result) {
  if (!result) return '<tr><td colspan="9" class="muted">Klasemen belum dihitung — tekan tombol di atas.</td></tr>';
  return result.rows.map((r, i) => `<tr${i === 0 ? ' class="win-a"' : ''}><td>${i + 1}</td><td><b>${esc(r.name)}</b></td>` +
    `<td class="num">${r.played}</td><td class="num">${r.wins}</td><td class="num">${r.draws}</td><td class="num">${r.losses}</td>` +
    `<td class="num"><b>${r.points}</b></td><td class="num">${r.avgScore.toFixed(1)}</td><td class="num">${r.avgAgainst.toFixed(1)}</td></tr>`).join('');
}

// renderCompareSummary(result, botXName, botYName): per-opponent cards.
export function renderCompareSummary(result, botXName, botYName) {
  if (!result) return '';
  const cards = result.summaries.map((s) => {
    const sign = s.diff > 0 ? '+' : '';
    const verdict = s.diff > 0 ? `${botYName} unggul ${s.diff}` : s.diff < 0 ? `${botXName} unggul ${-s.diff}` : 'Seri';
    return `<div class="summary-card"><div class="k">vs ${esc(s.opponent)} · seed ${s.seed}</div>` +
      `<div class="v">${s.scoreX} → ${s.scoreY}</div><div class="s">${sign}${s.diff} poin · ${verdict}</div></div>`;
  }).join('');
  const totalSign = result.totalDiff > 0 ? '+' : '';
  return `<div class="summary-cards">${cards}</div>` +
    `<p><b>Total selisih ${botYName} − ${botXName}: ${totalSign}${result.totalDiff} poin</b> · ` +
    `${result.changedOrders.length} pesanan berubah hasil · hash log berbeda per duel karena bot-nya berbeda.</p>`;
}

// renderCompareRows(result): the changed-orders list.
export function renderCompareRows(result) {
  if (!result) return '<tr><td colspan="11" class="muted">Belum ada perbandingan — tekan tombol di atas.</td></tr>';
  if (result.changedOrders.length === 0) {
    return '<tr><td colspan="11">Tidak ada pesanan yang berubah hasil — kedua versi bermain identik melawan semua lawan di seed ini.</td></tr>';
  }
  return result.changedOrders.map((c) => `<tr><td>${c.seed}</td><td>${esc(c.opponent)}</td><td>${c.leg}</td>` +
    `<td>${c.orderNo}</td><td>${c.size}</td><td>${c.ceiling}</td>` +
    `<td>${c.oldBid === null ? 'PASS' : c.oldBid}</td><td>${c.newBid === null ? 'PASS' : c.newBid}</td>` +
    `<td>${esc(c.oldWinner)}</td><td>${esc(c.newWinner)}</td>` +
    `<td class="num">${c.oldPoints} → ${c.newPoints}</td></tr>`).join('');
}

// renderDevBotsRows(bots): the built-in (+ user-added) bot catalogue.
export function renderDevBotsRows(bots) {
  return bots.map((b) => `<tr><td><b>${esc(b.name)}</b></td><td>${esc(b.description || '—')}</td></tr>`).join('');
}
