import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:finex_mobile/domain/trade_journal.dart';
import 'package:finex_mobile/models/trade_journal.dart';
import 'package:finex_mobile/theme/terminal_theme.dart';
import 'package:finex_mobile/widgets/trade_journal_section.dart';

void main() {
  group('Trade Journal Domain Helpers', () {
    test('rejects empty form state', () {
      final res = buildJournalPayload(const JournalFormState());
      expect(res.payload, isNull);
      expect(res.error, isNotNull);
    });

    test('validates lengths, strategy enum, and confidence range', () {
      final badConf = buildJournalPayload(const JournalFormState(thesis: 'Test', confidenceLevel: 6));
      expect(badConf.payload, isNull);
      expect(badConf.error, contains('1 and 5'));

      final badStrat = buildJournalPayload(const JournalFormState(thesis: 'Test', strategyType: 'YOLO'));
      expect(badStrat.payload, isNull);

      final longThesis = buildJournalPayload(JournalFormState(thesis: 'a' * 1001));
      expect(longThesis.payload, isNull);
      expect(longThesis.error, contains('1000'));

      final longNotes = buildJournalPayload(JournalFormState(preTradeNotes: 'b' * 2001));
      expect(longNotes.payload, isNull);
      expect(longNotes.error, contains('2000'));
    });

    test('builds valid payload and preserves HTML-looking notes as plain text', () {
      const htmlNote = '<script>alert("xss")</script> <b>Hold</b>';
      final res = buildJournalPayload(
        const JournalFormState(
          thesis: htmlNote,
          strategyType: 'CHART_PRACTICE',
          confidenceLevel: 4,
          preTradeNotes: 'Support bounce',
        ),
      );
      expect(res.error, isNull);
      expect(res.payload?.thesis, htmlNote);
      expect(res.payload?.strategyType, 'CHART_PRACTICE');
      expect(res.payload?.confidenceLevel, 4);
      expect(formatPlainTextNote(htmlNote), htmlNote);
    });
  });

  group('TradeJournalSection Widget', () {
    testWidgets('renders empty state when no orders exist', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.darkTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: TradeJournalSection(
                orders: const [],
                entriesByOrder: const {},
                isLoading: false,
                error: null,
                onRetry: () {},
                onSaveEntry: (_, __) async => throw UnimplementedError(),
                onDeleteEntry: (_) async {},
              ),
            ),
          ),
        ),
      );

      expect(find.text('Trade Journal'), findsOneWidget);
      expect(find.textContaining('No paper orders yet.'), findsOneWidget);
    });

    testWidgets('renders existing entry and opens edit form with pre-filled values', (tester) async {
      const entry = TradeJournalEntry(
        id: 'jrn-1',
        orderId: 'ord-1',
        thesis: 'Breakout volume',
        strategyType: 'LEARNING',
        confidenceLevel: 4,
        preTradeNotes: '15m close',
        reflection: 'Followed plan',
        createdAt: null,
        updatedAt: null,
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.lightTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: TradeJournalSection(
                orders: const [
                  {'id': 'ord-1', 'symbol': 'RELIANCE', 'side': 'BUY', 'quantity': 2, 'status': 'FILLED'},
                ],
                entriesByOrder: const {'ord-1': entry},
                isLoading: false,
                error: null,
                onRetry: () {},
                onSaveEntry: (_, __) async => entry,
                onDeleteEntry: (_) async {},
              ),
            ),
          ),
        ),
      );

      expect(find.textContaining('Breakout volume'), findsOneWidget);
      expect(find.text('Edit Note'), findsOneWidget);

      await tester.tap(find.text('Edit Note'));
      await tester.pumpAndSettle();

      expect(find.text('Edit Journal Note (RELIANCE)'), findsOneWidget);
      expect(find.text('Breakout volume'), findsWidgets);
    });
  });
}
