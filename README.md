# BotArena — Duel Arena Bot Otonom

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/habibinando/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/habibinando/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Built for the [make.fun bounty "Build BotArena: a replayable duel arena for autonomous bots"](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

Arena duel untuk bot otonom yang menawar pesanan pengiriman dalam lelang
tersegel (sealed-bid). Dua bot berduel 30 pesanan × 2 leg (kursi ditukar),
dengan replay deterministik, klasemen round-robin, dan banding versi.

## Cara membuka

Tidak ada build step. Jalankan server statis lalu buka di browser desktop:

```sh
node serve.ts --port 8092
# buka http://localhost:8092
```

Atau sajikan folder `game/` dengan server statis apa pun dan buka
`game/index.html`. Game ini offline dan tidak membuat permintaan jaringan
apa pun.

## Aturan duel

- Satu duel = 30 pesanan pengiriman, dibuat deterministik dari seed.
  Tiap pesanan: ukuran 1–5 unit kapasitas, plafon harga 8–28 poin.
- Tiap bot memulai tiap leg dengan 24 unit kapasitas.
- Di tiap pesanan kedua bot melihat ukuran, plafon, dan kapasitasnya
  sendiri, lalu menyerahkan satu bid bilangan bulat tersembunyi, atau pass.
- Bid valid hanya jika: **bid > biaya** (biaya = 3 poin × ukuran),
  **bid ≤ plafon**, dan **kapasitas ≥ ukuran**. Bid tidak valid dicatat
  beserta alasannya di log/replay.
- **Bid valid terendah menang.** Seri → **kursi A** menang (prioritas
  kursi tetap, ditampilkan di UI).
- Pemenang membayar kapasitas (`kapasitas −= ukuran`) dan mendapat
  `bid − biaya` poin.
- Pesanan tanpa bid valid tidak jatuh ke siapa pun.
- Urutan 30 pesanan yang sama dimainkan dua kali dengan kursi ditukar
  (leg 1: A vs B; leg 2: B vs A, kapasitas segar 24). Skor total tertinggi
  menang; seri = draw.
- Determinisme: seed + pasangan bot yang sama → log duel yang identik
  byte-per-byte. Seed dan hash log (FNV-1a, 8 hex) ditampilkan besar di
  layar Arena dan Replay.

## Bot bawaan (5)

| Bot | Strategi |
| --- | --- |
| **Sprint** | Bid rendah untuk volume: selalu bid biaya + 1 bila valid. |
| **Marge** | Bid untuk margin: ambil 60% ruang antara biaya dan plafon (minimal +2). |
| **Taktik** | v1 — adaptif: hemat kapasitas saat menipis (lewati pesanan besar bila kapasitas < 1,5× sisa pesanan), bid biaya + 2 saat melimpah, + 1 saat ketat. |
| **Taktik v2** | v2 — parameter berbeda dari v1: lebih hemat (lewati ukuran ≥ 3 bila kapasitas < 2× sisa pesanan) tapi lebih rakus saat melimpah (biaya + 3, + 2 saat ketat). |
| **Zufall-fix** | Acak tersegel: 15% pass, sisanya bid acak merata antara biaya + 1 dan plafon — deterministik per seed. |

Semua bot deterministik: fungsi murni dari state yang terlihat + seed.

## Layar

1. **Arena** — pilih bot A, bot B, dan seed; mainkan duel pesanan demi
   pesanan (main / jeda / maju / mundur), dengan bid, pemenang, kapasitas,
   dan skor berjalan terlihat, plus alasan tiap pesanan.
2. **Replay** — buka duel apa pun dari seed + pasangan bot, melangkah
   lewat ke-60 pesanan, dengan penjelasan kenapa tiap pesanan dimenangkan
   atau hilang (bid vs biaya vs plafon vs kapasitas).
3. **Klasemen** — round-robin semua bot bawaan (tiap pasangan, kedua arah
   kursi, seed 7/42/99): menang/seri/kalah, poin liga (3/menang, 1/seri),
   rerata skor. Dihitung live oleh engine duel asli.
4. **Banding Versi** — jalankan versi X vs versi Y melawan 3 lawan yang
   sama pada seed yang sama (101/202/303), tampilkan selisih skor dan
   daftar tiap pesanan yang hasilnya berubah.
5. **Pengembang** — dokumentasi antarmuka bot, kotak "tambah bot"
   (tempel fungsi, daftarkan, langsung dipakai di duel), export JSON log
   duel (download/salin) dan import JSON log (dengan verifikasi hash).

## Antarmuka bot

```js
function bidBot(state) {
  // state = { size, ceiling, cost, capacity, ordersLeft,
  //           orderIndex, leg, seed, botName }
  // return: bilangan bulat (bid) atau null (pass)
}
```

Bot hanya melihat state di atas — tidak pernah kapasitas lawan, bid
lawan, atau pesanan berikutnya. Lihat tab **Pengembang** di aplikasi
untuk dokumentasi lengkap.

## Cara menambah bot

1. Buka tab **Pengembang**.
2. Tempel fungsi `bidBot(state) { ... }` di kotak kode, beri nama bot.
3. Tekan **Daftarkan Bot** — bot baru langsung muncul di pilihan bot
   Arena dan Replay. Atau, di kode: `registerBot('Nama', fn, 'deskripsi')`
   dari `game/src/botInterface.js`.

## Struktur source

- `game/src/orderGenerator.js` — generator pesanan seeded + hash FNV-1a
- `game/src/duelEngine.js` — engine duel: validasi bid, pemenang, skor, kapasitas, 2 leg
- `game/src/botInterface.js` — antarmuka bot + registry + pemanggilan aman
- `game/src/botSprint.js`, `botMarge.js`, `botTaktik.js`, `botTaktikV2.js`, `botZufall.js` — 5 bot bawaan
- `game/src/leaderboard.js` — klasemen round-robin
- `game/src/versionCompare.js` — banding versi + daftar pesanan berubah
- `game/src/duelLog.js` — export/import JSON log duel
- `game/src/replay.js` — replay dari seed + penjelasan per pesanan
- `game/src/renderArena.js` — render kelima layar
- `game/src/shots.js` — state staged deterministik untuk 4 screenshot
- `game/src/main.js` — boot + wiring UI
- `tests/logic.mjs` — tes logika (`node tests/logic.mjs`)

## Tes

```sh
node tests/logic.mjs        # tes logika duel (128 assertions)
node serve.ts --port 8092   # server lokal game/
```

## Lisensi

MIT — lihat `LICENSE`.
