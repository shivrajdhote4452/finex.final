import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:finex_mobile/domain/options_coach.dart';
import 'package:finex_mobile/models/options_coach.dart';
import 'package:finex_mobile/screens/options_coach_screen.dart';
import 'package:finex_mobile/theme/terminal_theme.dart';

void main() {
  group('options_coach helpers', () {
    test('formats INR, unlimited max gain, and payoff signs', () {
      expect(formatCoachInr(null), 'Unavailable');
      expect(formatCoachInr(1250.5), '₹1,250.50');
      expect(formatCoachInr(-500), '-₹500.00');
      expect(formatMaxGain(null), 'Unlimited');
      expect(formatMaxGain(15000), '₹15,000.00');

      final pos = formatPayoffPnl(2500);
      expect(pos.text, '+₹2,500.00');
      expect(pos.isPositive, isTrue);

      final neg = formatPayoffPnl(-1200);
      expect(neg.text, '-₹1,200.00');
      expect(neg.isNegative, isTrue);
    });

    test('validates budget and maps all 4 statuses', () {
      expect(validateBudgetInput('0'), isNotNull);
      expect(validateBudgetInput('-5'), isNotNull);
      expect(validateBudgetInput('10000001'), isNotNull);
      expect(validateBudgetInput('50000'), isNull);

      expect(mapCoachStatusView('OK'), CoachStatusView.strategy);
      expect(mapCoachStatusView('NEUTRAL_NO_TRADE'), CoachStatusView.neutral);
      expect(mapCoachStatusView('BUDGET_TOO_LOW'), CoachStatusView.budgetTooLow);
      expect(mapCoachStatusView('CHAIN_UNAVAILABLE'), CoachStatusView.unavailable);
    });
  });

  group('OptionsCoachScreen Widget', () {
    testWidgets('renders OK strategy result in dark theme', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.darkTheme,
          home: OptionsCoachScreen(
            loadPlan: (_) async => const OptionsCoachResponse(
              status: 'OK',
              underlying: 'NIFTY',
              spotPrice: 24000.0,
              strategyName: 'Bull Call Spread',
              lots: 2,
              legs: [
                CoachLeg(
                  action: 'BUY',
                  optionType: 'CE',
                  strike: 24000,
                  expiry: '2026-12-17',
                  premium: 150.0,
                  lotSize: 75,
                ),
              ],
              netPremiumPerLotInr: 5000.0,
              maxLossInr: 10000.0,
              maxGainInr: null,
              breakevens: [24100.0],
              payoffTable: [
                PayoffPoint(movePct: 2.0, underlyingPrice: 24480.0, pnlInr: 12000.0),
              ],
              explanation: 'Defined-risk bullish spread.',
              dataLabel: 'MODEL-ESTIMATED',
              disclaimer: 'Educational simulation only, not investment advice. Options can expire worthless.',
            ),
          ),
        ),
      );

      await tester.ensureVisible(find.text('Explore Educational Strategy'));
      await tester.tap(find.text('Explore Educational Strategy'));
      await tester.pumpAndSettle();

      expect(find.text('Bull Call Spread (2 lots)'), findsOneWidget);
      expect(find.text('MODEL-ESTIMATED'), findsOneWidget);
      expect(find.text('Unlimited'), findsOneWidget);
      expect(find.text('Place trade'), findsNothing);
    });

    testWidgets('renders NEUTRAL_NO_TRADE state in light theme', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.lightTheme,
          home: OptionsCoachScreen(
            loadPlan: (_) async => const OptionsCoachResponse(
              status: 'NEUTRAL_NO_TRADE',
              underlying: 'NIFTY',
              explanation: 'No directional trade fits a neutral view.',
              learningSuggestion: 'Explore the Guided Learning Path.',
              dataLabel: 'MODEL-ESTIMATED',
              disclaimer: 'Educational simulation only.',
            ),
          ),
        ),
      );

      await tester.ensureVisible(find.text('Explore Educational Strategy'));
      await tester.tap(find.text('Explore Educational Strategy'));
      await tester.pumpAndSettle();

      expect(find.text('No directional trade fits a neutral view.'), findsOneWidget);
      expect(find.text('Explore the Guided Learning Path.'), findsOneWidget);
    });
  });
}
