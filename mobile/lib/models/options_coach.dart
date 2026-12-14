class OptionsCoachRequest {
  final String underlying; // NIFTY | BANKNIFTY | FINNIFTY
  final String view; // BULLISH | BEARISH | NEUTRAL
  final String riskAppetite; // CONSERVATIVE | MODERATE | AGGRESSIVE
  final double maxLossBudgetInr;
  final String expiryPreference; // NEAREST | NEXT

  const OptionsCoachRequest({
    required this.underlying,
    required this.view,
    required this.riskAppetite,
    required this.maxLossBudgetInr,
    this.expiryPreference = 'NEAREST',
  });

  Map<String, dynamic> toJson() => {
        'underlying': underlying,
        'view': view,
        'risk_appetite': riskAppetite,
        'max_loss_budget_inr': maxLossBudgetInr,
        'expiry_preference': expiryPreference,
      };
}

class CoachLeg {
  final String action; // BUY | SELL
  final String optionType; // CE | PE
  final double strike;
  final String expiry;
  final double premium;
  final int lotSize;
  final double? delta;
  final double? theta;
  final double? vega;
  final double? gamma;

  const CoachLeg({
    required this.action,
    required this.optionType,
    required this.strike,
    required this.expiry,
    required this.premium,
    required this.lotSize,
    this.delta,
    this.theta,
    this.vega,
    this.gamma,
  });

  factory CoachLeg.fromJson(Map<String, dynamic> json) {
    return CoachLeg(
      action: (json['action'] ?? '').toString(),
      optionType: (json['option_type'] ?? '').toString(),
      strike: (json['strike'] as num?)?.toDouble() ?? 0.0,
      expiry: (json['expiry'] ?? '').toString(),
      premium: (json['premium'] as num?)?.toDouble() ?? 0.0,
      lotSize: (json['lot_size'] as num?)?.toInt() ?? 0,
      delta: (json['delta'] as num?)?.toDouble(),
      theta: (json['theta'] as num?)?.toDouble(),
      vega: (json['vega'] as num?)?.toDouble(),
      gamma: (json['gamma'] as num?)?.toDouble(),
    );
  }
}

class PayoffPoint {
  final double movePct;
  final double underlyingPrice;
  final double pnlInr;

  const PayoffPoint({
    required this.movePct,
    required this.underlyingPrice,
    required this.pnlInr,
  });

  factory PayoffPoint.fromJson(Map<String, dynamic> json) {
    return PayoffPoint(
      movePct: (json['move_pct'] as num?)?.toDouble() ?? 0.0,
      underlyingPrice: (json['underlying_price'] as num?)?.toDouble() ?? 0.0,
      pnlInr: (json['pnl_inr'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class OptionsCoachResponse {
  final String status; // OK | NEUTRAL_NO_TRADE | BUDGET_TOO_LOW | CHAIN_UNAVAILABLE
  final String underlying;
  final double? spotPrice;
  final String? strategyName;
  final int lots;
  final List<CoachLeg> legs;
  final double? netPremiumPerLotInr;
  final double? maxLossInr;
  final double? maxGainInr;
  final double? minimumRequiredInr;
  final List<double> breakevens;
  final List<PayoffPoint> payoffTable;
  final String explanation;
  final String? learningSuggestion;
  final String dataLabel;
  final String disclaimer;

  const OptionsCoachResponse({
    required this.status,
    required this.underlying,
    this.spotPrice,
    this.strategyName,
    this.lots = 0,
    this.legs = const [],
    this.netPremiumPerLotInr,
    this.maxLossInr,
    this.maxGainInr,
    this.minimumRequiredInr,
    this.breakevens = const [],
    this.payoffTable = const [],
    required this.explanation,
    this.learningSuggestion,
    required this.dataLabel,
    required this.disclaimer,
  });

  factory OptionsCoachResponse.fromJson(Map<String, dynamic> json) {
    final rawLegs = (json['legs'] as List<dynamic>?) ?? const [];
    final rawBreakevens = (json['breakevens'] as List<dynamic>?) ?? const [];
    final rawPayoff = (json['payoff_table'] as List<dynamic>?) ?? const [];
    return OptionsCoachResponse(
      status: (json['status'] ?? 'CHAIN_UNAVAILABLE').toString(),
      underlying: (json['underlying'] ?? '').toString(),
      spotPrice: (json['spot_price'] as num?)?.toDouble(),
      strategyName: json['strategy_name']?.toString(),
      lots: (json['lots'] as num?)?.toInt() ?? 0,
      legs: rawLegs.whereType<Map<String, dynamic>>().map(CoachLeg.fromJson).toList(),
      netPremiumPerLotInr: (json['net_premium_per_lot_inr'] as num?)?.toDouble(),
      maxLossInr: (json['max_loss_inr'] as num?)?.toDouble(),
      maxGainInr: (json['max_gain_inr'] as num?)?.toDouble(),
      minimumRequiredInr: (json['minimum_required_inr'] as num?)?.toDouble(),
      breakevens: rawBreakevens.whereType<num>().map((e) => e.toDouble()).toList(),
      payoffTable: rawPayoff.whereType<Map<String, dynamic>>().map(PayoffPoint.fromJson).toList(),
      explanation: (json['explanation'] ?? '').toString(),
      learningSuggestion: json['learning_suggestion']?.toString(),
      dataLabel: (json['data_label'] ?? 'UNAVAILABLE').toString(),
      disclaimer: (json['disclaimer'] ?? '').toString(),
    );
  }
}
