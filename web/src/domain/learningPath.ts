import type { LessonStatus } from '../api/client.ts';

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
