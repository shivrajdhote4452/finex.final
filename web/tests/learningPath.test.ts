import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canSubmitQuiz,
  formatLessonStatus,
  formatQuizScore,
  getContinueLessonTarget,
  getLessonUiState,
} from '../src/domain/learningPath.ts';

describe('Guided Learning Path Helpers', () => {
  it('formats lesson statuses and quiz scores', () => {
    assert.equal(formatLessonStatus('NOT_STARTED'), 'Not started');
    assert.equal(formatLessonStatus('IN_PROGRESS'), 'In progress');
    assert.equal(formatLessonStatus('COMPLETED'), 'Completed');
    assert.equal(formatQuizScore(null), 'Not attempted');
    assert.equal(formatQuizScore(66.7), '67%');
  });

  it('validates quiz submission completeness', () => {
    assert.equal(canSubmitQuiz([0, null, 1], 3), false);
    assert.equal(canSubmitQuiz([0, 1], 3), false);
    assert.equal(canSubmitQuiz([0, 1, 2], 3), true);
  });

  it('computes unlock UI states and continue-button target safely', () => {
    assert.equal(getLessonUiState({ id: 'l2', status: 'NOT_STARTED', locked: true }, 'l1'), 'locked');
    assert.equal(getLessonUiState({ id: 'l1', status: 'COMPLETED', locked: false }, 'l2'), 'completed');
    assert.equal(getLessonUiState({ id: 'l2', status: 'IN_PROGRESS', locked: false }, 'l2'), 'current');

    const target = getContinueLessonTarget({
      next_recommended_lesson_id: 'l2',
      modules: [
        {
          id: 'm1',
          title: 'M1',
          description: '',
          order: 1,
          lessons: [
            { id: 'l1', module_id: 'm1', title: 'L1', summary: '', estimated_minutes: 4, status: 'COMPLETED', locked: false, unlock_requires_lesson_id: null, quiz_best_score_pct: 100, quiz_attempts: 1 },
            { id: 'l2', module_id: 'm1', title: 'L2', summary: '', estimated_minutes: 4, status: 'NOT_STARTED', locked: false, unlock_requires_lesson_id: null, quiz_best_score_pct: null, quiz_attempts: 0 },
          ],
        },
      ],
    });
    assert.equal(target, 'l2');

    // Never returns a locked lesson
    const lockedTarget = getContinueLessonTarget({
      next_recommended_lesson_id: 'l2',
      modules: [
        {
          id: 'm1',
          title: 'M1',
          description: '',
          order: 1,
          lessons: [
            { id: 'l2', module_id: 'm1', title: 'L2', summary: '', estimated_minutes: 4, status: 'NOT_STARTED', locked: true, unlock_requires_lesson_id: 'l1', quiz_best_score_pct: null, quiz_attempts: 0 },
          ],
        },
      ],
    });
    assert.equal(lockedTarget, null);
  });
});
