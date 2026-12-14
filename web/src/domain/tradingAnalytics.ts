import type { AnalyticsDataStatus, MostTradedItem, TradingAnalyticsReport } from '../api/client.ts';

export function formatAnalyticsCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable';
  const sign = value < 0 ? '-' : '';
  return `${sign}₹${Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatAnalyticsPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable';
  return `${value.toFixed(1)}%`;
}

export function formatHoldingDays(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable';
  return `${value.toFixed(1)} days`;
}

export interface TradingAnalyticsViewModel {
  status: AnalyticsDataStatus;
  realisedPnlText: string;
  unrealisedPnlText: string;
  winRateText: string;
  avgHoldingDaysText: string;
  weightedHoldingDaysText: string;
  closedLotsCount: number;
  winCount: number;
  lossCount: number;
  breakevenCount: number;
  filledOrdersCount: number;
  mostTraded: MostTradedItem[];
  allocationHistoryNote: string;
  unmatchedSymbols: Array<{ symbol: string; quantity: number }>;
}

export function buildTradingAnalyticsViewModel(report: TradingAnalyticsReport): TradingAnalyticsViewModel {
  const unmatchedSymbols = Object.entries(report.data_quality?.unmatched_sell_quantity_by_symbol || {}).map(
    ([symbol, quantity]) => ({ symbol, quantity }),
  );
  return {
    status: report.data_status,
    realisedPnlText: formatAnalyticsCurrency(report.realised_pnl_total),
    unrealisedPnlText: formatAnalyticsCurrency(report.unrealised_pnl),
    winRateText: formatAnalyticsPercent(report.win_rate_pct),
    avgHoldingDaysText: formatHoldingDays(report.avg_holding_days),
    weightedHoldingDaysText: formatHoldingDays(report.quantity_weighted_avg_holding_days),
    closedLotsCount: report.closed_lots_count,
    winCount: report.win_count,
    lossCount: report.loss_count,
    breakevenCount: report.breakeven_count,
    filledOrdersCount: report.filled_orders_count,
    mostTraded: report.most_traded || [],
    allocationHistoryNote: report.allocation_history_note,
    unmatchedSymbols,
  };
}

export interface AllocationHistoryRow {
  date: string;
  cashPct: number;
  equityPct: number;
  cashLabel: string;
  equityLabel: string;
  totalValueText: string;
}

export function formatAllocationHistoryRows(
  history: Array<{ date: string; cash_weight_pct: number; equity_weight_pct: number; total_value: number }> | null | undefined,
): AllocationHistoryRow[] {
  if (!history || history.length < 2) return [];
  return history.map((pt) => {
    const cashPct = Math.max(0, Math.min(100, Number(pt.cash_weight_pct) || 0));
    const equityPct = Math.max(0, Math.min(100, Number(pt.equity_weight_pct) || 0));
    return {
      date: pt.date,
      cashPct,
      equityPct,
      cashLabel: `${cashPct.toFixed(1)}%`,
      equityLabel: `${equityPct.toFixed(1)}%`,
      totalValueText: formatAnalyticsCurrency(pt.total_value),
    };
  });
}
