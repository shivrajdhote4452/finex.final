import 'package:flutter/material.dart';
import '../domain/learning_path.dart';
import '../models/learning_path.dart';
import '../services/api_client.dart';
import '../theme/terminal_theme.dart';

class LearnScreen extends StatefulWidget {
  final Future<LearningPathResponse> Function()? loadPath;
  final Future<LearningLessonDetail> Function(String lessonId)? loadLesson;
  final Future<void> Function(String lessonId)? startLesson;
  final Future<LearningQuizSubmitResult> Function(String lessonId, List<int> answers)? submitQuiz;

  const LearnScreen({
    super.key,
    this.loadPath,
    this.loadLesson,
    this.startLesson,
    this.submitQuiz,
  });

  @override
  State<LearnScreen> createState() => _LearnScreenState();
}

class _LearnScreenState extends State<LearnScreen> {
  bool _isLoadingPath = true;
  String? _pathError;
  LearningPathResponse? _pathData;

  bool _isLoadingLesson = false;
  String? _lessonError;
  LearningLessonDetail? _activeLesson;
  List<int?> _selectedAnswers = const [];
  bool _isSubmittingQuiz = false;
  LearningQuizSubmitResult? _quizResult;

  Future<LearningPathResponse> _fetchPath() =>
      widget.loadPath != null ? widget.loadPath!() : apiClient.getLearningPath();

  Future<LearningLessonDetail> _fetchLesson(String id) =>
      widget.loadLesson != null ? widget.loadLesson!(id) : apiClient.getLearningLesson(id);

  Future<void> _markStarted(String id) =>
      widget.startLesson != null ? widget.startLesson!(id) : apiClient.startLearningLesson(id);

  Future<LearningQuizSubmitResult> _postQuiz(String id, List<int> answers) =>
      widget.submitQuiz != null ? widget.submitQuiz!(id, answers) : apiClient.submitLearningQuiz(id, answers);

  @override
  void initState() {
    super.initState();
    _loadPath();
  }

  Future<void> _loadPath() async {
    setState(() {
      _isLoadingPath = true;
      _pathError = null;
    });
    try {
      final path = await _fetchPath();
      if (!mounted) return;
      setState(() {
        _pathData = path;
        _isLoadingPath = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _pathError = e.toString();
        _isLoadingPath = false;
      });
    }
  }

  Future<void> _openLesson(String lessonId) async {
    setState(() {
      _isLoadingLesson = true;
      _lessonError = null;
      _quizResult = null;
    });
    try {
      final detail = await _fetchLesson(lessonId);
      try {
        await _markStarted(lessonId);
      } catch (_) {
        // Non-fatal if start fails on already-started lesson.
      }
      if (!mounted) return;
      setState(() {
        _activeLesson = detail;
        _selectedAnswers = List<int?>.filled(detail.quiz.length, null);
        _isLoadingLesson = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _lessonError = e.toString();
        _isLoadingLesson = false;
      });
    }
  }

  Future<void> _handleSubmitQuiz() async {
    final lesson = _activeLesson;
    if (lesson == null) return;
    if (!canSubmitQuiz(_selectedAnswers, lesson.quiz.length)) return;

    setState(() {
      _isSubmittingQuiz = true;
      _lessonError = null;
    });
    try {
      final answers = _selectedAnswers.map((e) => e!).toList();
      final result = await _postQuiz(lesson.id, answers);
      if (!mounted) return;
      setState(() {
        _quizResult = result;
        _isSubmittingQuiz = false;
      });
      if (result.passed) {
        final refreshed = await _fetchPath();
        if (!mounted) return;
        setState(() {
          _pathData = refreshed;
        });
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _lessonError = e.toString();
        _isSubmittingQuiz = false;
      });
    }
  }

  void _retryQuiz() {
    final lesson = _activeLesson;
    if (lesson == null) return;
    setState(() {
      _quizResult = null;
      _selectedAnswers = List<int?>.filled(lesson.quiz.length, null);
      _lessonError = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final bg = theme.scaffoldBackgroundColor;
    final surface = theme.cardColor;
    final elevated = isDark ? const Color(0xFF1F242D) : const Color(0xFFF3F4F6);
    final border = theme.dividerColor;
    final textPrimary = theme.textTheme.bodyLarge?.color ?? (isDark ? TerminalColors.textPrimary : Colors.black87);
    final textSecondary = theme.textTheme.bodyMedium?.color ?? (isDark ? const Color(0xFF9CA3AF) : Colors.black54);
    const textMuted = TerminalColors.textMuted;

    return Scaffold(
      backgroundColor: bg,
      appBar: AppBar(
        backgroundColor: bg,
        title: Text(
          _activeLesson != null ? _activeLesson!.title : 'GUIDED LEARNING PATH',
          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, letterSpacing: 0.4),
        ),
        leading: _activeLesson != null
            ? IconButton(
                icon: const Icon(Icons.arrow_back),
                tooltip: 'Back to curriculum',
                onPressed: () {
                  setState(() {
                    _activeLesson = null;
                    _quizResult = null;
                    _lessonError = null;
                  });
                },
              )
            : null,
      ),
      body: SafeArea(
        child: _isLoadingPath
            ? _buildLoadingSkeleton(surface, border)
            : _pathError != null
                ? _buildErrorState(surface, border, textPrimary, textSecondary)
                : _activeLesson != null
                    ? _buildLessonReader(
                        surface: surface,
                        elevated: elevated,
                        border: border,
                        textPrimary: textPrimary,
                        textSecondary: textSecondary,
                        textMuted: textMuted,
                      )
                    : _buildPathList(
                        surface: surface,
                        elevated: elevated,
                        border: border,
                        textPrimary: textPrimary,
                        textSecondary: textSecondary,
                        textMuted: textMuted,
                      ),
      ),
    );
  }

  Widget _buildLoadingSkeleton(Color surface, Color border) {
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: 4,
      itemBuilder: (context, index) => Container(
        height: 84,
        margin: const EdgeInsets.only(bottom: 12),
        decoration: BoxDecoration(
          color: surface,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: border),
        ),
      ),
    );
  }

  Widget _buildErrorState(Color surface, Color border, Color textPrimary, Color textSecondary) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: TerminalColors.negative.withValues(alpha: 0.4)),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.error_outline, color: TerminalColors.negative, size: 32),
              const SizedBox(height: 12),
              Text(_pathError ?? 'Unable to load learning path', style: TextStyle(color: textPrimary), textAlign: TextAlign.center),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: _loadPath,
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildPathList({
    required Color surface,
    required Color elevated,
    required Color border,
    required Color textPrimary,
    required Color textSecondary,
    required Color textMuted,
  }) {
    final path = _pathData!;
    final continueTarget = getContinueLessonTarget(path);
    final allCompleted = path.totalLessons > 0 && path.completedLessons >= path.totalLessons;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'OVERALL PROGRESS',
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.5, color: textMuted),
                  ),
                  Text(
                    formatProgressSummary(path.completedLessons, path.totalLessons, path.progressPct),
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textPrimary),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Semantics(
                label: 'Learning progress ${path.progressPct.toStringAsFixed(0)} percent',
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(6),
                  child: LinearProgressIndicator(
                    value: (path.progressPct.clamp(0, 100)) / 100.0,
                    minHeight: 8,
                    backgroundColor: elevated,
                    valueColor: const AlwaysStoppedAnimation<Color>(TerminalColors.positive),
                  ),
                ),
              ),
              if (allCompleted) ...[
                const SizedBox(height: 12),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: TerminalColors.positive.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: TerminalColors.positive.withValues(alpha: 0.35)),
                  ),
                  child: Text(
                    'All lessons completed! You can revisit any lesson below for revision.',
                    style: TextStyle(fontSize: 12, color: textPrimary, fontWeight: FontWeight.w500),
                  ),
                ),
              ] else if (continueTarget != null) ...[
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: _isLoadingLesson ? null : () => _openLesson(continueTarget),
                    icon: const Icon(Icons.play_arrow, size: 18),
                    label: const Text('Continue Next Lesson'),
                  ),
                ),
              ],
            ],
          ),
        ),
        if (_lessonError != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: TerminalColors.negative.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: TerminalColors.negative.withValues(alpha: 0.4)),
            ),
            child: Text(_lessonError!, style: TextStyle(color: textPrimary, fontSize: 12)),
          ),
        ],
        const SizedBox(height: 16),
        for (final mod in path.modules) ...[
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              mod.title.toUpperCase(),
              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.5, color: textMuted),
            ),
          ),
          for (final lesson in mod.lessons)
            _buildLessonTile(
              lesson: lesson,
              uiState: getLessonUiState(lesson, path.nextRecommendedLessonId),
              surface: surface,
              elevated: elevated,
              border: border,
              textPrimary: textPrimary,
              textSecondary: textSecondary,
              textMuted: textMuted,
            ),
          const SizedBox(height: 12),
        ],
      ],
    );
  }

  Widget _buildLessonTile({
    required LearningLessonSummary lesson,
    required LessonUiState uiState,
    required Color surface,
    required Color elevated,
    required Color border,
    required Color textPrimary,
    required Color textSecondary,
    required Color textMuted,
  }) {
    final isLocked = uiState == LessonUiState.locked;
    final isCompleted = uiState == LessonUiState.completed;
    final isCurrent = uiState == LessonUiState.current;

    final IconData iconData;
    final Color iconColor;
    if (isLocked) {
      iconData = Icons.lock_outline;
      iconColor = textMuted;
    } else if (isCompleted) {
      iconData = Icons.check_circle;
      iconColor = TerminalColors.positive;
    } else if (isCurrent) {
      iconData = Icons.play_circle_fill;
      iconColor = TerminalColors.action;
    } else {
      iconData = Icons.radio_button_unchecked;
      iconColor = textSecondary;
    }

    return Semantics(
      button: !isLocked,
      enabled: !isLocked,
      label: '${lesson.title}, ${isLocked ? "Locked" : formatLessonStatus(lesson.status)}',
      child: Opacity(
        opacity: isLocked ? 0.6 : 1.0,
        child: Container(
          margin: const EdgeInsets.only(bottom: 8),
          decoration: BoxDecoration(
            color: isCurrent ? elevated : surface,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: isCurrent ? TerminalColors.action : border,
            ),
          ),
          child: InkWell(
            borderRadius: BorderRadius.circular(10),
            onTap: isLocked || _isLoadingLesson ? null : () => _openLesson(lesson.id),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(iconData, color: iconColor, size: 22),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          lesson.title,
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: textPrimary),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          isLocked ? 'Pass the previous quiz to unlock' : lesson.summary,
                          style: TextStyle(fontSize: 12, color: isLocked ? textMuted : textSecondary),
                        ),
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 10,
                          runSpacing: 4,
                          children: [
                            Text(
                              '${lesson.estimatedMinutes} min',
                              style: TextStyle(fontSize: 11, color: textMuted),
                            ),
                            if (!isLocked && lesson.quizBestScorePct != null)
                              Text(
                                'Best: ${formatQuizScore(lesson.quizBestScorePct)}',
                                style: const TextStyle(fontSize: 11, color: TerminalColors.positive, fontWeight: FontWeight.w600),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildLessonReader({
    required Color surface,
    required Color elevated,
    required Color border,
    required Color textPrimary,
    required Color textSecondary,
    required Color textMuted,
  }) {
    final lesson = _activeLesson!;
    final result = _quizResult;
    final nextTarget = _pathData != null ? getContinueLessonTarget(_pathData!) : null;
    final canSubmit = canSubmitQuiz(_selectedAnswers, lesson.quiz.length) && !_isSubmittingQuiz;

    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 24 + MediaQuery.of(context).viewInsets.bottom),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 12,
            runSpacing: 4,
            children: [
              Text('${lesson.estimatedMinutes} min read', style: TextStyle(fontSize: 12, color: textMuted)),
              Text(formatLessonStatus(lesson.status), style: const TextStyle(fontSize: 12, color: TerminalColors.action, fontWeight: FontWeight.w600)),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: surface,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (var i = 0; i < lesson.body.length; i++) ...[
                  Text(
                    lesson.body[i],
                    style: TextStyle(fontSize: 14, height: 1.5, color: textPrimary),
                  ),
                  if (i < lesson.body.length - 1) const SizedBox(height: 12),
                ],
              ],
            ),
          ),
          const SizedBox(height: 20),
          Text(
            'LESSON QUIZ',
            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.5, color: textMuted),
          ),
          const SizedBox(height: 10),
          for (var qIdx = 0; qIdx < lesson.quiz.length; qIdx++) ...[
            Container(
              width: double.infinity,
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: surface,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Q${qIdx + 1}. ${lesson.quiz[qIdx].question}',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: textPrimary),
                  ),
                  const SizedBox(height: 8),
                  for (var optIdx = 0; optIdx < lesson.quiz[qIdx].options.length; optIdx++)
                    Material(
                      type: MaterialType.transparency,
                      child: RadioListTile<int>(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        value: optIdx,
                        // ignore: deprecated_member_use
                        groupValue: _selectedAnswers[qIdx],
                        // ignore: deprecated_member_use
                        onChanged: result != null
                            ? null
                            : (val) {
                                setState(() {
                                  final updated = List<int?>.from(_selectedAnswers);
                                  updated[qIdx] = val;
                                  _selectedAnswers = updated;
                                });
                              },
                        title: Text(
                          lesson.quiz[qIdx].options[optIdx],
                          style: TextStyle(fontSize: 13, color: textSecondary),
                        ),
                      ),
                    ),
                  if (result != null && qIdx < result.results.length) ...[
                    const SizedBox(height: 6),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: (result.results[qIdx].isCorrect ? TerminalColors.positive : TerminalColors.negative)
                            .withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        '${result.results[qIdx].isCorrect ? "Correct" : "Incorrect"}: ${result.results[qIdx].explanation}',
                        style: TextStyle(fontSize: 12, color: textPrimary),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
          if (_lessonError != null) ...[
            Text(_lessonError!, style: const TextStyle(color: TerminalColors.negative, fontSize: 12)),
            const SizedBox(height: 8),
          ],
          if (result == null)
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: canSubmit ? _handleSubmitQuiz : null,
                child: Text(_isSubmittingQuiz ? 'Submitting...' : 'Submit Quiz'),
              ),
            )
          else
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: elevated,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: result.passed ? TerminalColors.positive : TerminalColors.negative,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    result.passed
                        ? 'Passed! Score: ${result.scorePct.toStringAsFixed(0)}%'
                        : 'Score: ${result.scorePct.toStringAsFixed(0)}% (67% required to pass)',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: result.passed ? TerminalColors.positive : TerminalColors.negative,
                    ),
                  ),
                  const SizedBox(height: 10),
                  if (!result.passed)
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: _retryQuiz,
                        child: const Text('Retry Quiz'),
                      ),
                    )
                  else if (nextTarget != null && nextTarget != lesson.id)
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: () => _openLesson(nextTarget),
                        child: const Text('Next lesson unlocked'),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
