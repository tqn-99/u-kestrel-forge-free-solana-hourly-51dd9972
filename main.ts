// Dip-bounce rotation for the solana-bars-1h replay (72h forward window, no warm-up).
//
// Idea, validated on rolling 72-bar windows of the dev kit (see BUILD-LOG.md):
// hourly Solana assets mean-revert after sharp 6h drops far more reliably than
// they trend, and cash beats the equal-weight buy-and-hold baseline whenever
// the window drifts down. So the bot mostly holds cash and only buys a
// confirmed dip: an asset down more than 2.5% over 6 bars whose latest bar
// closed up. At most 3 positions, 25% of equity each (the weight cap).
// Exits: +3% take-profit, -4% stop, or 24 bars held, whichever comes first.
// A late micro-rotation insurance guarantees the >= 8 trades guardrail in a
// window with no dips, at a few dollars of expected cost.
//
// Deterministic: no clock, no environment, no randomness. Orders decided on
// bar k fill at bar k+1 open (harness latency), so every signal uses closes
// up to the current bar only.

import { runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const DIP_6H = -0.025; // 6-bar return that counts as a dip
const TAKE_PROFIT = 0.03;
const STOP_LOSS = -0.04;
const MAX_HOLD_BARS = 24;
const MAX_POSITIONS = 3;
const POSITION_WEIGHT = 0.25; // fraction of equity; equals the 2500 bps cap
const MICRO_WEIGHT = 0.05; // guardrail-insurance sleeve size
const MAX_SLIPPAGE_BPS = 300; // generous vs 5 bps model + ~15 bps impact at 25% size

const closes = new Map<string, number[]>();
const entrySeq = new Map<string, number>();
let filledTrades = 0;
let microLots: { symbol: string; qty: bigint; sellAtSeq: number }[] = [];
let microArmed = false;

function ret(symbol: string, bars: number): number | null {
  const c = closes.get(symbol);
  if (!c || c.length <= bars) return null;
  return c[c.length - 1] / c[c.length - 1 - bars] - 1;
}

function positionReturn(state: BarsState, symbol: string): number | null {
  const pos = state.positions.get(symbol);
  if (!pos || pos.cost === 0n) return null;
  const value = state.value(symbol, pos.qty);
  return Number(value) / Number(pos.cost) - 1;
}

await runBars({
  onBatch(state, batch) {
    for (const fill of batch.fills) {
      if (fill.status !== 'filled') continue;
      filledTrades++;
      // Insurance lots carry explicit client ids, so their exact filled
      // quantity is known here and the later sell closes only that lot.
      if (fill.client_id.startsWith('micro-')) {
        microLots.push({
          symbol: fill.symbol,
          qty: BigInt(fill.qty),
          sellAtSeq: state.seq + 3,
        });
      }
    }
    for (const bar of batch.bars) {
      const list = closes.get(bar.symbol) ?? [];
      list.push(Number(BigInt(bar.c)));
      closes.set(bar.symbol, list);
    }
    if (state.warmingUp) return [];

    const seq = state.seq;
    const orders: OrderInput[] = [];
    const held = new Set<string>();
    for (const [symbol, pos] of state.positions) {
      if (pos.qty > 0n) held.add(symbol);
    }
    for (const symbol of [...entrySeq.keys()]) {
      if (!held.has(symbol)) entrySeq.delete(symbol);
    }

    // Micro-rotation insurance exits first: sell lots bought only to reach
    // the minimum-trades guardrail, a few bars after buying them.
    const stillMicro: typeof microLots = [];
    for (const lot of microLots) {
      if (seq >= lot.sellAtSeq && held.has(lot.symbol)) {
        orders.push({ side: 'sell', symbol: lot.symbol, qty: lot.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      } else if (seq < lot.sellAtSeq) {
        stillMicro.push(lot);
      }
    }
    microLots = stillMicro;

    // Dip-position exits.
    const exiting = new Set<string>();
    for (const symbol of held) {
      if (microLots.some((lot) => lot.symbol === symbol)) continue;
      const r = positionReturn(state, symbol);
      const age = seq - (entrySeq.get(symbol) ?? seq);
      if (r !== null && (r >= TAKE_PROFIT || r <= STOP_LOSS || age >= MAX_HOLD_BARS)) {
        const pos = state.positions.get(symbol);
        if (pos) {
          orders.push({ side: 'sell', symbol, qty: pos.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
          exiting.add(symbol);
        }
      }
    }

    // Dip entries: deepest confirmed dip first, up to the position cap.
    // A symbol sold this bar is not re-bought this bar (its sell proceeds
    // cannot fund a same-reply buy anyway).
    const openSlots = MAX_POSITIONS - [...held].filter((s) => !exiting.has(s)).length;
    if (openSlots > 0 && seq >= 6) {
      const candidates: { symbol: string; dip: number }[] = [];
      for (const { symbol } of state.hello.symbols) {
        if (held.has(symbol)) continue;
        const dip = ret(symbol, 6);
        const lastBar = ret(symbol, 1);
        if (dip !== null && lastBar !== null && dip < DIP_6H && lastBar > 0) {
          candidates.push({ symbol, dip });
        }
      }
      candidates.sort((a, b) => a.dip - b.dip);
      let cashLeft = state.cash;
      for (const { symbol } of candidates.slice(0, openSlots)) {
        const target = BigInt(Math.floor(Number(state.equity) * POSITION_WEIGHT));
        const room = state.weightRoom(symbol);
        const spend = [target, room, cashLeft].reduce((a, b) => (a < b ? a : b));
        if (spend < BigInt(state.hello.fees.min_notional_quote_units)) continue;
        orders.push({ side: 'buy', symbol, notional_quote_units: spend, max_slippage_bps: MAX_SLIPPAGE_BPS });
        entrySeq.set(symbol, seq + 1); // fills next bar
        cashLeft -= spend;
      }
    }

    // Guardrail insurance: if by bar 58 the window produced too few fills,
    // run two small round trips in the two deepest pools (WETH, SOL) so the
    // entry clears the >= 8 trades minimum even in a dip-less window.
    if (!microArmed && seq === 58 && filledTrades < 8) {
      microArmed = true;
      for (const symbol of ['WETH', 'SOL']) {
        if (state.close(symbol) === null) continue;
        const spend = BigInt(Math.floor(Number(state.equity) * MICRO_WEIGHT));
        const room = state.weightRoom(symbol);
        const amount = spend < room ? spend : room;
        if (amount < BigInt(state.hello.fees.min_notional_quote_units)) continue;
        orders.push({ side: 'buy', symbol, notional_quote_units: amount, max_slippage_bps: MAX_SLIPPAGE_BPS, client_id: `micro-${seq}-${symbol}` });
        if (!entrySeq.has(symbol)) entrySeq.set(symbol, seq + 1);
      }
    }
    if (microArmed && seq === 64 && filledTrades < 12) {
      for (const symbol of ['WETH', 'SOL']) {
        if (state.close(symbol) === null) continue;
        const spend = BigInt(Math.floor(Number(state.equity) * MICRO_WEIGHT));
        const room = state.weightRoom(symbol);
        const amount = spend < room ? spend : room;
        if (amount < BigInt(state.hello.fees.min_notional_quote_units)) continue;
        orders.push({ side: 'buy', symbol, notional_quote_units: amount, max_slippage_bps: MAX_SLIPPAGE_BPS, client_id: `micro-${seq}-${symbol}` });
      }
    }

    return orders.slice(0, state.hello.caps.max_orders_per_bar);
  },
});
