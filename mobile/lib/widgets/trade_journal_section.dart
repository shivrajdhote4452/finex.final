import 'package:flutter/material.dart';
import '../domain/trade_journal.dart';
import '../models/trade_journal.dart';
import 'skeleton_loader.dart';

typedef JournalUpsertFn = Future<TradeJournalEntry> Function(String orderId, TradeJournalUpsertPayload payload);
typedef JournalDeleteFn = Future<void> Function(String orderId);

class TradeJournalSection extends StatelessWidget {
  final List<Map<String, dynamic>> orders;
  final Map<String, TradeJournalEntry> entriesByOrder;
  final bool isLoading;
  final String? error;
  final VoidCallback onRetry;
  final JournalUpsertFn onSaveEntry;
  final JournalDeleteFn onDeleteEntry;

  const TradeJournalSection({
    super.key,
    required this.orders,
    required this.entriesByOrder,
    required this.isLoading,
    required this.error,
    required this.onRetry,
    required this.onSaveEntry,
    required this.onDeleteEntry,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final surface = theme.cardColor;
    final elevated = theme.colorScheme.surfaceContainerHighest;
    final border = theme.dividerColor;
    final textPrimary = theme.colorScheme.onSurface;
    final textMuted = theme.colorScheme.onSurfaceVariant;

    if (isLoading) {
      return Padding(
        padding: const EdgeInsets.only(top: 16),
        child: Semantics(
          label: 'Loading trade journal',
          child: const SkeletonBox(height: 120),
        ),
      );
    }

    if (error != null) {
      return Container(
        margin: const EdgeInsets.only(top: 16),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: surface,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Trade Journal', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: textPrimary)),
            const SizedBox(height: 6),
            Text(error!, style: TextStyle(fontSize: 13, color: theme.colorScheme.error)),
            const SizedBox(height: 12),
            OutlinedButton(onPressed: onRetry, child: const Text('Retry')),
          ],
        ),
      );
    }

    return Container(
      margin: const EdgeInsets.only(top: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Trade Journal', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: textPrimary)),
          const SizedBox(height: 4),
          Text(
            'Record your personal learning notes and reflections per paper order.',
            style: TextStyle(fontSize: 12, color: textMuted),
          ),
          const SizedBox(height: 12),
          if (orders.isEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: elevated,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: border),
              ),
              child: Text(
                'No paper orders yet. Place a simulated order to start recording journal notes.',
                style: TextStyle(fontSize: 13, color: textMuted),
              ),
            )
          else
            for (final order in orders.take(20)) ...[
              _buildOrderCard(context, order, elevated, border, textPrimary, textMuted),
              const SizedBox(height: 10),
            ],
        ],
      ),
    );
  }

  Widget _buildOrderCard(
    BuildContext context,
    Map<String, dynamic> order,
    Color elevated,
    Color border,
    Color textPrimary,
    Color textMuted,
  ) {
    final orderId = (order['id'] ?? order['order_id'] ?? '').toString();
    final symbol = (order['symbol'] ?? '').toString();
    final side = (order['side'] ?? '').toString();
    final qty = (order['quantity'] ?? '').toString();
    final status = (order['status'] ?? '').toString();
    final entry = entriesByOrder[orderId];

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: elevated,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '$symbol • $side $qty • $status',
            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: textPrimary),
          ),
          const SizedBox(height: 6),
          if (entry == null)
            Text('No journal entry yet.', style: TextStyle(fontSize: 12, color: textMuted))
          else ...[
            if (entry.strategyType != null)
              Text(
                'Strategy: ${entry.strategyType}${entry.confidenceLevel != null ? ' • Confidence: ${entry.confidenceLevel}/5' : ''}',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textPrimary),
              ),
            if (entry.thesis != null)
              Text('Thesis: ${formatPlainTextNote(entry.thesis)}', style: TextStyle(fontSize: 12, color: textPrimary)),
            if (entry.preTradeNotes != null)
              Text(
                'Pre-trade: ${formatPlainTextNote(entry.preTradeNotes)}',
                style: TextStyle(fontSize: 12, color: textMuted),
              ),
            if (entry.reflection != null)
              Text(
                'Reflection: ${formatPlainTextNote(entry.reflection)}',
                style: TextStyle(fontSize: 12, color: textMuted),
              ),
          ],
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              Semantics(
                label: entry == null ? 'Add journal note for $symbol' : 'Edit journal note for $symbol',
                child: OutlinedButton(
                  onPressed: () => _openEditSheet(context, orderId, symbol, entry),
                  child: Text(entry == null ? 'Add Note' : 'Edit Note'),
                ),
              ),
              if (entry != null)
                Semantics(
                  label: 'Delete journal note for $symbol',
                  child: OutlinedButton(
                    onPressed: () => _confirmDelete(context, orderId, symbol),
                    child: const Text('Delete'),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Future<void> _openEditSheet(
    BuildContext context,
    String orderId,
    String symbol,
    TradeJournalEntry? existing,
  ) async {
    final initial = entryToFormState(existing);
    final thesisCtrl = TextEditingController(text: initial.thesis);
    final preTradeCtrl = TextEditingController(text: initial.preTradeNotes);
    final reflectionCtrl = TextEditingController(text: initial.reflection);
    String strategy = initial.strategyType;
    int? confidence = initial.confidenceLevel;
    String? formError;
    bool saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetCtx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            final bottomInset = MediaQuery.of(ctx).viewInsets.bottom;
            return Padding(
              padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + bottomInset),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      existing == null ? 'Add Journal Note ($symbol)' : 'Edit Journal Note ($symbol)',
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 12),
                    if (formError != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Text(formError!, style: TextStyle(color: Theme.of(ctx).colorScheme.error, fontSize: 12)),
                      ),
                    TextField(
                      controller: thesisCtrl,
                      maxLength: 1000,
                      decoration: const InputDecoration(labelText: 'Thesis (max 1000)'),
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      initialValue: strategy.isEmpty ? null : strategy,
                      decoration: const InputDecoration(labelText: 'Strategy'),
                      items: [
                        for (final opt in journalStrategies)
                          DropdownMenuItem(value: opt.value, child: Text(opt.label)),
                      ],
                      onChanged: (val) => setSheetState(() => strategy = val ?? ''),
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<int>(
                      initialValue: confidence,
                      decoration: const InputDecoration(labelText: 'Confidence (1–5)'),
                      items: [
                        for (final n in [1, 2, 3, 4, 5]) DropdownMenuItem(value: n, child: Text('$n / 5')),
                      ],
                      onChanged: (val) => setSheetState(() => confidence = val),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: preTradeCtrl,
                      maxLength: 2000,
                      maxLines: 2,
                      decoration: const InputDecoration(labelText: 'Pre-trade Notes (max 2000)'),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: reflectionCtrl,
                      maxLength: 2000,
                      maxLines: 2,
                      decoration: const InputDecoration(labelText: 'Reflection (max 2000)'),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: ElevatedButton(
                            onPressed: saving
                                ? null
                                : () async {
                                    final res = buildJournalPayload(
                                      JournalFormState(
                                        thesis: thesisCtrl.text,
                                        strategyType: strategy,
                                        confidenceLevel: confidence,
                                        preTradeNotes: preTradeCtrl.text,
                                        reflection: reflectionCtrl.text,
                                      ),
                                    );
                                    if (res.payload == null || res.error != null) {
                                      setSheetState(() => formError = res.error);
                                      return;
                                    }
                                    setSheetState(() {
                                      saving = true;
                                      formError = null;
                                    });
                                    try {
                                      await onSaveEntry(orderId, res.payload!);
                                      if (ctx.mounted) Navigator.of(ctx).pop();
                                    } catch (e) {
                                      setSheetState(() {
                                        saving = false;
                                        formError = friendlyJournalError(e);
                                      });
                                    }
                                  },
                            child: Text(saving ? 'Saving...' : 'Save Note'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        TextButton(
                          onPressed: saving ? null : () => Navigator.of(ctx).pop(),
                          child: const Text('Cancel'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  Future<void> _confirmDelete(BuildContext context, String orderId, String symbol) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dlgCtx) => AlertDialog(
        title: Text('Delete Journal Note ($symbol)?'),
        content: const Text('This removes your journal note for this order.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(dlgCtx).pop(false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.of(dlgCtx).pop(true), child: const Text('Delete')),
        ],
      ),
    );
    if (confirmed == true) {
      await onDeleteEntry(orderId);
    }
  }
}
