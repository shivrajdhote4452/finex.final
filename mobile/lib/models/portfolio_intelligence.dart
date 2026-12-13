class QuoteMetadataItem {
  final String? source;
  final String? observedAt;
  final String? sector;
  final String trustLabel;

  const QuoteMetadataItem({
    required this.source,
    required this.observedAt,
    required this.sector,
    required this.trustLabel,
  });

  factory QuoteMetadataItem.fromJson(Map<String, dynamic> json) {
    return QuoteMetadataItem(
      source: json['source'] as String?,
      observedAt: json['observed_at'] as String?,
      sector: json['sector'] as String?,
      trustLabel: (json['trust_label'] as String?) ?? 'UNAVAILABLE',
    );
  }
}

class SectorExposureItem {
  final String sector;
  final double marketValue;
  final double weightPct;
  final int securitiesCount;

  const SectorExposureItem({
    required this.sector,
    required this.marketValue,
    required this.weightPct,
    required this.securitiesCount,
  });

  factory SectorExposureItem.fromJson(Map<String, dynamic> json) {
    return SectorExposureItem(
      sector: (json['sector'] as String?) ?? '',
      marketValue: (json['market_value'] as num?)?.toDouble() ?? 0.0,
      weightPct: (json['weight_pct'] as num?)?.toDouble() ?? 0.0,
      securitiesCount: (json['securities_count'] as num?)?.toInt() ?? 0,
    );
  }
}

class RiskAlignmentResult {
  final String? riskBand;
  final String status;
  final List<String> reasons;

  const RiskAlignmentResult({
    required this.riskBand,
    required this.status,
    required this.reasons,
  });

  factory RiskAlignmentResult.fromJson(Map<String, dynamic> json) {
    final rawReasons = json['reasons'] as List<dynamic>? ?? const [];
    return RiskAlignmentResult(
      riskBand: json['risk_band'] as String?,
      status: (json['status'] as String?) ?? 'UNAVAILABLE',
      reasons: rawReasons.map((e) => e.toString()).toList(),
    );
  }
}

class PortfolioIntelligenceReport {
  final String snapshotDate;
  final String generatedAt;
  final String dataStatus;
  final int activePositionsCount;
  final int pricedPositionsCount;
  final List<String> unpricedSymbols;
  final Map<String, QuoteMetadataItem> quoteMetadata;
  final double? totalPortfolioValue;
  final double cashBalance;
  final double? equityMarketValue;
  final double? cashWeightPct;
  final double? equityWeightPct;
  final List<SectorExposureItem>? sectorExposures;
  final bool sectorDataComplete;
  final double? hhiConcentrationScore;
  final String? topHoldingSymbol;
  final double? topHoldingPct;
  final double? top3ConcentrationPct;
  final double? diversificationScore;
  final RiskAlignmentResult? riskAlignment;
  final bool isComplete;
  final List<String> missingDataFields;
  final String statutoryDisclaimer;

  const PortfolioIntelligenceReport({
    required this.snapshotDate,
    required this.generatedAt,
    required this.dataStatus,
    required this.activePositionsCount,
    required this.pricedPositionsCount,
    required this.unpricedSymbols,
    required this.quoteMetadata,
    required this.totalPortfolioValue,
    required this.cashBalance,
    required this.equityMarketValue,
    required this.cashWeightPct,
    required this.equityWeightPct,
    required this.sectorExposures,
    required this.sectorDataComplete,
    required this.hhiConcentrationScore,
    required this.topHoldingSymbol,
    required this.topHoldingPct,
    required this.top3ConcentrationPct,
    required this.diversificationScore,
    required this.riskAlignment,
    required this.isComplete,
    required this.missingDataFields,
    required this.statutoryDisclaimer,
  });

  factory PortfolioIntelligenceReport.fromJson(Map<String, dynamic> json) {
    final rawMeta = json['quote_metadata'] as Map<String, dynamic>? ?? const {};
    final quoteMetadata = <String, QuoteMetadataItem>{};
    for (final entry in rawMeta.entries) {
      if (entry.value is Map<String, dynamic>) {
        quoteMetadata[entry.key] = QuoteMetadataItem.fromJson(entry.value as Map<String, dynamic>);
      }
    }

    final rawSectors = json['sector_exposures'] as List<dynamic>?;
    final sectorExposures = rawSectors
        ?.whereType<Map<String, dynamic>>()
        .map(SectorExposureItem.fromJson)
        .toList();

    final rawRisk = json['risk_alignment'] as Map<String, dynamic>?;

    return PortfolioIntelligenceReport(
      snapshotDate: (json['snapshot_date'] as String?) ?? '',
      generatedAt: (json['generated_at'] as String?) ?? '',
      dataStatus: (json['data_status'] as String?) ?? 'UNAVAILABLE',
      activePositionsCount: (json['active_positions_count'] as num?)?.toInt() ?? 0,
      pricedPositionsCount: (json['priced_positions_count'] as num?)?.toInt() ?? 0,
      unpricedSymbols: (json['unpriced_symbols'] as List<dynamic>? ?? const []).map((e) => e.toString()).toList(),
      quoteMetadata: quoteMetadata,
      totalPortfolioValue: (json['total_portfolio_value'] as num?)?.toDouble(),
      cashBalance: (json['cash_balance'] as num?)?.toDouble() ?? 0.0,
      equityMarketValue: (json['equity_market_value'] as num?)?.toDouble(),
      cashWeightPct: (json['cash_weight_pct'] as num?)?.toDouble(),
      equityWeightPct: (json['equity_weight_pct'] as num?)?.toDouble(),
      sectorExposures: sectorExposures,
      sectorDataComplete: (json['sector_data_complete'] as bool?) ?? true,
      hhiConcentrationScore: (json['hhi_concentration_score'] as num?)?.toDouble(),
      topHoldingSymbol: json['top_holding_symbol'] as String?,
      topHoldingPct: (json['top_holding_pct'] as num?)?.toDouble(),
      top3ConcentrationPct: (json['top_3_concentration_pct'] as num?)?.toDouble(),
      diversificationScore: (json['diversification_score'] as num?)?.toDouble(),
      riskAlignment: rawRisk != null ? RiskAlignmentResult.fromJson(rawRisk) : null,
      isComplete: (json['is_complete'] as bool?) ?? false,
      missingDataFields: (json['missing_data_fields'] as List<dynamic>? ?? const []).map((e) => e.toString()).toList(),
      statutoryDisclaimer: (json['statutory_disclaimer'] as String?) ?? '',
    );
  }
}
