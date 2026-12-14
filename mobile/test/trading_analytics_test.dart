import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:finex_mobile/domain/trading_analytics.dart';
import 'package:finex_mobile/models/trading_analytics.dart';
import 'package:finex_mobile/theme/terminal_theme.dart';
import 'package:finex_mobile/widgets/trading_analytics_section.dart';

TradingAnalyticsReport _makeAnalytics({
  String dataStatus = 'COMPLETE',
  double? realisedPnlTotal = 1250.5,
  double? unrealisedPnl = -300.25,
  double? winRatePct = 66.7,
  double? avgHoldingDays = 4.5,
  double? weightedDays = 5.2,
  List<MostTradedItem> mostTraded = const [
    MostTradedItem(symbol: 'RELIANCE', orderCount: 4, totalQuantity: 10, totalValue: 25000),
    MostTradedItem(symbol: 'TCS', orderCount: 2, totalQuantity: 4, totalValue: 14000),
  ],
}) {
  return TradingAnalyticsReport(
    dataStatus: dataStatus,
    realisedPnlTotal: realisedPnlTotal,
    unrealisedPnl: unrealisedPnl,
    closedLotsCount: dataStatus == 'COMPLETE' ? 3 : 0,
    winCount: dataStatus == 'COMPLETE' ? 2 : 0,
    lossCount: dataStatus == 'COMPLETE' ? 1 : 0,
    breakevenCount: 0,
    winRatePct: winRatePct,
    avgHoldingDays: avgHoldingDays,
    quantityWeightedAvgHoldingDays: weightedDays,
    mostTraded: mostTraded,
    filledOrdersCount: dataStatus == 'NO_TRADES' ? 0 : 6,
    firstTradeAt: null,
    lastTradeAt: null,
    allocationHistoryNote: 'Not enough data yet — historical allocation snapshots are not recorded.',
    dataQuality: const TradingAnalyticsDataQuality(unmatchedSellQuantityBySymbol: {}),
    disclaimer: 'Simulation results only.',
  );
}

void main() {
  group('Trading Analytics Domain Helpers', () {
    test('renders null metrics as Unavailable, never 0', () {
      expect(formatAnalyticsCurrency(null), 'Unavailable');
      expect(formatAnalyticsPercent(null), 'Unavailable');
      expect(formatHoldingDays(null), 'Unavailable');
      expect(formatAnalyticsCurrency(-300.25), '-₹300.25');
    });

    test('preserves most-traded ordering and handles NO_CLOSED_POSITIONS', () {
      final vm = buildTradingAnalyticsViewModel(
        _makeAnalytics(
          dataStatus: 'NO_CLOSED_POSITIONS',
          realisedPnlTotal: null,
          winRatePct: null,
          avgHoldingDays: null,
          weightedDays: null,
        ),
      );
      expect(vm.realisedPnlText, 'Unavailable');
      expect(vm.winRateText, 'Unavailable');
      expect(vm.avgHoldingDaysText, 'Unavailable');
      expect(vm.mostTraded.map((e) => e.symbol).toList(), ['RELIANCE', 'TCS']);
    });
  });

  group('TradingAnalyticsSection Widget', () {
    testWidgets('renders NO_TRADES state in dark theme', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.darkTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: TradingAnalyticsSection(
                report: _makeAnalytics(
                  dataStatus: 'NO_TRADES',
                  realisedPnlTotal: null,
                  unrealisedPnl: 0.0,
                  winRatePct: null,
                  avgHoldingDays: null,
                  weightedDays: null,
                  mostTraded: const [],
                ),
                isLoading: false,
                error: null,
                onRetry: () {},
              ),
            ),
          ),
        ),
      );

      expect(find.text('Educational Trading Analytics'), findsOneWidget);
      expect(find.text('NO_TRADES'), findsOneWidget);
      expect(find.textContaining('No filled equity orders yet.'), findsOneWidget);
    });

    testWidgets('renders COMPLETE state in light theme', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.lightTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: TradingAnalyticsSection(
                report: _makeAnalytics(),
                isLoading: false,
                error: null,
                onRetry: () {},
              ),
            ),
          ),
        ),
      );

      expect(find.text('COMPLETE'), findsOneWidget);
      expect(find.text('₹1250.50'), findsOneWidget);
      expect(find.text('66.7%'), findsOneWidget);
      expect(find.textContaining('RELIANCE'), findsOneWidget);
    });
  });
}
