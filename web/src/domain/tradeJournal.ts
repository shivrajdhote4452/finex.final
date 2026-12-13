import type { JournalStrategyType, TradeJournalEntry, TradeJournalUpsertPayload } from '../api/client.ts';

export const JOURNAL_STRATEGIES: ReadonlyArray<{ value: JournalStrategyType; label: string }> = [
  { value: 'LEARNING', label: 'Learning' },
  { value: 'DIVERSIFICATION', label: 'Diversification' },
  { value: 'CHART_PRACTICE', label: 'Chart Practice' },
  { value: 'SIMULATION', label: 'Simulation' },
  { value: 'OTHER', label: 'Other' },
];

export interface JournalFormState {
  thesis: string;
  strategyType: JournalStrategyType | '';
  confidenceLevel: string;
  preTradeNotes: string;
  reflection: string;
}

export function entryToFormState(entry: TradeJournalEntry | null | undefined): JournalFormState {
  return {
    thesis: entry?.thesis ?? '',
    strategyType: entry?.strategy_type ?? '',
    confidenceLevel: entry?.confidence_level != null ? String(entry.confidence_level) : '',
    preTradeNotes: entry?.pre_trade_notes ?? '',
    reflection: entry?.reflection ?? '',
  };
}

export function buildJournalPayload(form: JournalFormState): { payload: TradeJournalUpsertPayload | null; error: string | null } {
  const thesis = form.thesis.trim() || null;
  const preTradeNotes = form.preTradeNotes.trim() || null;
  const reflection = form.reflection.trim() || null;
  const strategyType = form.strategyType ? form.strategyType : null;

  let confidenceLevel: number | null = null;
  if (form.confidenceLevel.trim()) {
    const parsed = Number(form.confidenceLevel.trim());
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
      return { payload: null, error: 'Confidence level must be between 1 and 5.' };
    }
    confidenceLevel = parsed;
  }

  if (thesis && thesis.length > 1000) {
    return { payload: null, error: 'Thesis must be 1000 characters or fewer.' };
  }
  if (preTradeNotes && preTradeNotes.length > 2000) {
    return { payload: null, error: 'Pre-trade notes must be 2000 characters or fewer.' };
  }
  if (reflection && reflection.length > 2000) {
    return { payload: null, error: 'Reflection must be 2000 characters or fewer.' };
  }

  if (!thesis && !strategyType && confidenceLevel === null && !preTradeNotes && !reflection) {
    return { payload: null, error: 'Please fill in at least one journal field before saving.' };
  }

  return {
    payload: {
      thesis,
      strategy_type: strategyType,
      confidence_level: confidenceLevel,
      pre_trade_notes: preTradeNotes,
      reflection,
    },
    error: null,
  };
}

export function formatPlainTextNote(value: string | null | undefined): string {
  if (!value) return '';
  return String(value);
}
