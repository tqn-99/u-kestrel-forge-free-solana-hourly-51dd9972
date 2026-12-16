# BUILD-LOG — u-kestrel-forge-free-solana-hourly-51dd9972

## KUTIPAN GERBANG (ditulis sebelum main.ts, 16 Des 2026 ~07:05 WIB)

- Skill dipakai: `makefun_forecasting_oos` (validasi distribusi jendela
  bergulir + perbandingan berpasangan vs baseline pada suite yang sama,
  bukan satu angka practice; empty-gate/cash-gate konservatif; strategi
  harus trade di semua rezim) + `makefun_competition_selection_ev`
  (verdict + rasio field/dibayar wajib) + `makefun_submit_preflight`
  (badge README 3 baris persis, entrypoint write+edit dua pesan).
  Brief khusus slug ini belum ada → standar `BUILD-STANDARDS.md`
  (prinsip 1: skor practice ≠ final; prinsip 11 koreksi: deterministik
  tanpa diskonto dev juri-AI, tapi final di sini jendela forward 72 jam
  yang belum terjadi, jadi dev hanya estimasi rezim, bukan skor final).
- Verifikasi live API 16 Des ~07:00 WIB: status open,
  acceptingSubmissions=true, entryFeeUsd=null (gratis), reward $2,
  paidPlaces=10, submissionCount=513, buka 2026-12-15T23:19:03Z,
  tutup 2026-12-17T00:00:00Z (17 Des 07:00 WIB). Skor dev live:
  #1 762,82; #10 510,29; hanya 84/513 skor > 0.
- Gerbang/kualifikasi (competition.yaml + RULES.txt kit): template
  solana-bars-1h, harness bars-replay/v1, modal 10.000 USDC, 7 simbol
  (FARTCOIN, JITOSOL, POPCAT, RAY, SOL, WETH, WIF), bar 1 jam, final =
  72 jam forward SETELAH entry tutup (17–20 Des UTC), tanpa warm-up
  yang dinyatakan. Latency 1 bar (order bar k fill open bar k+1),
  fee 10 bps + slippage 5 bps + price impact constant-product terhadap
  depth pool, min notional 1 USDC, max weight 2.500 bps/simbol,
  max 10 posisi, max 16 order/bar, tanpa short/leverage.
  Guardrail: minimal 8 trades, max drawdown ≤ 25%, distinct symbols ≥ 0;
  yang gagal guardrail peringkatnya di bawah semua yang lolos.
  Kualifikasi hadiah: net PnL final HARUS di atas baseline house
  buy-and-hold (beli slice sama rata semua simbol di bar pertama,
  lalu tahan; house memegang tempat bila finis di zona dibayar).
- Cutoff zona hadiah: top-10 net PnL final di antara yang lolos
  guardrail DAN mengalahkan buy-and-hold. Tie-break: receipt lebih awal.
- Verdict EV: MASUK RINGAN. Rasio field/dibayar saat cek 513/10 = 51,3;
  proyeksi field final ~1.500–4.000 (513 entry dalam ~41 menit pertama,
  laju awal bot sangat tinggi lalu meluruh) → rasio proyeksi ~150–400,
  jauh di bawah ambang LEWATI otomatis 1.500 untuk hadiah ≤$2.
  Pesaing efektif: hanya ~16% field dev berskor > 0. EV absolut kecil
  (hadiah tempat realistis $0,08–0,20), jadi cap build ~45 menit,
  tanpa menggeser pekerjaan EV lebih tinggi.
- Pola/strategi diterapkan: rotasi momentum terkonsentrasi + cash-gate
  breadth (judul-judul papan atas dev didominasi keluarga momentum
  rotation + "cash when weak/cold"; dipakai sebagai keluarga, bukan
  disalin). Alasan struktural: mengalahkan buy-and-hold paling mudah
  di rezim turun/datar dengan memegang cash (baseline equal-weight
  7 aset ikut turun penuh), dan top-10 di rezim naik butuh konsentrasi
  pada aset terkuat (cap 25%/simbol). Tanpa riwayat pra-jendela,
  sinyal dibangun dari bar di dalam jendela 72 jam itu sendiri.
- Metrik validasi OOS: distribusi jendela bergulir 72-bar pada data dev
  kit (136 bar/symbol → 65 jendela start 0..64, tumpang tindih,
  dinyatakan apa adanya), strategi dijalankan persis seperti final
  (mulai dingin tiap jendela, latency 1 bar, fee+slippage+impact
  dimodelkan), dibandingkan BERPASANGAN vs buy-and-hold equal-weight
  pada jendela yang sama: median PnL, kuartil, worst-case, W-L vs
  baseline, % jendela mengalahkan baseline, trades, max drawdown.
  Parameter dipilih yang robust antar-jendela (cek sensitivitas),
  bukan yang memaksimalkan satu jendela dev penuh (overfit).

## Hasil build & validasi (16 Des 2026)

Strategi final (dari nol, berdasarkan kit): cash-default dip-bounce.
Beli aset yang turun >2,5% dalam 6 bar dan bar terakhirnya tutup naik;
maks 3 posisi × 25% equity; keluar +3% / -4% / 24 bar. Asuransi
micro-rotation 5% WETH+SOL di bar 58/64 bila fills <8/<12 agar guardrail
>=8 trades terpenuhi di jendela tanpa dip.

Validasi simulator sendiri (fee 10bps + slippage 5bps + impact depth,
latency 1 bar, mulai dingin tiap jendela), 65 jendela bergulir 72-bar
dari data dev kit 136 bar (tumpang tindih — bukan 65 sampel independen):
- Dev (rezim turun): median PnL +63, mean +63, worst -85, maxDD 3,4%,
  menang vs buy-and-hold 56/65; buy-and-hold median -360.
- Cermin dev (return dibalik, rezim naik sintetis): median +81,
  mean +170, worst -45, menang vs buy-and-hold 32/65; buy-and-hold
  median +289. Jujur: di rally kuat strategi ini bisa gagal kualifikasi
  beat-buy-and-hold karena mayoritas cash; keunggulan ada di rezim
  turun/datar/choppy. Momentum rotation yang diuji kalah di kedua suite
  (median -88 s/d -278 dev) sehingga ditolak.
- Sensitivitas: stop -2%/-3%/-4% dan take-profit 2%/2,5%/3% semua
  searah (mean dev -16..+36, cermin +92..+157); dipilih -4%/+3%/hold24
  dari gabungan kedua suite, bukan dari satu jendela.

Grade-local resmi (driver process; docker tidak tersedia di VM):
- Bot: net PnL dev (136 bar) +138,96 USDC, 15 trades, 6 simbol,
  win rate 66,7%, maxDD 3,44%, 0 rejected, guardrails met,
  fees 45,35 (di 2x fees tetap +93,29).
- Baseline buy-and-hold dev: -869,34 USDC, 7 trades, maxDD 10,9%.
- Dua run grade-local identik: action_log_sha256
  a74f93f474b556b720e33c5f3c02ecb9974c5c3e343b373a3c278090c0dd4ea5,
  L1 regrade reproduced byte for byte (deterministik).
- Dev #10 live saat build 510,29 (136 bar) — skor dev kita di bawah
  zona dibayar dev; final adalah 72 jam forward berbeda, jadi ini
  bukan proyeksi peringkat final.

Cek kit resmi: 4 passed, 1 failed (transcripts_present — memang belum
dibundle, tugas koordinator), 15 skipped, 5 at-submission. Tidak ada
upload/submit/bundle oleh builder.
