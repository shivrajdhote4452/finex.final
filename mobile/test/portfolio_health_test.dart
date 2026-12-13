import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:finex_mobile/domain/portfolio_health.dart';
import 'package:finex_mobile/models/portfolio_intelligence.dart';
import 'package:finex_mobile/theme/terminal_theme.dart';
import 'package:finex_mobile/widgets/portfolio_health_section.dart';

PortfolioIntelligenceReport _makeReport({
  String dataStatus = 'COMPLETE',
  int activePositionsCount = 2,
  int pricedPositionsCount = 2,
  List<String> unpricedSymbols = const [],
  Map<String, QuoteMetadataItem>? quoteMetadata,
  double? totalPortfolioValue = 100000.0,
  double cashBalance = 40000.0,
  double? equityMarketValue = 60000.0,
  double? cashWeightPct = 40.0,
  double? equityWeightPct = 60.0,
  List<SectorExposureItem>? sectorExposures,
  bool sectorDataComplete = false,
  String? topHoldingSymbol = 'RELIANCE',
  double? topHoldingPct = 45.0,
  double? top3ConcentrationPct = 60.0,
  double? diversificationScore = 6.5,
  RiskAlignmentResult? riskAlignment,
}) {
  return PortfolioIntelligenceReport(
    snapshotDate: '2026-12-13',
    generatedAt: '2026-12-13T10:30:00Z',
    dataStatus: dataStatus,
    activePositionsCount: activePositionsCount,
    pricedPositionsCount: pricedPositionsCount,
    unpricedSymbols: unpricedSymbols,
    quoteMetadata: quoteMetadata ??
        const {
          'RELIANCE': QuoteMetadataItem(
            source: 'angel_one_smartapi',
            observedAt: '2026-12-13T10:29:00Z',
            sector: 'Energy & Petrochemicals',
            trustLabel: 'LIVE',
          ),
          'ZOMATO': QuoteMetadataItem(
            source: 'angel_one_smartapi',
            observedAt: '2026-12-13T10:29:00Z',
            sector: null,
            trustLabel: 'CACHED',
          ),
        },
    totalPortfolioValue: totalPortfolioValue,
    cashBalance: cashBalance,
    equityMarketValue: equityMarketValue,
    cashWeightPct: cashWeightPct,
    equityWeightPct: equityWeightPct,
    sectorExposures: sectorExposures ??
        const [
          SectorExposureItem(
            sector: 'Energy & Petrochemicals',
            marketValue: 45000.0,
            weightPct: 45.0,
            securitiesCount: 1,
          ),
        ],
    sectorDataComplete: sectorDataComplete,
    hhiConcentrationScore: 3500.0,
    topHoldingSymbol: topHoldingSymbol,
    topHoldingPct: topHoldingPct,
    top3ConcentrationPct: top3ConcentrationPct,
    diversificationScore: diversificationScore,
    riskAlignment: riskAlignment ??
        const RiskAlignmentResult(
          riskBand: 'Conservative',
          status: 'REVIEW',
          reasons: ['RELIANCE is 45.0% of the portfolio (above 25% illustrative threshold for Conservative).'],
        ),
    isComplete: true,
    missingDataFields: const [],
    statutoryDisclaimer: 'Educational only.',
  );
}

void main() {
  group('Portfolio Health Domain Helpers', () {
    test('formats trust labels exactly as specified', () {
      expect(formatTrustLabel('LIVE'), 'Live');
      expect(formatTrustLabel('CACHED'), 'Cached');
      expect(formatTrustLabel('HISTORICAL_REPLAY'), 'Historical replay');
      expect(formatTrustLabel('END_OF_DAY'), 'End-of-day');
      expect(formatTrustLabel('UNAVAILABLE'), 'Unavailable');
    });

    test('formats timestamps in Asia/Kolkata (IST)', () {
      final formatted = formatIstTimestamp('2026-12-13T10:30:00Z');
      expect(formatted, contains('IST'));
      expect(formatted, contains('4:00:00 pm'));
      expect(formatIstTimestamp(null), 'Unavailable');
    });

    test('renders null metrics as Unavailable, never 0', () {
      expect(formatNullableCurrency(null), 'Unavailable');
      expect(formatNullablePercent(null), 'Unavailable');
      expect(formatNullableScore(null), 'Unavailable');
      expect(formatNullableCurrency(0.0), '₹0.00');
    });

    test('builds COMPLETE, EMPTY, and PARTIAL_UNAVAILABLE view-models', () {
      final completeVm = buildPortfolioHealthViewModel(_makeReport());
      expect(completeVm.status, 'COMPLETE');
      expect(completeVm.showUnclassifiedSectorRow, isTrue);
      expect(completeVm.unclassifiedSymbols, ['ZOMATO']);
      expect(completeVm.quoteRows.length, 2);
      expect(completeVm.quoteRows[0].trustLabelText, 'Live');
      expect(completeVm.quoteRows[1].trustLabelText, 'Cached');

      final emptyVm = buildPortfolioHealthViewModel(
        _makeReport(
          dataStatus: 'EMPTY',
          activePositionsCount: 0,
          pricedPositionsCount: 0,
          quoteMetadata: const {},
          equityMarketValue: 0.0,
          topHoldingSymbol: null,
          topHoldingPct: null,
          diversificationScore: null,
          sectorExposures: const [],
          sectorDataComplete: true,
          riskAlignment: const RiskAlignmentResult(riskBand: null, status: 'NO_ASSESSMENT', reasons: []),
        ),
      );
      expect(emptyVm.status, 'EMPTY');
      expect(emptyVm.topHoldingText, 'Unavailable');
      expect(emptyVm.diversificationScoreText, 'Unavailable');
      expect(emptyVm.riskAlignmentStatus, 'NO_ASSESSMENT');

      final partialVm = buildPortfolioHealthViewModel(
        _makeReport(
          dataStatus: 'PARTIAL_UNAVAILABLE',
          unpricedSymbols: const ['TCS'],
          totalPortfolioValue: null,
          equityMarketValue: null,
          cashWeightPct: null,
          equityWeightPct: null,
          sectorExposures: null,
          topHoldingSymbol: null,
          topHoldingPct: null,
          top3ConcentrationPct: null,
          diversificationScore: null,
          riskAlignment: const RiskAlignmentResult(riskBand: 'Moderate', status: 'UNAVAILABLE', reasons: []),
        ),
      );
      expect(partialVm.status, 'PARTIAL_UNAVAILABLE');
      expect(partialVm.equityText, 'Unavailable');
      expect(partialVm.totalText, 'Unavailable');
      expect(partialVm.unpricedSymbols, ['TCS']);
      expect(partialVm.riskAlignmentStatus, 'UNAVAILABLE');
    });
  });

  group('PortfolioHealthSection Widget', () {
    testWidgets('renders EMPTY state with real cash and no fake metrics', (tester) async {
      final emptyReport = _makeReport(
        dataStatus: 'EMPTY',
        activePositionsCount: 0,
        pricedPositionsCount: 0,
        quoteMetadata: const {},
        cashBalance: 75000.0,
        equityMarketValue: 0.0,
        totalPortfolioValue: 75000.0,
        cashWeightPct: 100.0,
        equityWeightPct: 0.0,
        topHoldingSymbol: null,
        topHoldingPct: null,
        diversificationScore: null,
        sectorExposures: const [],
        sectorDataComplete: true,
        riskAlignment: const RiskAlignmentResult(riskBand: null, status: 'NO_ASSESSMENT', reasons: []),
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.darkTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: PortfolioHealthSection(
                report: emptyReport,
                isLoading: false,
                error: null,
                onRetry: () {},
              ),
            ),
          ),
        ),
      );

      expect(find.text('Portfolio Health'), findsOneWidget);
      expect(find.textContaining('No active positions yet.'), findsOneWidget);
      expect(find.textContaining('₹75000.00'), findsWidgets);
      expect(find.text('NO_ASSESSMENT'), findsOneWidget);
    });

    testWidgets('renders COMPLETE state with unclassified row and trust labels', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.lightTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: PortfolioHealthSection(
                report: _makeReport(),
                isLoading: false,
                error: null,
                onRetry: () {},
              ),
            ),
          ),
        ),
      );

      expect(find.text('Portfolio Health'), findsOneWidget);
      expect(find.text('COMPLETE'), findsOneWidget);
      expect(find.textContaining('Unclassified holdings — sector weight not shown (ZOMATO)'), findsOneWidget);
      expect(find.text('Live'), findsOneWidget);
      expect(find.text('Cached'), findsOneWidget);
    });
  });
}
