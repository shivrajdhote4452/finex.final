import type {
  PortfolioDataStatus,
  PortfolioIntelligenceReport,
  QuoteTrustLabel,
  RiskAlignmentStatus,
} from '../api/client.ts';

export const TRUST_LABEL_TEXT: Record<QuoteTrustLabel, string> = {
  LIVE: 'Live',
  CACHED: 'Cached',
  HISTORICAL_REPLAY: 'Historical replay',
  END_OF_DAY: 'End-of-day',
  UNAVAILABLE: 'Unavailable',
};

export function formatTrustLabel(label: QuoteTrustLabel): string {
  return TRUST_LABEL_TEXT[label] ?? 'Unavailable';
}

export function formatIstTimestamp(isoString: string | null | undefined): string {
  if (!isoString) return 'Unavailable';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date) + ' IST'
  );
}

export function formatNullableCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Unavailable';
  }
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatNullablePercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Unavailable';
  }
  return `${value.toFixed(1)}%`;
}

export function formatNullableScore(value: number | null | undefined, maxLabel = ' / 10'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Unavailable';
  }
  return `${value.toFixed(1)}${maxLabel}`;
}

export function getUnclassifiedSymbols(report: PortfolioIntelligenceReport): string[] {
  return Object.entries(report.quote_metadata || {})
    .filter(([, meta]) => meta.sector === null)
    .map(([sym]) => sym)
    .sort();
}

export interface QuoteTrustRow {
  symbol: string;
  source: string;
  observedAtIst: string;
  sector: string | null;
  trustLabel: QuoteTrustLabel;
  trustLabelText: string;
}

export interface PortfolioHealthViewModel {
  status: PortfolioDataStatus;
  generatedAtIst: string;
  cashText: string;
  equityText: string;
  totalText: string;
  cashWeightPct: number | null;
  equityWeightPct: number | null;
  cashWeightText: string;
  equityWeightText: string;
  activePositionsCount: number;
  pricedPositionsCount: number;
  unpricedSymbols: string[];
  topHoldingText: string;
  top3ConcentrationText: string;
  diversificationScoreText: string;
  sectorExposures: NonNullable<PortfolioIntelligenceReport['sector_exposures']>;
  sectorDataComplete: boolean;
  unclassifiedSymbols: string[];
  showUnclassifiedSectorRow: boolean;
  riskAlignmentStatus: RiskAlignmentStatus;
  riskBand: string | null;
  riskReasons: string[];
  quoteRows: QuoteTrustRow[];
}

export function buildPortfolioHealthViewModel(report: PortfolioIntelligenceReport): PortfolioHealthViewModel {
  const unclassifiedSymbols = getUnclassifiedSymbols(report);
  const quoteRows: QuoteTrustRow[] = Object.entries(report.quote_metadata || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([symbol, meta]) => ({
      symbol,
      source: meta.source || 'Unavailable',
      observedAtIst: formatIstTimestamp(meta.observed_at),
      sector: meta.sector,
      trustLabel: meta.trust_label,
      trustLabelText: formatTrustLabel(meta.trust_label),
    }));

  const topHoldingText =
    report.top_holding_symbol && report.top_holding_pct !== null
      ? `${report.top_holding_symbol} (${formatNullablePercent(report.top_holding_pct)})`
      : 'Unavailable';

  return {
    status: report.data_status,
    generatedAtIst: formatIstTimestamp(report.generated_at),
    cashText: formatNullableCurrency(report.cash_balance),
    equityText: formatNullableCurrency(report.equity_market_value),
    totalText: formatNullableCurrency(report.total_portfolio_value),
    cashWeightPct: report.cash_weight_pct,
    equityWeightPct: report.equity_weight_pct,
    cashWeightText: formatNullablePercent(report.cash_weight_pct),
    equityWeightText: formatNullablePercent(report.equity_weight_pct),
    activePositionsCount: report.active_positions_count,
    pricedPositionsCount: report.priced_positions_count,
    unpricedSymbols: report.unpriced_symbols || [],
    topHoldingText,
    top3ConcentrationText: formatNullablePercent(report.top_3_concentration_pct),
    diversificationScoreText: formatNullableScore(report.diversification_score, ' / 10'),
    sectorExposures: report.sector_exposures ?? [],
    sectorDataComplete: report.sector_data_complete,
    unclassifiedSymbols,
    showUnclassifiedSectorRow: !report.sector_data_complete && unclassifiedSymbols.length > 0,
    riskAlignmentStatus: report.risk_alignment?.status ?? 'UNAVAILABLE',
    riskBand: report.risk_alignment?.risk_band ?? null,
    riskReasons: report.risk_alignment?.reasons ?? [],
    quoteRows,
  };
}
