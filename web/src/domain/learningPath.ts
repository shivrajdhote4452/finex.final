import type { LearningLessonSummary, LearningPathResponse, LessonStatus } from '../api/client.ts';

export type LessonUiState = 'locked' | 'completed' | 'current' | 'unlocked';

export function formatLessonStatus(status: LessonStatus): string {
  if (status === 'COMPLETED') return 'Completed';
  if (status === 'IN_PROGRESS') return 'In progress';
  return 'Not started';
}

export function formatQuizScore(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) return 'Not attempted';
  return `${score.toFixed(0)}%`;
}

export function canSubmitQuiz(selectedAnswers: Array<number | null>, questionCount: number): boolean {
  if (questionCount <= 0 || selectedAnswers.length !== questionCount) return false;
  return selectedAnswers.every((ans) => ans !== null && Number.isInteger(ans) && ans >= 0);
}

export function getLessonUiState(
  lesson: Pick<LearningLessonSummary, 'id' | 'status' | 'locked'>,
  nextRecommendedLessonId: string | null,
): LessonUiState {
  if (lesson.locked) return 'locked';
  if (lesson.status === 'COMPLETED') return 'completed';
  if (nextRecommendedLessonId && lesson.id === nextRecommendedLessonId) return 'current';
  return 'unlocked';
}

export function getContinueLessonTarget(pathData: Pick<LearningPathResponse, 'modules' | 'next_recommended_lesson_id'>): string | null {
  const targetId = pathData.next_recommended_lesson_id;
  if (!targetId) return null;
  for (const mod of pathData.modules) {
    const found = mod.lessons.find((l) => l.id === targetId);
    if (found) {
      return found.locked ? null : found.id;
    }
  }
  return null;
}
