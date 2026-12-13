import '../models/trade_journal.dart';
import '../services/api_client.dart';

class JournalStrategyOption {
  final String value;
  final String label;

  const JournalStrategyOption(this.value, this.label);
}

const List<JournalStrategyOption> journalStrategies = [
  JournalStrategyOption('LEARNING', 'Learning'),
  JournalStrategyOption('DIVERSIFICATION', 'Diversification'),
  JournalStrategyOption('CHART_PRACTICE', 'Chart Practice'),
  JournalStrategyOption('SIMULATION', 'Simulation'),
  JournalStrategyOption('OTHER', 'Other'),
];

const Set<String> validJournalStrategies = {
  'LEARNING',
  'DIVERSIFICATION',
  'CHART_PRACTICE',
  'SIMULATION',
  'OTHER',
};

class JournalFormState {
  final String thesis;
  final String strategyType;
  final int? confidenceLevel;
  final String preTradeNotes;
  final String reflection;

  const JournalFormState({
    this.thesis = '',
    this.strategyType = '',
    this.confidenceLevel,
    this.preTradeNotes = '',
    this.reflection = '',
  });
}

JournalFormState entryToFormState(TradeJournalEntry? entry) {
  if (entry == null) return const JournalFormState();
  return JournalFormState(
    thesis: entry.thesis ?? '',
    strategyType: entry.strategyType ?? '',
    confidenceLevel: entry.confidenceLevel,
    preTradeNotes: entry.preTradeNotes ?? '',
    reflection: entry.reflection ?? '',
  );
}

class JournalPayloadResult {
  final TradeJournalUpsertPayload? payload;
  final String? error;

  const JournalPayloadResult({this.payload, this.error});
}

JournalPayloadResult buildJournalPayload(JournalFormState form) {
  final thesis = form.thesis.trim().isEmpty ? null : form.thesis.trim();
  final preTradeNotes = form.preTradeNotes.trim().isEmpty ? null : form.preTradeNotes.trim();
  final reflection = form.reflection.trim().isEmpty ? null : form.reflection.trim();
  final strategyType = form.strategyType.trim().isEmpty ? null : form.strategyType.trim();
  final confidenceLevel = form.confidenceLevel;

  if (strategyType != null && !validJournalStrategies.contains(strategyType)) {
    return const JournalPayloadResult(error: 'Please select a valid strategy.');
  }
  if (confidenceLevel != null && (confidenceLevel < 1 || confidenceLevel > 5)) {
    return const JournalPayloadResult(error: 'Confidence level must be between 1 and 5.');
  }
  if (thesis != null && thesis.length > 1000) {
    return const JournalPayloadResult(error: 'Thesis must be 1000 characters or fewer.');
  }
  if (preTradeNotes != null && preTradeNotes.length > 2000) {
    return const JournalPayloadResult(error: 'Pre-trade notes must be 2000 characters or fewer.');
  }
  if (reflection != null && reflection.length > 2000) {
    return const JournalPayloadResult(error: 'Reflection must be 2000 characters or fewer.');
  }
  if (thesis == null &&
      strategyType == null &&
      confidenceLevel == null &&
      preTradeNotes == null &&
      reflection == null) {
    return const JournalPayloadResult(error: 'Please fill in at least one journal field before saving.');
  }

  return JournalPayloadResult(
    payload: TradeJournalUpsertPayload(
      thesis: thesis,
      strategyType: strategyType,
      confidenceLevel: confidenceLevel,
      preTradeNotes: preTradeNotes,
      reflection: reflection,
    ),
  );
}

String formatPlainTextNote(String? value) {
  if (value == null) return '';
  return value;
}

String friendlyJournalError(Object error) {
  if (error is ApiException) {
    if (error.statusCode == 404) {
      return 'Order or journal entry was not found.';
    }
    if (error.statusCode == 422) {
      return 'Please check your journal fields and try again.';
    }
    return error.message;
  }
  return 'Unable to complete journal request. Please try again.';
}
