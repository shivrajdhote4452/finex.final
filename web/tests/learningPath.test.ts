import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canSubmitQuiz, formatLessonStatus, formatQuizScore } from '../src/domain/learningPath.ts';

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
});
