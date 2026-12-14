import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:finex_mobile/domain/learning_path.dart';
import 'package:finex_mobile/models/learning_path.dart';
import 'package:finex_mobile/screens/learn_screen.dart';
import 'package:finex_mobile/theme/terminal_theme.dart';

LearningPathResponse _samplePath({bool lesson2Locked = true, String lesson1Status = 'IN_PROGRESS'}) {
  return LearningPathResponse(
    modules: [
      LearningModule(
        id: 'm1',
        title: 'Market Basics',
        description: 'Foundations',
        lessons: [
          LearningLessonSummary(
            id: 'l1',
            moduleId: 'm1',
            title: 'What is a Share?',
            summary: 'Ownership basics',
            estimatedMinutes: 4,
            status: lesson1Status,
            quizBestScorePct: lesson1Status == 'COMPLETED' ? 100.0 : null,
            quizAttempts: lesson1Status == 'COMPLETED' ? 1 : 0,
            completedAt: null,
            locked: false,
            unlockRequiresLessonId: null,
          ),
          LearningLessonSummary(
            id: 'l2',
            moduleId: 'm1',
            title: 'NSE & BSE',
            summary: 'Exchanges and demat',
            estimatedMinutes: 5,
            status: 'NOT_STARTED',
            quizBestScorePct: null,
            quizAttempts: 0,
            completedAt: null,
            locked: lesson2Locked,
            unlockRequiresLessonId: lesson2Locked ? 'l1' : null,
          ),
        ],
      ),
    ],
    progressPct: lesson1Status == 'COMPLETED' ? 50.0 : 0.0,
    completedLessons: lesson1Status == 'COMPLETED' ? 1 : 0,
    totalLessons: 2,
    nextRecommendedLessonId: lesson1Status == 'COMPLETED' ? 'l2' : 'l1',
  );
}

LearningLessonDetail _sampleLessonDetail() {
  return const LearningLessonDetail(
    id: 'l1',
    moduleId: 'm1',
    title: 'What is a Share?',
    summary: 'Ownership basics',
    body: ['A share represents fractional ownership in a company.'],
    estimatedMinutes: 4,
    status: 'IN_PROGRESS',
    quizBestScorePct: null,
    quizAttempts: 0,
    quiz: [
      LearningQuizQuestion(
        question: 'What does a share represent?',
        options: ['Ownership', 'A loan'],
      ),
    ],
  );
}

void main() {
  group('learning_path helpers', () {
    test('getLessonUiState returns locked, completed, current, unlocked', () {
      const locked = LearningLessonSummary(
        id: 'l2',
        moduleId: 'm1',
        title: 'L2',
        summary: 'S',
        estimatedMinutes: 3,
        status: 'NOT_STARTED',
        quizBestScorePct: null,
        quizAttempts: 0,
        completedAt: null,
        locked: true,
        unlockRequiresLessonId: 'l1',
      );
      const completed = LearningLessonSummary(
        id: 'l0',
        moduleId: 'm1',
        title: 'L0',
        summary: 'S',
        estimatedMinutes: 3,
        status: 'COMPLETED',
        quizBestScorePct: 100.0,
        quizAttempts: 1,
        completedAt: null,
        locked: false,
        unlockRequiresLessonId: null,
      );
      const current = LearningLessonSummary(
        id: 'l1',
        moduleId: 'm1',
        title: 'L1',
        summary: 'S',
        estimatedMinutes: 3,
        status: 'IN_PROGRESS',
        quizBestScorePct: null,
        quizAttempts: 0,
        completedAt: null,
        locked: false,
        unlockRequiresLessonId: null,
      );

      expect(getLessonUiState(locked, 'l1'), LessonUiState.locked);
      expect(getLessonUiState(completed, 'l1'), LessonUiState.completed);
      expect(getLessonUiState(current, 'l1'), LessonUiState.current);
      expect(getLessonUiState(current, 'other'), LessonUiState.unlocked);
    });

    test('getContinueLessonTarget never returns a locked lesson', () {
      const pathWithLockedTarget = LearningPathResponse(
        modules: [
          LearningModule(
            id: 'm1',
            title: 'M1',
            description: 'D',
            lessons: [
              LearningLessonSummary(
                id: 'l2',
                moduleId: 'm1',
                title: 'L2',
                summary: 'S',
                estimatedMinutes: 3,
                status: 'NOT_STARTED',
                quizBestScorePct: null,
                quizAttempts: 0,
                completedAt: null,
                locked: true,
                unlockRequiresLessonId: 'l1',
              ),
            ],
          ),
        ],
        progressPct: 0,
        completedLessons: 0,
        totalLessons: 1,
        nextRecommendedLessonId: 'l2',
      );
      expect(getContinueLessonTarget(pathWithLockedTarget), isNull);
      expect(getContinueLessonTarget(_samplePath()), 'l1');
    });

    test('canSubmitQuiz and formatting helpers', () {
      expect(canSubmitQuiz([null], 1), isFalse);
      expect(canSubmitQuiz([0], 1), isTrue);
      expect(canSubmitQuiz([0], 2), isFalse);
      expect(formatQuizScore(null), 'Not attempted');
      expect(formatQuizScore(67.0), '67%');
      expect(formatProgressSummary(1, 12, 8.33), '1 / 12 lessons (8%)');
    });
  });

  group('LearnScreen widget', () {
    testWidgets('shows locked lesson disabled and fail quiz shows Retry without Next', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.darkTheme,
          home: LearnScreen(
            loadPath: () async => _samplePath(),
            loadLesson: (_) async => _sampleLessonDetail(),
            startLesson: (_) async {},
            submitQuiz: (_, __) async => const LearningQuizSubmitResult(
              lessonId: 'l1',
              scorePct: 0.0,
              passed: false,
              status: 'IN_PROGRESS',
              quizBestScorePct: 0.0,
              quizAttempts: 1,
              results: [
                LearningQuizQuestionResult(
                  questionIndex: 0,
                  isCorrect: false,
                  explanation: 'A share is equity ownership.',
                ),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Pass the previous quiz to unlock'), findsOneWidget);
      expect(find.text('Continue Next Lesson'), findsOneWidget);

      // Tapping locked lesson does not open reader
      await tester.tap(find.text('NSE & BSE'));
      await tester.pumpAndSettle();
      expect(find.text('LESSON QUIZ'), findsNothing);

      // Open unlocked lesson via Continue
      await tester.tap(find.text('Continue Next Lesson'));
      await tester.pumpAndSettle();
      expect(find.text('LESSON QUIZ'), findsOneWidget);

      // Select answer and submit (fail)
      await tester.tap(find.text('A loan'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Submit Quiz'));
      await tester.pumpAndSettle();

      expect(find.text('Retry Quiz'), findsOneWidget);
      expect(find.text('Next lesson unlocked'), findsNothing);
    });

    testWidgets('passing quiz refreshes path and shows Next lesson unlocked in light theme', (tester) async {
      var calls = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: TerminalTheme.lightTheme,
          home: LearnScreen(
            loadPath: () async {
              calls++;
              return calls == 1
                  ? _samplePath(lesson2Locked: true, lesson1Status: 'IN_PROGRESS')
                  : _samplePath(lesson2Locked: false, lesson1Status: 'COMPLETED');
            },
            loadLesson: (_) async => _sampleLessonDetail(),
            startLesson: (_) async {},
            submitQuiz: (_, __) async => const LearningQuizSubmitResult(
              lessonId: 'l1',
              scorePct: 100.0,
              passed: true,
              status: 'COMPLETED',
              quizBestScorePct: 100.0,
              quizAttempts: 1,
              results: [
                LearningQuizQuestionResult(
                  questionIndex: 0,
                  isCorrect: true,
                  explanation: 'Correct!',
                ),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Continue Next Lesson'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Ownership'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Submit Quiz'));
      await tester.pumpAndSettle();

      expect(find.text('Next lesson unlocked'), findsOneWidget);
    });
  });
}
