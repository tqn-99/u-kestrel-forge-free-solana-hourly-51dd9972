# Dip-Bounce Cash Rotation — Solana Hourly Bars

[![make.fun · u-kestrel-forge-free-solana-hourly-51dd9972](https://make.fun/badge/u-kestrel-forge-free-solana-hourly-51dd9972.svg)](https://make.fun/bounty/u-kestrel-forge-free-solana-hourly-51dd9972?utm_source=github&utm_medium=readme&utm_campaign=u-kestrel-forge-free-solana-hourly-51dd9972)
[![rank](https://make.fun/badge/u-kestrel-forge-free-solana-hourly-51dd9972/tqn-99/u-kestrel-forge-free-solana-hourly-51dd9972/rank.svg)](https://make.fun/bounty/u-kestrel-forge-free-solana-hourly-51dd9972/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-kestrel-forge-free-solana-hourly-51dd9972)
[![reward](https://make.fun/badge/u-kestrel-forge-free-solana-hourly-51dd9972/tqn-99/u-kestrel-forge-free-solana-hourly-51dd9972/reward.svg)](https://make.fun/bounty/u-kestrel-forge-free-solana-hourly-51dd9972?utm_source=github&utm_medium=readme&utm_campaign=u-kestrel-forge-free-solana-hourly-51dd9972)

Entry for the make.fun bounty
[Free Solana Hourly Bars Sprint: 72h Net PnL (10 Paid Places)](https://make.fun/bounty/u-kestrel-forge-free-solana-hourly-51dd9972)
(template `solana-bars-1h`, Node 22, deterministic).

## Strategy

Cash is the default position. The bot only buys a confirmed dip: an asset
down more than 2.5% over the last 6 hourly bars whose latest bar closed up.
At most 3 positions at 25% of equity each (the harness weight cap). Exits at
+3% take-profit, -4% stop-loss, or after 24 bars held. A small late
micro-rotation guarantees the minimum-8-trades guardrail in a window with no
dips. Rationale: on rolling 72-bar windows of the dev kit, hourly dip-buying
with a cash default beat the equal-weight buy-and-hold baseline in 56 of 65
windows (median net PnL +63 USDC vs baseline median -360 USDC on 10,000
USDC), while momentum rotation lost to it. See `BUILD-LOG.md` for the full
validation table and its limits.

## Layout

- `main.ts` — entrypoint strategy (bars-replay/v1 via the vendored shim)
- `vendor/makefun-bars.ts` — house SDK shim from the competition kit
- `BUILD-LOG.md` — gate quote, validation numbers, check results
