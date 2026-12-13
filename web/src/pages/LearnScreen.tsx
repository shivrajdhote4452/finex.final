import React, { useCallback, useEffect, useState } from 'react';
import {
  apiClient,
  LearningLessonDetail,
  LearningPathResponse,
  QuizSubmissionResponse,
} from '../api/client';
import { CardSkeleton } from '../components/common/Skeleton';
import { canSubmitQuiz, formatLessonStatus, formatQuizScore, getContinueLessonTarget, getLessonUiState } from '../domain/learningPath';

export const LearnScreen: React.FC = () => {
  const [pathData, setPathData] = useState<LearningPathResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [activeLesson, setActiveLesson] = useState<LearningLessonDetail | null>(null);
  const [lessonLoading, setLessonLoading] = useState<boolean>(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Array<number | null>>([]);
  const [quizResult, setQuizResult] = useState<QuizSubmissionResponse | null>(null);
  const [submittingQuiz, setSubmittingQuiz] = useState<boolean>(false);
  const [lessonError, setLessonError] = useState<string | null>(null);

  const loadPath = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.learning.getPath();
      setPathData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load learning path.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPath();
  }, [loadPath]);

  const openLesson = async (lessonId: string) => {
    setLessonLoading(true);
    setLessonError(null);
    setQuizResult(null);
    try {
      const detail = await apiClient.learning.getLesson(lessonId);
      setActiveLesson(detail);
      setSelectedAnswers(new Array(detail.quiz.length).fill(null));
      if (detail.status === 'NOT_STARTED') {
        await apiClient.learning.startLesson(lessonId);
        void loadPath();
      }
    } catch (err) {
      setLessonError(err instanceof Error ? err.message : 'Unable to load lesson.');
    } finally {
      setLessonLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeLesson || !canSubmitQuiz(selectedAnswers, activeLesson.quiz.length)) return;
    setSubmittingQuiz(true);
    setLessonError(null);
    try {
      const answers = selectedAnswers.map((a) => a as number);
      const res = await apiClient.learning.submitQuiz(activeLesson.id, answers);
      setQuizResult(res);
      await loadPath();
    } catch (err) {
      setLessonError(err instanceof Error ? err.message : 'Failed to submit quiz.');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '24px' }}>
        <CardSkeleton />
      </div>
    );
  }

  if (error || !pathData) {
    return (
      <div className="card" style={{ padding: '24px', margin: '24px 0' }}>
        <h2 style={{ margin: 0, color: 'var(--text-main)' }}>Guided Learning Path</h2>
        <p style={{ color: 'var(--color-loss)', marginTop: '8px' }}>{error || 'Learning path unavailable.'}</p>
        <button type="button" onClick={() => void loadPath()} className="btn btn-secondary">
          Retry
        </button>
      </div>
    );
  }

  const continueTarget = getContinueLessonTarget(pathData);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div className="card" style={{ padding: '24px', border: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: 'var(--text-main)' }}>
              Guided Learning Path
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
              Beginner Indian-equity curriculum • {pathData.completed_count} of {pathData.total_count} lessons completed ({pathData.progress_pct.toFixed(0)}%)
            </p>
          </div>
          {continueTarget && (
            <button
              type="button"
              onClick={() => void openLesson(continueTarget)}
              className="btn-emerald"
              style={{ padding: '10px 18px', borderRadius: 'var(--radius-sm)', cursor: 'pointer' }}
            >
              Continue Next Lesson →
            </button>
          )}
        </div>
        <div
          role="progressbar"
          aria-valuenow={pathData.progress_pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Overall learning path progress"
          style={{
            marginTop: '14px',
            height: '10px',
            borderRadius: '999px',
            backgroundColor: 'var(--bg-subtle)',
            overflow: 'hidden',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ width: `${pathData.progress_pct}%`, height: '100%', backgroundColor: 'var(--color-profit)' }} />
        </div>
      </div>

      {lessonLoading && <CardSkeleton />}
      {lessonError && (
        <div role="alert" className="card" style={{ padding: '16px', color: 'var(--color-loss)' }}>
          {lessonError}
        </div>
      )}

      {activeLesson && !lessonLoading && (
        <div className="card" style={{ padding: '24px', border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-main)' }}>
              {activeLesson.title}
            </h3>
            <button type="button" onClick={() => setActiveLesson(null)} className="btn btn-secondary">
              Close Lesson
            </button>
          </div>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            {activeLesson.estimated_minutes} min read • Status: {formatLessonStatus(activeLesson.status)} • Best score:{' '}
            {formatQuizScore(activeLesson.quiz_best_score_pct)}
          </p>

          <div style={{ marginTop: '16px', fontSize: '14px', color: 'var(--text-main)', lineHeight: 1.65, whiteSpace: 'pre-line' }}>
            {activeLesson.body}
          </div>

          <hr style={{ margin: '24px 0', borderColor: 'var(--border-subtle)' }} />

          <h4 style={{ margin: '0 0 12px', fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>
            Knowledge Check (67% to pass)
          </h4>

          {activeLesson.quiz.map((q, qIdx) => (
            <fieldset
              key={qIdx}
              style={{
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px',
                marginBottom: '12px',
              }}
            >
              <legend style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)', padding: '0 6px' }}>
                {qIdx + 1}. {q.question}
              </legend>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {q.options.map((opt, oIdx) => (
                  <label key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-main)', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name={`quiz-q-${qIdx}`}
                      checked={selectedAnswers[qIdx] === oIdx}
                      onChange={() =>
                        setSelectedAnswers((prev) => {
                          const next = [...prev];
                          next[qIdx] = oIdx;
                          return next;
                        })
                      }
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
              {quizResult?.results[qIdx] && (
                <p
                  style={{
                    margin: '8px 0 0',
                    fontSize: '12px',
                    color: quizResult.results[qIdx].correct ? 'var(--color-profit)' : 'var(--color-loss)',
                  }}
                >
                  {quizResult.results[qIdx].correct ? 'Correct: ' : 'Incorrect: '}
                  {quizResult.results[qIdx].explanation}
                </p>
              )}
            </fieldset>
          ))}

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={submittingQuiz || !canSubmitQuiz(selectedAnswers, activeLesson.quiz.length)}
              onClick={() => void handleSubmitQuiz()}
              className="btn-emerald"
              style={{ padding: '10px 18px', borderRadius: 'var(--radius-sm)', cursor: 'pointer' }}
            >
              {submittingQuiz ? 'Submitting...' : 'Submit Quiz'}
            </button>
            {quizResult && (
              <span style={{ fontSize: '13px', fontWeight: 700, color: quizResult.passed ? 'var(--color-profit)' : 'var(--color-loss)' }}>
                Score: {quizResult.score_pct.toFixed(0)}% ({quizResult.passed ? 'Passed' : 'Try again'})
              </span>
            )}
            {quizResult?.passed && continueTarget && continueTarget !== activeLesson.id && (
              <button
                type="button"
                onClick={() => void openLesson(continueTarget)}
                className="btn btn-secondary"
              >
                Next lesson unlocked →
              </button>
            )}
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
        {pathData.modules.map((mod) => (
          <div key={mod.id} className="card" style={{ padding: '20px', border: '1px solid var(--border-subtle)' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>{mod.title}</h3>
            <p style={{ margin: '4px 0 12px', fontSize: '12px', color: 'var(--text-muted)' }}>{mod.description}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {mod.lessons.map((les) => {
                const uiState = getLessonUiState(les, pathData.next_recommended_lesson_id);
                const isLocked = uiState === 'locked';
                const isCurrent = uiState === 'current';
                return (
                  <button
                    key={les.id}
                    type="button"
                    disabled={isLocked}
                    aria-disabled={isLocked}
                    onClick={() => {
                      if (!isLocked) void openLesson(les.id);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: isCurrent ? '1px solid var(--color-primary)' : '1px solid var(--border-subtle)',
                      backgroundColor: 'var(--bg-subtle)',
                      color: isLocked ? 'var(--text-muted)' : 'var(--text-main)',
                      opacity: isLocked ? 0.65 : 1,
                      cursor: isLocked ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '13px', fontWeight: 600 }}>
                      <span>
                        {isLocked ? '🔒 ' : les.status === 'COMPLETED' ? '✓ ' : ''}
                        {les.title}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{les.estimated_minutes}m</span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {isLocked
                        ? 'Pass the previous quiz to unlock'
                        : `${formatLessonStatus(les.status)} • Best: ${formatQuizScore(les.quiz_best_score_pct)}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default LearnScreen;
