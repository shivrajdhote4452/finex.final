import '../models/portfolio_intelligence.dart';

const Map<String, String> trustLabelTextMap = {
  'LIVE': 'Live',
  'CACHED': 'Cached',
  'HISTORICAL_REPLAY': 'Historical replay',
  'END_OF_DAY': 'End-of-day',
  'UNAVAILABLE': 'Unavailable',
};

String formatTrustLabel(String label) {
  return trustLabelTextMap[label] ?? 'Unavailable';
}

String formatIstTimestamp(String? isoString) {
  if (isoString == null || isoString.trim().isEmpty) return 'Unavailable';
  final parsed = DateTime.tryParse(isoString);
  if (parsed == null) return 'Unavailable';
  final ist = parsed.toUtc().add(const Duration(hours: 5, minutes: 30));
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  final day = ist.day.toString().padLeft(2, '0');
  final month = months[ist.month - 1];
  final year = ist.year;
  final hour12 = ist.hour % 12 == 0 ? 12 : ist.hour % 12;
  final minute = ist.minute.toString().padLeft(2, '0');
  final second = ist.second.toString().padLeft(2, '0');
  final period = ist.hour >= 12 ? 'pm' : 'am';
  return '$day $month $year, $hour12:$minute:$second $period IST';
}

String formatNullableCurrency(double? value) {
  if (value == null || !value.isFinite) return 'Unavailable';
  return '₹${value.toStringAsFixed(2)}';
}

String formatNullablePercent(double? value) {
  if (value == null || !value.isFinite) return 'Unavailable';
  return '${value.toStringAsFixed(1)}%';
}

String formatNullableScore(double? value, {String suffix = ' / 10'}) {
  if (value == null || !value.isFinite) return 'Unavailable';
  return '${value.toStringAsFixed(1)}$suffix';
}

List<String> getUnclassifiedSymbols(PortfolioIntelligenceReport report) {
  final symbols = report.quoteMetadata.entries
      .where((e) => e.value.sector == null)
      .map((e) => e.key)
      .toList();
  symbols.sort();
  return symbols;
}

class QuoteTrustRow {
  final String symbol;
  final String source;
  final String observedAtIst;
  final String? sector;
  final String trustLabel;
  final String trustLabelText;

  const QuoteTrustRow({
    required this.symbol,
    required this.source,
    required this.observedAtIst,
    required this.sector,
    required this.trustLabel,
    required this.trustLabelText,
  });
}

class PortfolioHealthViewModel {
  final String status;
  final String generatedAtIst;
  final String cashText;
  final String equityText;
  final String totalText;
  final double? cashWeightPct;
  final double? equityWeightPct;
  final String cashWeightText;
  final String equityWeightText;
  final int activePositionsCount;
  final int pricedPositionsCount;
  final List<String> unpricedSymbols;
  final String topHoldingText;
  final String top3ConcentrationText;
  final String diversificationScoreText;
  final List<SectorExposureItem> sectorExposures;
  final bool sectorDataComplete;
  final List<String> unclassifiedSymbols;
  final bool showUnclassifiedSectorRow;
  final String riskAlignmentStatus;
  final String? riskBand;
  final List<String> riskReasons;
  final List<QuoteTrustRow> quoteRows;

  const PortfolioHealthViewModel({
    required this.status,
    required this.generatedAtIst,
    required this.cashText,
    required this.equityText,
    required this.totalText,
    required this.cashWeightPct,
    required this.equityWeightPct,
    required this.cashWeightText,
    required this.equityWeightText,
    required this.activePositionsCount,
    required this.pricedPositionsCount,
    required this.unpricedSymbols,
    required this.topHoldingText,
    required this.top3ConcentrationText,
    required this.diversificationScoreText,
    required this.sectorExposures,
    required this.sectorDataComplete,
    required this.unclassifiedSymbols,
    required this.showUnclassifiedSectorRow,
    required this.riskAlignmentStatus,
    required this.riskBand,
    required this.riskReasons,
    required this.quoteRows,
  });
}

PortfolioHealthViewModel buildPortfolioHealthViewModel(PortfolioIntelligenceReport report) {
  final unclassifiedSymbols = getUnclassifiedSymbols(report);
  final sortedEntries = report.quoteMetadata.entries.toList()..sort((a, b) => a.key.compareTo(b.key));
  final quoteRows = sortedEntries
      .map(
        (e) => QuoteTrustRow(
          symbol: e.key,
          source: (e.value.source != null && e.value.source!.isNotEmpty) ? e.value.source! : 'Unavailable',
          observedAtIst: formatIstTimestamp(e.value.observedAt),
          sector: e.value.sector,
          trustLabel: e.value.trustLabel,
          trustLabelText: formatTrustLabel(e.value.trustLabel),
        ),
      )
      .toList();

  final topHoldingText = (report.topHoldingSymbol != null && report.topHoldingPct != null)
      ? '${report.topHoldingSymbol} (${formatNullablePercent(report.topHoldingPct)})'
      : 'Unavailable';

  return PortfolioHealthViewModel(
    status: report.dataStatus,
    generatedAtIst: formatIstTimestamp(report.generatedAt),
    cashText: formatNullableCurrency(report.cashBalance),
    equityText: formatNullableCurrency(report.equityMarketValue),
    totalText: formatNullableCurrency(report.totalPortfolioValue),
    cashWeightPct: report.cashWeightPct,
    equityWeightPct: report.equityWeightPct,
    cashWeightText: formatNullablePercent(report.cashWeightPct),
    equityWeightText: formatNullablePercent(report.equityWeightPct),
    activePositionsCount: report.activePositionsCount,
    pricedPositionsCount: report.pricedPositionsCount,
    unpricedSymbols: report.unpricedSymbols,
    topHoldingText: topHoldingText,
    top3ConcentrationText: formatNullablePercent(report.top3ConcentrationPct),
    diversificationScoreText: formatNullableScore(report.diversificationScore),
    sectorExposures: report.sectorExposures ?? const [],
    sectorDataComplete: report.sectorDataComplete,
    unclassifiedSymbols: unclassifiedSymbols,
    showUnclassifiedSectorRow: !report.sectorDataComplete && unclassifiedSymbols.isNotEmpty,
    riskAlignmentStatus: report.riskAlignment?.status ?? 'UNAVAILABLE',
    riskBand: report.riskAlignment?.riskBand,
    riskReasons: report.riskAlignment?.reasons ?? const [],
    quoteRows: quoteRows,
  );
}
