import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { computeBenchmarkComparison } from '../src/domain/portfolioBenchmark.ts';

describe('Portfolio vs NIFTY 50 Benchmark Comparison', () => {
  test('1. Computes outperformance alpha accurately when portfolio beats NIFTY 50', () => {
    const res = computeBenchmarkComparison({
      portfolioDayPct: 1.45,
      totalHoldingsValue: 31587.25,
      unrealizedPnL: 3298.25,
      benchmarkPrice: 24180.8,
      benchmarkDayPct: 0.45,
    });

    assert.strictEqual(res.portfolioDayPct, 1.45);
    assert.strictEqual(res.benchmarkPrice, 24180.8);
    assert.strictEqual(res.benchmarkDayPct, 0.45);
    assert.strictEqual(res.relativeDayAlphaPct, 1.0);
    assert.ok(res.statusLabel.includes('Outperforming NIFTY 50 today (+1.00%)'));
    assert.ok(res.portfolioOverallPct > 11.6);
  });

  test('2. Computes trailing alpha accurately when portfolio lags NIFTY 50', () => {
    const res = computeBenchmarkComparison({
      portfolioDayPct: -0.3,
      totalHoldingsValue: 30000,
      unrealizedPnL: 0,
      benchmarkPrice: 24200,
      benchmarkDayPct: 0.7,
    });

    assert.strictEqual(res.relativeDayAlphaPct, -1.0);
    assert.ok(res.statusLabel.includes('Trailing NIFTY 50 today (-1.00%)'));
  });

  test('3. Handles unavailable benchmark gracefully without NaN', () => {
    const res = computeBenchmarkComparison({
      portfolioDayPct: 0.5,
      totalHoldingsValue: 0,
      unrealizedPnL: 0,
      benchmarkPrice: null,
      benchmarkDayPct: null,
    });

    assert.strictEqual(res.benchmarkPrice, null);
    assert.strictEqual(res.benchmarkDayPct, null);
    assert.strictEqual(res.relativeDayAlphaPct, null);
    assert.strictEqual(res.statusLabel, 'Benchmark unavailable');
  });
});
