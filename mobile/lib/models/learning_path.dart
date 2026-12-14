class LearningLessonSummary {
  final String id;
  final String moduleId;
  final String title;
  final String summary;
  final int estimatedMinutes;
  final String status; // NOT_STARTED | IN_PROGRESS | COMPLETED
  final double? quizBestScorePct;
  final int quizAttempts;
  final String? completedAt;
  final bool locked;
  final String? unlockRequiresLessonId;

  const LearningLessonSummary({
    required this.id,
    required this.moduleId,
    required this.title,
    required this.summary,
    required this.estimatedMinutes,
    required this.status,
    required this.quizBestScorePct,
    required this.quizAttempts,
    required this.completedAt,
    required this.locked,
    required this.unlockRequiresLessonId,
  });

  factory LearningLessonSummary.fromJson(Map<String, dynamic> json) {
    return LearningLessonSummary(
      id: (json['id'] ?? '').toString(),
      moduleId: (json['module_id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      summary: (json['summary'] ?? '').toString(),
      estimatedMinutes: (json['estimated_minutes'] as num?)?.toInt() ?? 0,
      status: (json['status'] ?? 'NOT_STARTED').toString(),
      quizBestScorePct: (json['quiz_best_score_pct'] as num?)?.toDouble(),
      quizAttempts: (json['quiz_attempts'] as num?)?.toInt() ?? 0,
      completedAt: json['completed_at']?.toString(),
      locked: json['locked'] == true,
      unlockRequiresLessonId: json['unlock_requires_lesson_id']?.toString(),
    );
  }
}

class LearningModule {
  final String id;
  final String title;
  final String description;
  final List<LearningLessonSummary> lessons;

  const LearningModule({
    required this.id,
    required this.title,
    required this.description,
    required this.lessons,
  });

  factory LearningModule.fromJson(Map<String, dynamic> json) {
    final rawLessons = (json['lessons'] as List<dynamic>?) ?? const [];
    return LearningModule(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      lessons: rawLessons
          .whereType<Map<String, dynamic>>()
          .map(LearningLessonSummary.fromJson)
          .toList(),
    );
  }
}

class LearningPathResponse {
  final List<LearningModule> modules;
  final double progressPct;
  final int completedLessons;
  final int totalLessons;
  final String? nextRecommendedLessonId;

  const LearningPathResponse({
    required this.modules,
    required this.progressPct,
    required this.completedLessons,
    required this.totalLessons,
    required this.nextRecommendedLessonId,
  });

  factory LearningPathResponse.fromJson(Map<String, dynamic> json) {
    final rawModules = (json['modules'] as List<dynamic>?) ?? const [];
    return LearningPathResponse(
      modules: rawModules
          .whereType<Map<String, dynamic>>()
          .map(LearningModule.fromJson)
          .toList(),
      progressPct: (json['progress_pct'] as num?)?.toDouble() ?? 0.0,
      completedLessons: (json['completed_lessons'] as num?)?.toInt() ?? 0,
      totalLessons: (json['total_lessons'] as num?)?.toInt() ?? 0,
      nextRecommendedLessonId: json['next_recommended_lesson_id']?.toString(),
    );
  }
}

class LearningQuizQuestion {
  final String question;
  final List<String> options;

  const LearningQuizQuestion({
    required this.question,
    required this.options,
  });

  factory LearningQuizQuestion.fromJson(Map<String, dynamic> json) {
    final rawOptions = (json['options'] as List<dynamic>?) ?? const [];
    return LearningQuizQuestion(
      question: (json['question'] ?? '').toString(),
      options: rawOptions.map((e) => e.toString()).toList(),
    );
  }
}

class LearningLessonDetail {
  final String id;
  final String moduleId;
  final String title;
  final String summary;
  final List<String> body;
  final int estimatedMinutes;
  final String status;
  final double? quizBestScorePct;
  final int quizAttempts;
  final List<LearningQuizQuestion> quiz;

  const LearningLessonDetail({
    required this.id,
    required this.moduleId,
    required this.title,
    required this.summary,
    required this.body,
    required this.estimatedMinutes,
    required this.status,
    required this.quizBestScorePct,
    required this.quizAttempts,
    required this.quiz,
  });

  factory LearningLessonDetail.fromJson(Map<String, dynamic> json) {
    final rawBody = json['body'];
    final List<String> paragraphs;
    if (rawBody is List<dynamic>) {
      paragraphs = rawBody.map((e) => e.toString()).toList();
    } else if (rawBody is String && rawBody.trim().isNotEmpty) {
      paragraphs = rawBody
          .split('\n\n')
          .map((e) => e.trim())
          .where((e) => e.isNotEmpty)
          .toList();
    } else {
      paragraphs = const [];
    }

    final rawQuiz = (json['quiz'] as List<dynamic>?) ?? const [];
    return LearningLessonDetail(
      id: (json['id'] ?? '').toString(),
      moduleId: (json['module_id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      summary: (json['summary'] ?? '').toString(),
      body: paragraphs,
      estimatedMinutes: (json['estimated_minutes'] as num?)?.toInt() ?? 0,
      status: (json['status'] ?? 'NOT_STARTED').toString(),
      quizBestScorePct: (json['quiz_best_score_pct'] as num?)?.toDouble(),
      quizAttempts: (json['quiz_attempts'] as num?)?.toInt() ?? 0,
      quiz: rawQuiz
          .whereType<Map<String, dynamic>>()
          .map(LearningQuizQuestion.fromJson)
          .toList(),
    );
  }
}

class LearningQuizQuestionResult {
  final int questionIndex;
  final bool isCorrect;
  final String explanation;

  const LearningQuizQuestionResult({
    required this.questionIndex,
    required this.isCorrect,
    required this.explanation,
  });

  factory LearningQuizQuestionResult.fromJson(Map<String, dynamic> json) {
    return LearningQuizQuestionResult(
      questionIndex: (json['question_index'] as num?)?.toInt() ?? 0,
      isCorrect: json['is_correct'] == true,
      explanation: (json['explanation'] ?? '').toString(),
    );
  }
}

class LearningQuizSubmitResult {
  final String lessonId;
  final double scorePct;
  final bool passed;
  final String status;
  final double? quizBestScorePct;
  final int quizAttempts;
  final List<LearningQuizQuestionResult> results;

  const LearningQuizSubmitResult({
    required this.lessonId,
    required this.scorePct,
    required this.passed,
    required this.status,
    required this.quizBestScorePct,
    required this.quizAttempts,
    required this.results,
  });

  factory LearningQuizSubmitResult.fromJson(Map<String, dynamic> json) {
    final rawResults = (json['results'] as List<dynamic>?) ?? const [];
    return LearningQuizSubmitResult(
      lessonId: (json['lesson_id'] ?? '').toString(),
      scorePct: (json['score_pct'] as num?)?.toDouble() ?? 0.0,
      passed: json['passed'] == true,
      status: (json['status'] ?? 'IN_PROGRESS').toString(),
      quizBestScorePct: (json['quiz_best_score_pct'] as num?)?.toDouble(),
      quizAttempts: (json['quiz_attempts'] as num?)?.toInt() ?? 0,
      results: rawResults
          .whereType<Map<String, dynamic>>()
          .map(LearningQuizQuestionResult.fromJson)
          .toList(),
    );
  }
}
