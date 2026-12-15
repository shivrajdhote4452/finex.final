class MostTradedItem {
  final String symbol;
  final int orderCount;
  final double totalQuantity;
  final double totalValue;

  const MostTradedItem({
    required this.symbol,
    required this.orderCount,
    required this.totalQuantity,
    required this.totalValue,
  });

  factory MostTradedItem.fromJson(Map<String, dynamic> json) {
    return MostTradedItem(
      symbol: (json['symbol'] as String?) ?? '',
      orderCount: (json['order_count'] as num?)?.toInt() ?? 0,
      totalQuantity: (json['total_quantity'] as num?)?.toDouble() ?? 0.0,
      totalValue: (json['total_value'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class TradingAnalyticsDataQuality {
  final Map<String, double> unmatchedSellQuantityBySymbol;

  const TradingAnalyticsDataQuality({required this.unmatchedSellQuantityBySymbol});

  factory TradingAnalyticsDataQuality.fromJson(Map<String, dynamic> json) {
    final raw = json['unmatched_sell_quantity_by_symbol'] as Map<String, dynamic>? ?? const {};
    return TradingAnalyticsDataQuality(
      unmatchedSellQuantityBySymbol: raw.map((k, v) => MapEntry(k, (v as num?)?.toDouble() ?? 0.0)),
    );
  }
}

class TradingAnalyticsReport {
  final String dataStatus;
  final double? realisedPnlTotal;
  final double? unrealisedPnl;
  final int closedLotsCount;
  final int winCount;
  final int lossCount;
  final int breakevenCount;
  final double? winRatePct;
  final double? avgHoldingDays;
  final double? quantityWeightedAvgHoldingDays;
  final List<MostTradedItem> mostTraded;
  final int filledOrdersCount;
  final String? firstTradeAt;
  final String? lastTradeAt;
  final List<AllocationHistoryPoint>? allocationHistory;
  final String allocationHistoryNote;
  final TradingAnalyticsDataQuality dataQuality;
  final String disclaimer;

  const TradingAnalyticsReport({
    required this.dataStatus,
    required this.realisedPnlTotal,
    required this.unrealisedPnl,
    required this.closedLotsCount,
    required this.winCount,
    required this.lossCount,
    required this.breakevenCount,
    required this.winRatePct,
    required this.avgHoldingDays,
    required this.quantityWeightedAvgHoldingDays,
    required this.mostTraded,
    required this.filledOrdersCount,
    required this.firstTradeAt,
    required this.lastTradeAt,
    this.allocationHistory,
    required this.allocationHistoryNote,
    required this.dataQuality,
    required this.disclaimer,
  });

  factory TradingAnalyticsReport.fromJson(Map<String, dynamic> json) {
    final rawMost = json['most_traded'] as List<dynamic>? ?? const [];
    final rawHistory = json['allocation_history'] as List<dynamic>?;
    final rawDq = json['data_quality'] as Map<String, dynamic>? ?? const {};

    return TradingAnalyticsReport(
      dataStatus: (json['data_status'] as String?) ?? 'NO_TRADES',
      realisedPnlTotal: (json['realised_pnl_total'] as num?)?.toDouble(),
      unrealisedPnl: (json['unrealised_pnl'] as num?)?.toDouble(),
      closedLotsCount: (json['closed_lots_count'] as num?)?.toInt() ?? 0,
      winCount: (json['win_count'] as num?)?.toInt() ?? 0,
      lossCount: (json['loss_count'] as num?)?.toInt() ?? 0,
      breakevenCount: (json['breakeven_count'] as num?)?.toInt() ?? 0,
      winRatePct: (json['win_rate_pct'] as num?)?.toDouble(),
      avgHoldingDays: (json['avg_holding_days'] as num?)?.toDouble(),
      quantityWeightedAvgHoldingDays: (json['quantity_weighted_avg_holding_days'] as num?)?.toDouble(),
      mostTraded: rawMost.whereType<Map<String, dynamic>>().map(MostTradedItem.fromJson).toList(),
      filledOrdersCount: (json['filled_orders_count'] as num?)?.toInt() ?? 0,
      firstTradeAt: json['first_trade_at'] as String?,
      lastTradeAt: json['last_trade_at'] as String?,
      allocationHistory: rawHistory
          ?.whereType<Map<String, dynamic>>()
          .map(AllocationHistoryPoint.fromJson)
          .toList(),
      allocationHistoryNote: (json['allocation_history_note'] as String?) ??
          'Not enough data yet — daily allocation snapshots build up over time.',
      dataQuality: TradingAnalyticsDataQuality.fromJson(rawDq),
      disclaimer: (json['disclaimer'] as String?) ?? '',
    );
  }
}

class AllocationHistoryPoint {
  final String date;
  final double cashWeightPct;
  final double equityWeightPct;
  final double totalValue;

  const AllocationHistoryPoint({
    required this.date,
    required this.cashWeightPct,
    required this.equityWeightPct,
    required this.totalValue,
  });

  factory AllocationHistoryPoint.fromJson(Map<String, dynamic> json) {
    return AllocationHistoryPoint(
      date: (json['date'] as String?) ?? '',
      cashWeightPct: (json['cash_weight_pct'] as num?)?.toDouble() ?? 0.0,
      equityWeightPct: (json['equity_weight_pct'] as num?)?.toDouble() ?? 0.0,
      totalValue: (json['total_value'] as num?)?.toDouble() ?? 0.0,
    );
  }
}
