/**
 * Pure helper for comparing user's virtual portfolio performance against the NIFTY 50 benchmark.
 */

export interface BenchmarkComparison {
  portfolioDayPct: number;
  portfolioOverallPct: number;
  benchmarkSymbol: string;
  benchmarkPrice: number | null;
  benchmarkDayPct: number | null;
  relativeDayAlphaPct: number | null;
  statusLabel: string;
}

export function computeBenchmarkComparison(params: {
  portfolioDayPct: number;
  totalHoldingsValue: number;
  unrealizedPnL: number;
  benchmarkSymbol?: string;
  benchmarkPrice?: number | null;
  benchmarkDayPct?: number | null;
}): BenchmarkComparison {
  const {
    portfolioDayPct,
    totalHoldingsValue,
    unrealizedPnL,
    benchmarkSymbol = 'NIFTY 50',
    benchmarkPrice = null,
    benchmarkDayPct = null,
  } = params;

  const costBasis = totalHoldingsValue - unrealizedPnL;
  const portfolioOverallPct = costBasis > 0 ? (unrealizedPnL / costBasis) * 100 : 0;

  const validBenchPrice =
    benchmarkPrice !== null && Number.isFinite(Number(benchmarkPrice)) && Number(benchmarkPrice) > 0
      ? Number(benchmarkPrice)
      : null;
  const validBenchPct =
    benchmarkDayPct !== null && Number.isFinite(Number(benchmarkDayPct))
      ? Number(benchmarkDayPct)
      : null;

  const relativeDayAlphaPct =
    validBenchPct !== null ? Number((portfolioDayPct - validBenchPct).toFixed(2)) : null;

  let statusLabel = 'Benchmark unavailable';
  if (relativeDayAlphaPct !== null) {
    if (relativeDayAlphaPct > 0.05) {
      statusLabel = `Outperforming ${benchmarkSymbol} today (+${relativeDayAlphaPct.toFixed(2)}%)`;
    } else if (relativeDayAlphaPct < -0.05) {
      statusLabel = `Trailing ${benchmarkSymbol} today (${relativeDayAlphaPct.toFixed(2)}%)`;
    } else {
      statusLabel = `In line with ${benchmarkSymbol} today`;
    }
  }

  return {
    portfolioDayPct: Number(portfolioDayPct.toFixed(2)),
    portfolioOverallPct: Number(portfolioOverallPct.toFixed(2)),
    benchmarkSymbol,
    benchmarkPrice: validBenchPrice,
    benchmarkDayPct: validBenchPct !== null ? Number(validBenchPct.toFixed(2)) : null,
    relativeDayAlphaPct,
    statusLabel,
  };
}
