import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { TradingAnalyticsReport } from '../src/api/client.ts';
import {
  buildTradingAnalyticsViewModel,
  formatAnalyticsCurrency,
  formatAnalyticsPercent,
  formatHoldingDays,
} from '../src/domain/tradingAnalytics.ts';

function makeAnalytics(overrides: Partial<TradingAnalyticsReport> = {}): TradingAnalyticsReport {
  return {
    data_status: 'COMPLETE',
    realised_pnl_total: 1250.5,
    unrealised_pnl: -300.25,
    closed_lots_count: 3,
    win_count: 2,
    loss_count: 1,
    breakeven_count: 0,
    win_rate_pct: 66.67,
    avg_holding_days: 4.5,
    quantity_weighted_avg_holding_days: 5.2,
    most_traded: [{ symbol: 'RELIANCE', order_count: 4, total_quantity: 10, total_value: 25000 }],
    filled_orders_count: 4,
    first_trade_at: '2026-12-01T10:00:00Z',
    last_trade_at: '2026-12-10T10:00:00Z',
    allocation_history: null,
    allocation_history_note: 'Not enough data yet — historical allocation snapshots are not recorded.',
    data_quality: { unmatched_sell_quantity_by_symbol: {} },
    disclaimer: 'Simulation only.',
    ...overrides,
  };
}

describe('Trading Analytics Domain Helpers', () => {
  it('renders null metrics as Unavailable, never 0', () => {
    assert.equal(formatAnalyticsCurrency(null), 'Unavailable');
    assert.equal(formatAnalyticsPercent(null), 'Unavailable');
    assert.equal(formatHoldingDays(null), 'Unavailable');
    assert.equal(formatAnalyticsCurrency(-300.25), '-₹300.25');
  });

  it('builds NO_CLOSED_POSITIONS view-model with Unavailable realised/win-rate', () => {
    const vm = buildTradingAnalyticsViewModel(
      makeAnalytics({
        data_status: 'NO_CLOSED_POSITIONS',
        realised_pnl_total: null,
        win_rate_pct: null,
        avg_holding_days: null,
        quantity_weighted_avg_holding_days: null,
        closed_lots_count: 0,
      }),
    );
    assert.equal(vm.status, 'NO_CLOSED_POSITIONS');
    assert.equal(vm.realisedPnlText, 'Unavailable');
    assert.equal(vm.winRateText, 'Unavailable');
    assert.equal(vm.avgHoldingDaysText, 'Unavailable');
  });
});
