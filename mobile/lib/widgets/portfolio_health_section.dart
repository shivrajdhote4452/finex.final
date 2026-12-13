import 'package:flutter/material.dart';
import '../domain/portfolio_health.dart';
import '../models/portfolio_intelligence.dart';
import '../theme/terminal_theme.dart';
import 'skeleton_loader.dart';

class PortfolioHealthSection extends StatelessWidget {
  final PortfolioIntelligenceReport? report;
  final bool isLoading;
  final String? error;
  final VoidCallback onRetry;

  const PortfolioHealthSection({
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
          label: 'Loading portfolio health',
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
              'Portfolio Health',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: textPrimary),
            ),
            const SizedBox(height: 6),
            Text(
              error ?? 'Portfolio health data is currently unavailable.',
              style: TextStyle(fontSize: 13, color: theme.colorScheme.error),
            ),
            const SizedBox(height: 12),
            OutlinedButton(
              onPressed: onRetry,
              child: const Text('Retry'),
            ),
          ],
        ),
      );
    }

    final vm = buildPortfolioHealthViewModel(report!);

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
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Portfolio Health',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: textPrimary),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'Generated: ${vm.generatedAtIst}',
                      style: TextStyle(fontSize: 11, color: textMuted),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Semantics(
                label: 'Portfolio data status: ${vm.status}',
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

          if (vm.status == 'EMPTY')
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
                'No active positions yet. Available virtual cash: ${vm.cashText}. Concentration and diversification metrics will appear once you hold positions.',
                style: TextStyle(fontSize: 13, color: textPrimary),
              ),
            ),

          if (vm.status == 'PARTIAL_UNAVAILABLE')
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: elevated,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: theme.colorScheme.error),
              ),
              child: Text(
                'Partial market data — dependent totals are Unavailable. Unpriced symbols: ${vm.unpricedSymbols.join(', ')}. Real cash (${vm.cashText}) is preserved.',
                style: TextStyle(fontSize: 13, color: textPrimary),
              ),
            ),

          // Cash vs Invested Allocation Bar
          Wrap(
            spacing: 12,
            runSpacing: 4,
            children: [
              Text(
                'Cash: ${vm.cashText} (${vm.cashWeightText})',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textPrimary),
              ),
              Text(
                'Invested Equity: ${vm.equityText} (${vm.equityWeightText})',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textPrimary),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Semantics(
            label: 'Allocation bar: Cash ${vm.cashWeightText}, Invested Equity ${vm.equityWeightText}',
            child: ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: Container(
                height: 10,
                color: elevated,
                child: (vm.cashWeightPct != null && vm.equityWeightPct != null)
                    ? Row(
                        children: [
                          if (vm.cashWeightPct! > 0)
                            Expanded(
                              flex: (vm.cashWeightPct! * 10).round().clamp(1, 1000),
                              child: Container(color: TerminalColors.action),
                            ),
                          if (vm.equityWeightPct! > 0)
                            Expanded(
                              flex: (vm.equityWeightPct! * 10).round().clamp(1, 1000),
                              child: Container(color: Colors.green.shade600),
                            ),
                        ],
                      )
                    : const SizedBox.shrink(),
              ),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Total Portfolio Value: ${vm.totalText}',
            style: TextStyle(fontSize: 12, color: textMuted),
          ),
          const SizedBox(height: 14),

          // Key Metrics
          _metricRow(textPrimary, textMuted, 'Active Positions', '${vm.activePositionsCount} (${vm.pricedPositionsCount} priced)'),
          _metricRow(textPrimary, textMuted, 'Top Holding', vm.topHoldingText),
          _metricRow(textPrimary, textMuted, 'Top-3 Concentration', vm.top3ConcentrationText),
          _metricRow(textPrimary, textMuted, 'Diversification Score', vm.diversificationScoreText),
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Text(
              'Diversification measures spread across holdings and cash; it does not remove market risk.',
              style: TextStyle(fontSize: 11, color: textMuted),
            ),
          ),

          // Risk Alignment
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            margin: const EdgeInsets.only(bottom: 14),
            decoration: BoxDecoration(
              color: elevated,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      'Risk-Profile Alignment${vm.riskBand != null ? ' (${vm.riskBand})' : ''}',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: textPrimary),
                    ),
                    Semantics(
                      label: 'Risk alignment status: ${vm.riskAlignmentStatus}',
                      child: Text(
                        vm.riskAlignmentStatus,
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: TerminalColors.action),
                      ),
                    ),
                  ],
                ),
                if (vm.riskAlignmentStatus == 'NO_ASSESSMENT') ...[
                  const SizedBox(height: 6),
                  Text(
                    'No saved risk band found. Complete risk profiling to see educational alignment checks.',
                    style: TextStyle(fontSize: 12, color: textMuted),
                  ),
                ],
                for (final reason in vm.riskReasons) ...[
                  const SizedBox(height: 4),
                  Text('• $reason', style: TextStyle(fontSize: 12, color: textMuted)),
                ],
              ],
            ),
          ),

          // Sector Exposure
          if (vm.sectorExposures.isNotEmpty || vm.showUnclassifiedSectorRow) ...[
            Text(
              'Sector Exposure',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: textPrimary),
            ),
            const SizedBox(height: 6),
            for (final sec in vm.sectorExposures)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(sec.sector, style: TextStyle(fontSize: 12, color: textPrimary)),
                    ),
                    Text(
                      '${formatNullableCurrency(sec.marketValue)} (${sec.weightPct.toStringAsFixed(1)}%)',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textPrimary),
                    ),
                  ],
                ),
              ),
            if (vm.showUnclassifiedSectorRow)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Text(
                  'Unclassified holdings — sector weight not shown (${vm.unclassifiedSymbols.join(', ')})',
                  style: TextStyle(fontSize: 12, color: textMuted),
                ),
              ),
            const SizedBox(height: 12),
          ],

          // Quote Trust Labels
          if (vm.quoteRows.isNotEmpty) ...[
            Text(
              'Quote Provenance & Trust Labels',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: textPrimary),
            ),
            const SizedBox(height: 6),
            for (final row in vm.quoteRows)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 8,
                      runSpacing: 2,
                      children: [
                        Text(row.symbol, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: textPrimary)),
                        Semantics(
                          label: 'Trust label for ${row.symbol}: ${row.trustLabelText}',
                          child: Text(
                            row.trustLabelText,
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: TerminalColors.action),
                          ),
                        ),
                      ],
                    ),
                    Text(
                      'Source: ${row.source} • Observed: ${row.observedAtIst}',
                      style: TextStyle(fontSize: 11, color: textMuted),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 10),
          ],

          Text(
            'Educational indicators for learning only, not investment advice. ${report!.statutoryDisclaimer}',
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
          Flexible(
            child: Text(label, style: TextStyle(fontSize: 12, color: textMuted)),
          ),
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
