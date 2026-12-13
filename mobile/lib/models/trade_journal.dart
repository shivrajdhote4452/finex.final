class TradeJournalEntry {
  final String id;
  final String orderId;
  final String? thesis;
  final String? strategyType;
  final int? confidenceLevel;
  final String? preTradeNotes;
  final String? reflection;
  final String? createdAt;
  final String? updatedAt;

  const TradeJournalEntry({
    required this.id,
    required this.orderId,
    required this.thesis,
    required this.strategyType,
    required this.confidenceLevel,
    required this.preTradeNotes,
    required this.reflection,
    required this.createdAt,
    required this.updatedAt,
  });

  factory TradeJournalEntry.fromJson(Map<String, dynamic> json) {
    return TradeJournalEntry(
      id: (json['id'] as String?) ?? '',
      orderId: (json['order_id'] as String?) ?? '',
      thesis: json['thesis'] as String?,
      strategyType: json['strategy_type'] as String?,
      confidenceLevel: (json['confidence_level'] as num?)?.toInt(),
      preTradeNotes: json['pre_trade_notes'] as String?,
      reflection: json['reflection'] as String?,
      createdAt: json['created_at'] as String?,
      updatedAt: json['updated_at'] as String?,
    );
  }
}

class TradeJournalUpsertPayload {
  final String? thesis;
  final String? strategyType;
  final int? confidenceLevel;
  final String? preTradeNotes;
  final String? reflection;

  const TradeJournalUpsertPayload({
    this.thesis,
    this.strategyType,
    this.confidenceLevel,
    this.preTradeNotes,
    this.reflection,
  });

  Map<String, dynamic> toJson() {
    return {
      'thesis': thesis,
      'strategy_type': strategyType,
      'confidence_level': confidenceLevel,
      'pre_trade_notes': preTradeNotes,
      'reflection': reflection,
    };
  }
}

class TradeJournalListResponse {
  final List<TradeJournalEntry> items;
  final int total;
  final int limit;
  final int offset;

  const TradeJournalListResponse({
    required this.items,
    required this.total,
    required this.limit,
    required this.offset,
  });

  factory TradeJournalListResponse.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'] as List<dynamic>? ?? const [];
    return TradeJournalListResponse(
      items: rawItems.whereType<Map<String, dynamic>>().map(TradeJournalEntry.fromJson).toList(),
      total: (json['total'] as num?)?.toInt() ?? 0,
      limit: (json['limit'] as num?)?.toInt() ?? 50,
      offset: (json['offset'] as num?)?.toInt() ?? 0,
    );
  }
}
