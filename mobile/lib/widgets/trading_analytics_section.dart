import 'package:flutter/material.dart';
import '../domain/trading_analytics.dart';
import '../models/trading_analytics.dart';
import 'skeleton_loader.dart';

class TradingAnalyticsSection extends StatelessWidget {
  final TradingAnalyticsReport? report;
  final bool isLoading;
  final String? error;
  final VoidCallback onRetry;

  const TradingAnalyticsSection({
    super.key,
    required this.report,
    required this.isLoading,
    required this.error,
    required this.onRetry,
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
          label: 'Loading trading analytics',
          child: const SkeletonBox(height: 140),
        ),
      );
    }

    if (error != null || report == null) {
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
            Text(
              'Educational Trading Analytics',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: textPrimary),
            ),
            const SizedBox(height: 6),
            Text(
              error ?? 'Trading analytics are currently unavailable.',
              style: TextStyle(fontSize: 13, color: theme.colorScheme.error),
            ),
            const SizedBox(height: 12),
            OutlinedButton(onPressed: onRetry, child: const Text('Retry')),
          ],
        ),
      );
    }

    final vm = buildTradingAnalyticsViewModel(report!);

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
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  'Educational Trading Analytics',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: textPrimary),
                ),
              ),
              const SizedBox(width: 8),
              Semantics(
                label: 'Trading analytics status: ${vm.status}',
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: elevated,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: border),
                  ),
                  child: Text(
                    vm.status,
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: textPrimary),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          if (vm.status == 'NO_TRADES')
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: elevated,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: border),
              ),
              child: Text(
                'No filled equity orders yet. Place simulated equity trades to see FIFO realised P&L, win rate, and holding duration.',
                style: TextStyle(fontSize: 13, color: textMuted),
              ),
            ),

          if (vm.status == 'NO_CLOSED_POSITIONS')
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: elevated,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: border),
              ),
              child: Text(
                'You have ${vm.filledOrdersCount} filled equity order(s) but no closed sell lots yet. Realised P&L, win rate, and holding duration remain Unavailable.',
                style: TextStyle(fontSize: 13, color: textMuted),
              ),
            ),

          _metricRow(textPrimary, textMuted, 'Realised P&L (FIFO, gross of charges)', vm.realisedPnlText),
          _metricRow(textPrimary, textMuted, 'Unrealised P&L', vm.unrealisedPnlText),
          _metricRow(textPrimary, textMuted, 'Win Rate', vm.winRateText),
          _metricRow(textPrimary, textMuted, 'Win / Loss / Breakeven', '${vm.winCount} / ${vm.lossCount} / ${vm.breakevenCount}'),
          _metricRow(textPrimary, textMuted, 'Avg Holding Duration', vm.avgHoldingDaysText),
          _metricRow(textPrimary, textMuted, 'Qty-Weighted Holding', vm.weightedHoldingDaysText),
          const SizedBox(height: 12),

          if (vm.mostTraded.isNotEmpty) ...[
            Text(
              'Most-Traded Instruments',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: textPrimary),
            ),
            const SizedBox(height: 6),
            for (final item in vm.mostTraded)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Flexible(
                      child: Text(
                        '${item.symbol} (${item.orderCount} orders, ${item.totalQuantity} qty)',
                        style: TextStyle(fontSize: 12, color: textPrimary),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      formatAnalyticsCurrency(item.totalValue),
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textPrimary),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 12),
          ],

          if (vm.allocationHistory != null && vm.allocationHistory!.isNotEmpty) ...[
            Semantics(
              label: 'Allocation over time chart and table',
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(
                  color: elevated,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Allocation Over Time (${vm.allocationHistory!.length}d)',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textPrimary),
                    ),
                    const SizedBox(height: 8),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 220),
                      child: ListView.builder(
                        shrinkWrap: true,
                        itemCount: vm.allocationHistory!.length,
                        itemBuilder: (context, idx) {
                          final pt = vm.allocationHistory![idx];
                          final fmt = formatAllocationHistoryRow(pt);
                          final eqFrac = (pt.equityWeightPct.clamp(0.0, 100.0) / 100.0);
                          final eqFlex = (eqFrac * 1000).round().clamp(0, 1000);
                          final cashFlex = (1000 - eqFlex).clamp(0, 1000);
                          return Padding(
                            padding: const EdgeInsets.symmetric(vertical: 4),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Flexible(
                                      child: Text(
                                        fmt.date,
                                        style: TextStyle(fontSize: 11, color: textPrimary),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Flexible(
                                      child: Text(
                                        'Eq ${fmt.equityPctText} • Cash ${fmt.cashPctText} • ${fmt.totalValueText}',
                                        style: TextStyle(fontSize: 11, color: textMuted),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 4),
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(4),
                                  child: SizedBox(
                                    height: 6,
                                    child: Row(
                                      children: [
                                        if (eqFlex > 0)
                                          Expanded(
                                            flex: eqFlex,
                                            child: Container(color: const Color(0xFF10B981)),
                                          ),
                                        if (cashFlex > 0)
                                          Expanded(
                                            flex: cashFlex,
                                            child: Container(color: const Color(0xFF38BDF8)),
                                          ),
                                      ],
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ] else
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              margin: const EdgeInsets.only(bottom: 10),
              decoration: BoxDecoration(
                color: elevated,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: border),
              ),
              child: Text(
                'Allocation History: ${vm.allocationHistoryNote}',
                style: TextStyle(fontSize: 12, color: textMuted),
              ),
            ),

          Text(
            report!.disclaimer,
            style: TextStyle(fontSize: 11, color: textMuted),
          ),
        ],
      ),
    );
  }

  Widget _metricRow(Color textPrimary, Color textMuted, String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Flexible(child: Text(label, style: TextStyle(fontSize: 12, color: textMuted))),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textPrimary),
            ),
          ),
        ],
      ),
    );
  }
}
