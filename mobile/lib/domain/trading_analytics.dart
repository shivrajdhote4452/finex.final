import '../models/trading_analytics.dart';

String formatAnalyticsCurrency(double? value) {
  if (value == null || !value.isFinite) return 'Unavailable';
  final sign = value < 0 ? '-' : '';
  return '$sign₹${value.abs().toStringAsFixed(2)}';
}

String formatAnalyticsPercent(double? value) {
  if (value == null || !value.isFinite) return 'Unavailable';
  return '${value.toStringAsFixed(1)}%';
}

String formatHoldingDays(double? value) {
  if (value == null || !value.isFinite) return 'Unavailable';
  return '${value.toStringAsFixed(1)} days';
}

class TradingAnalyticsViewModel {
  final String status;
  final String realisedPnlText;
  final String unrealisedPnlText;
  final String winRateText;
  final String avgHoldingDaysText;
  final String weightedHoldingDaysText;
  final int closedLotsCount;
  final int winCount;
  final int lossCount;
  final int breakevenCount;
  final int filledOrdersCount;
  final List<MostTradedItem> mostTraded;
  final List<AllocationHistoryPoint>? allocationHistory;
  final String allocationHistoryNote;

  const TradingAnalyticsViewModel({
    required this.status,
    required this.realisedPnlText,
    required this.unrealisedPnlText,
    required this.winRateText,
    required this.avgHoldingDaysText,
    required this.weightedHoldingDaysText,
    required this.closedLotsCount,
    required this.winCount,
    required this.lossCount,
    required this.breakevenCount,
    required this.filledOrdersCount,
    required this.mostTraded,
    this.allocationHistory,
    required this.allocationHistoryNote,
  });
}

class FormattedAllocationRow {
  final String date;
  final String equityPctText;
  final String cashPctText;
  final String totalValueText;

  const FormattedAllocationRow({
    required this.date,
    required this.equityPctText,
    required this.cashPctText,
    required this.totalValueText,
  });
}

FormattedAllocationRow formatAllocationHistoryRow(AllocationHistoryPoint point) {
  return FormattedAllocationRow(
    date: point.date,
    equityPctText: formatAnalyticsPercent(point.equityWeightPct),
    cashPctText: formatAnalyticsPercent(point.cashWeightPct),
    totalValueText: formatAnalyticsCurrency(point.totalValue),
  );
}

TradingAnalyticsViewModel buildTradingAnalyticsViewModel(TradingAnalyticsReport report) {
  return TradingAnalyticsViewModel(
    status: report.dataStatus,
    realisedPnlText: formatAnalyticsCurrency(report.realisedPnlTotal),
    unrealisedPnlText: formatAnalyticsCurrency(report.unrealisedPnl),
    winRateText: formatAnalyticsPercent(report.winRatePct),
    avgHoldingDaysText: formatHoldingDays(report.avgHoldingDays),
    weightedHoldingDaysText: formatHoldingDays(report.quantityWeightedAvgHoldingDays),
    closedLotsCount: report.closedLotsCount,
    winCount: report.winCount,
    lossCount: report.lossCount,
    breakevenCount: report.breakevenCount,
    filledOrdersCount: report.filledOrdersCount,
    mostTraded: report.mostTraded,
    allocationHistory: report.allocationHistory,
    allocationHistoryNote: report.allocationHistoryNote,
  );
}
