import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:finex_mobile/domain/trading_analytics.dart';
import 'package:finex_mobile/models/trading_analytics.dart';
import 'package:finex_mobile/widgets/trading_analytics_section.dart';

void main() {
  group('Allocation History Unit Tests', () {
    test('formatAllocationHistoryRow formats percentages and INR currency', () {
      const pt = AllocationHistoryPoint(
        date: '2026-12-01',
        cashWeightPct: 40.0,
        equityWeightPct: 60.0,
        totalValue: 105000.0,
      );
      final formatted = formatAllocationHistoryRow(pt);
      expect(formatted.date, '2026-12-01');
      expect(formatted.equityPctText, '60.0%');
      expect(formatted.cashPctText, '40.0%');
      expect(formatted.totalValueText, '₹105000.00');
    });

    test('TradingAnalyticsReport.fromJson parses allocation_history and null state', () {
      final withHistory = TradingAnalyticsReport.fromJson({
        'data_status': 'READY',
        'allocation_history': [
          {'date': '2026-12-01', 'cash_weight_pct': 30, 'equity_weight_pct': 70, 'total_value': 100000},
          {'date': '2026-12-02', 'cash_weight_pct': 25, 'equity_weight_pct': 75, 'total_value': 102000},
        ],
      });
      expect(withHistory.allocationHistory, isNotNull);
      expect(withHistory.allocationHistory!.length, 2);

      final withoutHistory = TradingAnalyticsReport.fromJson({
        'data_status': 'NO_TRADES',
        'allocation_history': null,
        'allocation_history_note': 'Not enough data yet — daily allocation snapshots build up over time.',
      });
      expect(withoutHistory.allocationHistory, isNull);
      expect(withoutHistory.allocationHistoryNote, contains('Not enough data yet'));
    });
  });

  group('TradingAnalyticsSection Allocation History Widget Tests', () {
    testWidgets('renders stacked bars and table when history is present (dark & light)', (tester) async {
      final report = TradingAnalyticsReport.fromJson({
        'data_status': 'READY',
        'allocation_history': [
          {'date': '2026-12-01', 'cash_weight_pct': 40, 'equity_weight_pct': 60, 'total_value': 100000},
          {'date': '2026-12-02', 'cash_weight_pct': 35, 'equity_weight_pct': 65, 'total_value': 104000},
        ],
        'disclaimer': 'Educational simulation only.',
      });

      for (final brightness in [Brightness.dark, Brightness.light]) {
        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(brightness: brightness),
            home: Scaffold(
              body: SingleChildScrollView(
                child: TradingAnalyticsSection(
                  isLoading: false,
                  error: null,
                  report: report,
                  onRetry: () {},
                ),
              ),
            ),
          ),
        );
        expect(find.text('Allocation Over Time (2d)'), findsOneWidget);
        expect(find.text('2026-12-01'), findsOneWidget);
        expect(find.text('2026-12-02'), findsOneWidget);
      }
    });

    testWidgets('renders note when allocation_history is null', (tester) async {
      final report = TradingAnalyticsReport.fromJson({
        'data_status': 'NO_TRADES',
        'allocation_history': null,
        'allocation_history_note': 'Not enough data yet — daily allocation snapshots build up over time.',
        'disclaimer': 'Educational simulation only.',
      });

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: TradingAnalyticsSection(
                isLoading: false,
                error: null,
                report: report,
                onRetry: () {},
              ),
            ),
          ),
        ),
      );
      expect(find.textContaining('Allocation History: Not enough data yet'), findsOneWidget);
      expect(find.textContaining('Allocation Over Time'), findsNothing);
    });
  });
}
