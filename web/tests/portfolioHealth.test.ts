import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PortfolioIntelligenceReport } from '../src/api/client.ts';
import {
  buildPortfolioHealthViewModel,
  formatIstTimestamp,
  formatNullableCurrency,
  formatNullablePercent,
  formatTrustLabel,
} from '../src/domain/portfolioHealth.ts';

function makeBaseReport(overrides: Partial<PortfolioIntelligenceReport> = {}): PortfolioIntelligenceReport {
  return {
    snapshot_date: '2026-12-13',
    generated_at: '2026-12-13T10:30:00Z',
    data_status: 'COMPLETE',
    active_positions_count: 2,
    priced_positions_count: 2,
    unpriced_symbols: [],
    quote_metadata: {
      RELIANCE: {
        source: 'angel_one_smartapi',
        observed_at: '2026-12-13T10:29:00Z',
        sector: 'Energy & Petrochemicals',
        trust_label: 'LIVE',
      },
      ZOMATO: {
        source: 'angel_one_smartapi',
        observed_at: '2026-12-13T10:29:00Z',
        sector: null,
        trust_label: 'CACHED',
      },
    },
    total_portfolio_value: 100000,
    cash_balance: 40000,
    equity_market_value: 60000,
    cash_weight_pct: 40,
    equity_weight_pct: 60,
    sector_exposures: [
      { sector: 'Energy & Petrochemicals', market_value: 45000, weight_pct: 45, securities_count: 1 },
    ],
    sector_data_complete: false,
    hhi_concentration_score: 3500,
    top_holding_symbol: 'RELIANCE',
    top_holding_pct: 45,
    top_3_concentration_pct: 60,
    diversification_score: 6.5,
    top_contributors: [],
    top_detractors: [],
    scenario_shock_15pct_it: null,
    risk_alignment: {
      risk_band: 'Conservative',
      status: 'REVIEW',
      reasons: ['RELIANCE is 45.0% of the portfolio (above 25% illustrative threshold for Conservative).'],
    },
    is_complete: true,
    missing_data_fields: [],
    statutory_disclaimer: 'Educational only.',
    ...overrides,
  };
}

describe('Portfolio Health Domain Helpers', () => {
  it('formats trust labels exactly as specified', () => {
    assert.equal(formatTrustLabel('LIVE'), 'Live');
    assert.equal(formatTrustLabel('CACHED'), 'Cached');
    assert.equal(formatTrustLabel('HISTORICAL_REPLAY'), 'Historical replay');
    assert.equal(formatTrustLabel('END_OF_DAY'), 'End-of-day');
    assert.equal(formatTrustLabel('UNAVAILABLE'), 'Unavailable');
  });

  it('formats timestamps in Asia/Kolkata (IST)', () => {
    const formatted = formatIstTimestamp('2026-12-13T10:30:00Z');
    assert.ok(formatted.includes('IST'));
    assert.ok(formatted.includes('4:00:00 pm') || formatted.includes('04:00:00 pm'));
    assert.equal(formatIstTimestamp(null), 'Unavailable');
  });

  it('renders null metrics as Unavailable, never 0', () => {
    assert.equal(formatNullableCurrency(null), 'Unavailable');
    assert.equal(formatNullablePercent(null), 'Unavailable');
    assert.equal(formatNullableCurrency(0), '₹0.00');
  });

  it('builds COMPLETE view-model with unclassified sector row', () => {
    const vm = buildPortfolioHealthViewModel(makeBaseReport());
    assert.equal(vm.status, 'COMPLETE');
    assert.equal(vm.showUnclassifiedSectorRow, true);
    assert.deepEqual(vm.unclassifiedSymbols, ['ZOMATO']);
    assert.equal(vm.riskAlignmentStatus, 'REVIEW');
    assert.equal(vm.quoteRows.length, 2);
    assert.equal(vm.quoteRows[0].trustLabelText, 'Live');
    assert.equal(vm.quoteRows[1].trustLabelText, 'Cached');
  });

  it('builds EMPTY and PARTIAL_UNAVAILABLE view-models without fake numbers', () => {
    const emptyVm = buildPortfolioHealthViewModel(
      makeBaseReport({
        data_status: 'EMPTY',
        active_positions_count: 0,
        priced_positions_count: 0,
        quote_metadata: {},
        equity_market_value: 0,
        top_holding_symbol: null,
        top_holding_pct: null,
        diversification_score: null,
        sector_exposures: [],
        sector_data_complete: true,
        risk_alignment: { risk_band: null, status: 'NO_ASSESSMENT', reasons: [] },
      }),
    );
    assert.equal(emptyVm.status, 'EMPTY');
    assert.equal(emptyVm.topHoldingText, 'Unavailable');
    assert.equal(emptyVm.diversificationScoreText, 'Unavailable');
    assert.equal(emptyVm.riskAlignmentStatus, 'NO_ASSESSMENT');

    const partialVm = buildPortfolioHealthViewModel(
      makeBaseReport({
        data_status: 'PARTIAL_UNAVAILABLE',
        unpriced_symbols: ['TCS'],
        total_portfolio_value: null,
        equity_market_value: null,
        cash_weight_pct: null,
        equity_weight_pct: null,
        sector_exposures: null,
        top_holding_symbol: null,
        top_holding_pct: null,
        top_3_concentration_pct: null,
        diversification_score: null,
        risk_alignment: { risk_band: 'Moderate', status: 'UNAVAILABLE', reasons: [] },
      }),
    );
    assert.equal(partialVm.status, 'PARTIAL_UNAVAILABLE');
    assert.equal(partialVm.equityText, 'Unavailable');
    assert.equal(partialVm.totalText, 'Unavailable');
    assert.deepEqual(partialVm.unpricedSymbols, ['TCS']);
    assert.equal(partialVm.riskAlignmentStatus, 'UNAVAILABLE');
  });
});
