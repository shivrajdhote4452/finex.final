import '../models/learning_path.dart';

enum LessonUiState { locked, completed, current, unlocked }

String formatLessonStatus(String status) {
  switch (status) {
    case 'COMPLETED':
      return 'Completed';
    case 'IN_PROGRESS':
      return 'In progress';
    default:
      return 'Not started';
  }
}

String formatQuizScore(double? score) {
  if (score == null || !score.isFinite) {
    return 'Not attempted';
  }
  return '${score.toStringAsFixed(0)}%';
}

String formatProgressSummary(int completed, int total, double progressPct) {
  final safePct = progressPct.isFinite ? progressPct.clamp(0, 100).toStringAsFixed(0) : '0';
  return '$completed / $total lessons ($safePct%)';
}

bool canSubmitQuiz(List<int?> selectedAnswers, int questionCount) {
  if (questionCount <= 0 || selectedAnswers.length != questionCount) {
    return false;
  }
  return selectedAnswers.every((ans) => ans != null && ans >= 0);
}

LessonUiState getLessonUiState(
  LearningLessonSummary lesson,
  String? nextRecommendedLessonId,
) {
  if (lesson.locked) return LessonUiState.locked;
  if (lesson.status == 'COMPLETED') return LessonUiState.completed;
  if (nextRecommendedLessonId != null && lesson.id == nextRecommendedLessonId) {
    return LessonUiState.current;
  }
  return LessonUiState.unlocked;
}

String? getContinueLessonTarget(LearningPathResponse pathData) {
  final targetId = pathData.nextRecommendedLessonId;
  if (targetId == null || targetId.isEmpty) return null;
  for (final mod in pathData.modules) {
    for (final lesson in mod.lessons) {
      if (lesson.id == targetId) {
        return lesson.locked ? null : lesson.id;
      }
    }
  }
  return null;
}
