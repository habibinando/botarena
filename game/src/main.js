// BotArena — main.js
// Boot + wiring for all five screens: Arena (live duel), Replay,
// Klasemen (round-robin leaderboard), Banding Versi (version comparison)
// and Pengembang (bot interface, add-a-bot, JSON export/import).
import { registerBot, getBot, listBots, botNames } from './botInterface.js';
import './botSprint.js';
import './botMarge.js';
import './botTaktik.js';
import './botTaktikV2.js';
import './botZufall.js';
import { playDuel } from './duelEngine.js';
import { createReplay, replayStep, replayExplainOrder } from './replay.js';
import { computeLeaderboard } from './leaderboard.js';
import { compareBotVersions } from './versionCompare.js';
import { exportDuelLog, importDuelLog, downloadDuelLog } from './duelLog.js';
import { renderArenaTable, renderArenaOrderDetail, renderReplayTable, renderLeaderboardRows, renderCompareSummary, renderCompareRows, renderDevBotsRows, esc } from './renderArena.js';
import { stagedArenaState, stagedReplayState, stagedLeaderboardState, stagedCompareState } from './shots.js';

const $ = (id) => document.getElementById(id);

// ---------- state ----------
const arena = { log: null, cursor: -1, timer: null };
const replay = { obj: null, cursor: -1 };
let leaderboardResult = null;
let compareResult = null;
let lastCompareX = 'Taktik';
let lastCompareY = 'Taktik v2';

// ---------- helpers ----------
function fillBotSelects() {
  const names = botNames();
  const mk = (el, selected) => {
    el.innerHTML = names.map((n) => `<option value="${esc(n)}"${n === selected ? ' selected' : ''}>${esc(n)}</option>`).join('');
  };
  mk($('arena-bot-a'), 'Sprint'); mk($('arena-bot-b'), 'Marge');
  mk($('replay-bot-a'), 'Sprint'); mk($('replay-bot-b'), 'Marge');
  mk($('compare-x'), 'Taktik'); mk($('compare-y'), 'Taktik v2');
}

function refreshBotSelects() {
  const keep = (id) => $(id).value;
  const a = keep('arena-bot-a'), b = keep('arena-bot-b');
  const ra = keep('replay-bot-a'), rb = keep('replay-bot-b');
  const cx = keep('compare-x'), cy = keep('compare-y');
  fillBotSelects();
  const set = (id, v) => { if (botNames().includes(v)) $(id).value = v; };
  set('arena-bot-a', a); set('arena-bot-b', b);
  set('replay-bot-a', ra); set('replay-bot-b', rb);
  set('compare-x', cx); set('compare-y', cy);
}

function flatSteps(log) { return [...log.leg1.entries, ...log.leg2.entries]; }

function stopArenaTimer() { if (arena.timer) { clearInterval(arena.timer); arena.timer = null; } }

// ---------- arena ----------
function drawArena() {
  const log = arena.log;
  $('arena-tbody').innerHTML = renderArenaTable(log, arena.cursor);
  const steps = log ? flatSteps(log) : [];
  const step = arena.cursor >= 0 && arena.cursor < steps.length ? steps[arena.cursor] : null;
  $('arena-order-detail').innerHTML = renderArenaOrderDetail(step, log);
  if (log) {
    $('arena-seed-big').textContent = String(log.seed);
    $('arena-hash-big').textContent = log.hash;
    $('sb-name-a').textContent = `${log.botA} (kursi A)`;
    $('sb-name-b').textContent = `${log.botB} (kursi B)`;
    // Running score/capacity at the cursor (totals across both legs so far).
    let scoreA = 0, scoreB = 0, capA = 24, capB = 24, winsA = 0, winsB = 0;
    let leg = 1, orderNo = 1;
    for (let i = 0; i <= arena.cursor && i < steps.length; i++) {
      const s = steps[i];
      if (s.leg === 1) { scoreA = s.scoreA; scoreB = s.scoreB; capA = s.capA; capB = s.capB; }
      else { // leg 2: seats swapped — scoreA/scoreB in the entry are seat scores
        scoreA = log.leg1.scoreA + s.scoreB; scoreB = log.leg1.scoreB + s.scoreA;
        capA = s.capB; capB = s.capA;
      }
      if (s.winner) {
        const winnerBot = s.winner === 'A' ? (s.leg === 1 ? log.botA : log.botB) : (s.leg === 1 ? log.botB : log.botA);
        if (winnerBot === log.botA) winsA++; else winsB++;
      }
      leg = s.leg; orderNo = s.orderNo;
    }
    if (arena.cursor < 0) { scoreA = 0; scoreB = 0; capA = 24; capB = 24; }
    $('sb-score-a').textContent = String(scoreA);
    $('sb-score-b').textContent = String(scoreB);
    $('sb-cap-a').textContent = `Kapasitas ${capA}`;
    $('sb-cap-b').textContent = `Kapasitas ${capB}`;
    $('sb-wins-a').textContent = `Menang ${winsA} pesanan`;
    $('sb-wins-b').textContent = `Menang ${winsB} pesanan`;
    const finished = arena.cursor >= steps.length - 1;
    $('sb-leg').textContent = finished ? 'DUEL SELESAI' : `LEG ${leg} · PESANAN ${orderNo}/30`;
    $('sb-result').textContent = finished
      ? (log.winner ? `🏆 ${log.winner} menang ${Math.max(log.totalA, log.totalB)}–${Math.min(log.totalA, log.totalB)}` : `🤝 Seri ${log.totalA}–${log.totalB}`)
      : (arena.cursor < 0 ? 'Duel belum dimulai' : `Skor berjalan ${scoreA}–${scoreB}`);
    $('arena-progress').textContent = finished ? '· duel selesai (60 pesanan)' : arena.cursor < 0 ? '' : `· ${arena.cursor + 1}/60 pesanan dimainkan`;
  }
}

function startNewDuel() {
  stopArenaTimer();
  const botA = getBot($('arena-bot-a').value);
  const botB = getBot($('arena-bot-b').value);
  const seed = Math.max(0, Math.floor(Number($('arena-seed').value) || 0));
  arena.log = playDuel(botA, botB, seed);
  arena.cursor = -1;
  drawArena();
}

function arenaStep(delta) {
  if (!arena.log) return;
  const steps = flatSteps(arena.log);
  arena.cursor = Math.max(-1, Math.min(steps.length - 1, arena.cursor + delta));
  drawArena();
}

// ---------- replay ----------
function drawReplay() {
  const r = replay.obj;
  $('replay-tbody').innerHTML = renderReplayTable(r, replay.cursor);
  if (r) {
    $('replay-seed-big').textContent = String(r.log.seed);
    $('replay-hash-big').textContent = r.log.hash;
    const step = replayStep(r, replay.cursor);
    $('replay-position').textContent = replay.cursor < 0
      ? 'Di awal — tekan Maju untuk melihat pesanan pertama.'
      : `Langkah ${replay.cursor + 1}/60 · leg ${step.leg} · pesanan #${step.orderNo}`;
    $('replay-order-detail').innerHTML = step
      ? `<p class="big">Leg ${step.leg} · Pesanan #${step.orderNo} dari 30</p>` + replayExplainOrder(step, r.log).map((l) => `<p>${esc(l)}</p>`).join('')
      : '<p>Buka replay untuk melihat kenapa tiap pesanan dimenangkan atau hilang.</p>';
  }
}

function openReplay() {
  const botA = getBot($('replay-bot-a').value);
  const botB = getBot($('replay-bot-b').value);
  const seed = Math.max(0, Math.floor(Number($('replay-seed').value) || 0));
  replay.obj = createReplay(botA, botB, seed);
  replay.cursor = -1;
  drawReplay();
}

// ---------- leaderboard ----------
function runLeaderboard() {
  const bar = $('leaderboard-bar');
  $('leaderboard-progress').style.display = 'block';
  $('leaderboard-status').textContent = 'Menghitung…';
  // Chunked so the progress bar paints between duel batches.
  const bots = listBots().filter((b) => ['Sprint', 'Marge', 'Taktik', 'Taktik v2', 'Zufall-fix'].includes(b.name));
  setTimeout(() => {
    leaderboardResult = computeLeaderboard(bots, undefined, (done, total) => {
      bar.style.width = `${Math.round((done / total) * 100)}%`;
      $('leaderboard-status').textContent = `Menghitung… ${done}/${total} duel`;
    });
    $('leaderboard-tbody').innerHTML = renderLeaderboardRows(leaderboardResult);
    $('leaderboard-status').textContent = `Selesai: ${leaderboardResult.totalDuels} duel, ${leaderboardResult.totalDuels * 60} pesanan dimainkan.`;
    $('leaderboard-progress').style.display = 'none';
  }, 30);
}

// ---------- compare ----------
function runCompare() {
  const botX = getBot($('compare-x').value);
  const botY = getBot($('compare-y').value);
  lastCompareX = botX.name; lastCompareY = botY.name;
  const opponents = [getBot('Sprint'), getBot('Marge'), getBot('Zufall-fix')].filter(Boolean);
  compareResult = compareBotVersions(botX, botY, opponents);
  $('compare-summary').innerHTML = renderCompareSummary(compareResult, botX.name, botY.name);
  $('compare-tbody').innerHTML = renderCompareRows(compareResult);
  $('compare-count').textContent = `· ${compareResult.changedOrders.length} pesanan`;
}

// ---------- dev ----------
function drawDevBots() {
  $('dev-bots-tbody').innerHTML = renderDevBotsRows(listBots());
}

function addCustomBot() {
  const name = $('dev-bot-name').value.trim();
  const code = $('dev-bot-code').value;
  const note = $('dev-add-note');
  if (!name) { note.textContent = 'Isi nama bot dulu.'; return; }
  let fn;
  try {
    // The pasted text must define bidBot(state). new Function is used only
    // here, on the user's own pasted code, inside this page.
    const factory = new Function(`${code}\n; return bidBot;`);
    fn = factory();
    if (typeof fn !== 'function') throw new Error('bidBot bukan fungsi.');
  } catch (err) {
    note.textContent = `Gagal mendaftarkan bot: ${err.message}`;
    return;
  }
  // Smoke-test the bot on a sample state before registering it.
  try {
    const probe = fn({ size: 2, ceiling: 20, cost: 6, capacity: 24, ordersLeft: 30, orderIndex: 0, leg: 1, seed: 1, botName: name });
    if (probe !== null && !Number.isInteger(probe)) throw new Error('bidBot harus mengembalikan bilangan bulat atau null.');
  } catch (err) {
    note.textContent = `Bot gagal diuji coba: ${err.message}`;
    return;
  }
  registerBot(name, fn, 'Bot buatan pengguna (dari halaman Pengembang).');
  refreshBotSelects();
  drawDevBots();
  note.textContent = `✅ Bot "${name}" terdaftar — sekarang bisa dipilih di Arena & Replay.`;
}

// ---------- tabs ----------
document.querySelectorAll('#tabs .tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#tabs .tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'leaderboard' && !leaderboardResult) runLeaderboard();
    if (btn.dataset.tab === 'compare' && !compareResult) runCompare();
  });
});

// ---------- wiring ----------
$('arena-new-duel').addEventListener('click', startNewDuel);
$('arena-random-seed').addEventListener('click', () => {
  $('arena-seed').value = String(Math.floor(Math.random() * 1000000));
});
$('arena-play').addEventListener('click', () => {
  if (!arena.log) startNewDuel();
  stopArenaTimer();
  arena.timer = setInterval(() => {
    const steps = flatSteps(arena.log);
    if (arena.cursor >= steps.length - 1) { stopArenaTimer(); return; }
    arenaStep(1);
  }, 450);
});
$('arena-pause').addEventListener('click', stopArenaTimer);
$('arena-prev').addEventListener('click', () => { stopArenaTimer(); arenaStep(-1); });
$('arena-next').addEventListener('click', () => { stopArenaTimer(); arenaStep(1); });
$('arena-finish').addEventListener('click', () => {
  if (!arena.log) startNewDuel();
  stopArenaTimer();
  arena.cursor = flatSteps(arena.log).length - 1;
  drawArena();
});
$('arena-seed').addEventListener('change', () => { if (arena.log) startNewDuel(); });

$('replay-open').addEventListener('click', openReplay);
$('replay-prev').addEventListener('click', () => { if (replay.obj) { replay.cursor = Math.max(-1, replay.cursor - 1); drawReplay(); } });
$('replay-next').addEventListener('click', () => { if (replay.obj) { replay.cursor = Math.min(replay.obj.steps.length - 1, replay.cursor + 1); drawReplay(); } });
$('replay-first').addEventListener('click', () => { if (replay.obj) { replay.cursor = -1; drawReplay(); } });
$('replay-last').addEventListener('click', () => { if (replay.obj) { replay.cursor = replay.obj.steps.length - 1; drawReplay(); } });

$('leaderboard-run').addEventListener('click', runLeaderboard);
$('compare-run').addEventListener('click', runCompare);
$('compare-export').addEventListener('click', () => {
  if (!arena.log) { $('compare-export-note').textContent = 'Mainkan duel di Arena dulu.'; return; }
  downloadDuelLog(arena.log);
  $('compare-export-note').textContent = `Log duel seed ${arena.log.seed} (hash ${arena.log.hash}) diunduh.`;
});
$('compare-copy-hash').addEventListener('click', async () => {
  if (!arena.log) { $('compare-export-note').textContent = 'Mainkan duel di Arena dulu.'; return; }
  try {
    await navigator.clipboard.writeText(`BotArena seed ${arena.log.seed} hash ${arena.log.hash} — ${arena.log.botA} vs ${arena.log.botB}`);
    $('compare-export-note').textContent = 'Seed + hash disalin.';
  } catch { $('compare-export-note').textContent = `Seed ${arena.log.seed} · hash ${arena.log.hash}`; }
});

$('dev-add-bot').addEventListener('click', addCustomBot);
$('dev-export').addEventListener('click', () => {
  if (!arena.log) { $('dev-io-note').textContent = 'Mainkan duel di Arena dulu, lalu export.'; return; }
  downloadDuelLog(arena.log);
  $('dev-io-note').textContent = `Log duel seed ${arena.log.seed} diunduh sebagai JSON.`;
});
$('dev-copy-export').addEventListener('click', async () => {
  if (!arena.log) { $('dev-io-note').textContent = 'Mainkan duel di Arena dulu.'; return; }
  const json = exportDuelLog(arena.log);
  $('dev-io-box').value = json;
  try { await navigator.clipboard.writeText(json); $('dev-io-note').textContent = 'JSON log disalin ke clipboard.'; }
  catch { $('dev-io-note').textContent = 'JSON log ditampilkan di kotak (clipboard tidak tersedia).'; }
});
$('dev-import').addEventListener('click', () => {
  const text = $('dev-io-box').value.trim();
  if (!text) { $('dev-io-note').textContent = 'Tempel JSON log duel dulu.'; return; }
  try {
    const { log, hashOk, recomputedHash } = importDuelLog(text);
    replay.obj = { log, steps: [...log.leg1.entries, ...log.leg2.entries], cursor: -1 };
    replay.cursor = -1;
    document.querySelector('[data-tab="replay"]').click();
    $('replay-bot-a').value = log.botA; $('replay-bot-b').value = log.botB; $('replay-seed').value = String(log.seed);
    drawReplay();
    $('dev-io-note').textContent = hashOk
      ? `✅ Log diimport & dibuka di Replay — hash cocok (${log.hash}).`
      : `⚠️ Log diimport tapi hash TIDAK cocok (tertulis ${log.hash}, hitung ulang ${recomputedHash}) — log mungkin diubah.`;
  } catch (err) {
    $('dev-io-note').textContent = `Import gagal: ${err.message}`;
  }
});

// ---------- boot ----------
fillBotSelects();
drawDevBots();
drawArena();
drawReplay();

// Staged states for screenshots (?shot=cover|replay|leaderboard|compare).
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot === 'cover') {
  const staged = stagedArenaState();
  arena.log = staged.log; arena.cursor = staged.cursor;
  $('arena-bot-a').value = 'Sprint'; $('arena-bot-b').value = 'Marge'; $('arena-seed').value = '20261222';
  drawArena();
} else if (shot === 'replay') {
  const staged = stagedReplayState();
  replay.obj = staged; replay.cursor = staged.cursor;
  document.querySelector('[data-tab="replay"]').click();
  $('replay-bot-a').value = 'Sprint'; $('replay-bot-b').value = 'Marge'; $('replay-seed').value = '20261222';
  drawReplay();
} else if (shot === 'leaderboard') {
  document.querySelector('[data-tab="leaderboard"]').click();
  leaderboardResult = stagedLeaderboardState(listBots().filter((b) => ['Sprint', 'Marge', 'Taktik', 'Taktik v2', 'Zufall-fix'].includes(b.name)));
  $('leaderboard-tbody').innerHTML = renderLeaderboardRows(leaderboardResult);
  $('leaderboard-status').textContent = `Selesai: ${leaderboardResult.totalDuels} duel, ${leaderboardResult.totalDuels * 60} pesanan dimainkan.`;
} else if (shot === 'compare') {
  document.querySelector('[data-tab="compare"]').click();
  compareResult = stagedCompareState();
  $('compare-summary').innerHTML = renderCompareSummary(compareResult, 'Taktik', 'Taktik v2');
  $('compare-tbody').innerHTML = renderCompareRows(compareResult);
  $('compare-count').textContent = `· ${compareResult.changedOrders.length} pesanan`;
}

window.__botArena = {
  get arena() { return arena; },
  get replay() { return replay; },
  get leaderboard() { return leaderboardResult; },
  get compare() { return compareResult; },
  startNewDuel, openReplay, runLeaderboard, runCompare,
};
