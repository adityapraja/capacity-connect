import { Attempt } from '../attempts/index.js';
import { Questionnaire } from '../questionnaires/index.js';
import { Question } from '../questions/index.js';
import { Enrollment } from '../enrollments/index.js';
import { Course } from '../courses/index.js';
import { ApiError } from '../../utils/ApiError.js';

export const trainerMonitoringService = {
  /**
   * Get trainer dashboard summary
   * Returns summary stats for all courses the trainer is assigned to
   */
  async getDashboardSummary(trainerId) {
    // Get courses where trainer is assigned
    const courses = await Course.find({ trainers: trainerId }).lean();
    const courseIds = courses.map(c => c._id);

    if (courseIds.length === 0) {
      return {
        courses: 0,
        trainees: 0,
        pendingQuestionnaires: 0,
        avgScore: 0,
        publishedQuestionnaires: 0,
      };
    }

    // Get questionnaires for these courses
    const questionnaires = await Questionnaire.find({ course: { $in: courseIds } }).lean();

    // Count trainees enrolled in trainer's courses
    const enrollments = await Enrollment.find({
      course: { $in: courseIds },
      isDeleted: false,
      status: { $in: ['enrolled', 'in_progress', 'completed'] },
    }).lean();
    const uniqueTrainees = new Set(enrollments.map(e => e.trainee.toString()));
    const totalTrainees = uniqueTrainees.size;

    // Questionnaire stats
    const publishedQuestionnaires = questionnaires.filter(q => q.status === 'published');
    const pendingQuestionnaires = questionnaires.filter(q => q.status === 'draft').length;

    // Get completed attempts for average score
    const completedAttempts = await Attempt.find({
      questionnaire: { $in: publishedQuestionnaires.map(q => q._id) },
      status: { $in: ['submitted', 'auto_submitted'] },
    }).lean();

    const avgScore =
      completedAttempts.length > 0
        ? completedAttempts.reduce((sum, a) => sum + (a.percentage || 0), 0) /
          completedAttempts.length
        : 0;

    return {
      courses: courses.length,
      trainees: totalTrainees,
      pendingQuestionnaires,
      avgScore: Math.round(avgScore * 10) / 10,
      publishedQuestionnaires: publishedQuestionnaires.length,
    };
  },

  /**
   * Verify trainer has access to a questionnaire
   * Checks if trainer is assigned to the questionnaire's course
   */
  async verifyTrainerAccess(questionnaireId, trainerId) {
    const questionnaire = await Questionnaire.findById(questionnaireId).lean();
    if (!questionnaire) {
      throw ApiError.notFound('Questionnaire not found');
    }

    const course = await Course.findById(questionnaire.course).lean();
    if (!course) {
      throw ApiError.notFound('Course not found');
    }

    // Defensive check for trainers array
    const trainerIds = Array.isArray(course.trainers) ? course.trainers.map(t => t.toString()) : [];
    const isTrainer = trainerIds.includes(trainerId.toString());
    if (!isTrainer) {
      throw ApiError.forbidden('FORBIDDEN', 'Not authorized to access this questionnaire');
    }

    return { questionnaire, course };
  },

  /**
   * Get participation for a questionnaire
   * Returns enrolled trainees with their attempt status
   */
  async getParticipation(questionnaireId, trainerId, { page = 1, limit = 20, status } = {}) {
    await this.verifyTrainerAccess(questionnaireId, trainerId);

    // Get all enrolled trainees for this course
    const questionnaire = await Questionnaire.findById(questionnaireId).lean();
    const enrollments = await Enrollment.find({
      course: questionnaire.course,
      isDeleted: false,
      status: { $in: ['enrolled', 'in_progress', 'completed'] },
    })
      .populate('trainee', 'name email')
      .lean();

    // Get attempts for this questionnaire
    const attempts = await Attempt.find({ questionnaire: questionnaireId }).lean();
    const attemptMap = new Map(attempts.map(a => [a.trainee.toString(), a]));

    const validEnrollments = enrollments.filter(e => e.trainee);

    // Filter by status if provided
    let filteredEnrollments = validEnrollments;
    if (status) {
      filteredEnrollments = validEnrollments.filter(e => {
        const attempt = attemptMap.get(e.trainee._id.toString());
        if (!attempt) return status === 'not_started';
        return attempt.status === status;
      });
    }

    // Paginate
    const start = (page - 1) * limit;
    const end = start + limit;
    const paginatedEnrollments = filteredEnrollments.slice(start, end);

    const items = paginatedEnrollments.map(enrollment => {
      const attempt = attemptMap.get(enrollment.trainee._id.toString());
      return {
        trainee: enrollment.trainee,
        enrollmentStatus: enrollment.status,
        attemptStatus: attempt?.status || 'not_started',
        score: attempt?.percentage,
        startedAt: attempt?.startedAt,
        submittedAt: attempt?.submittedAt,
      };
    });

    return {
      items,
      meta: {
        page,
        limit,
        total: filteredEnrollments.length,
        totalPages: Math.ceil(filteredEnrollments.length / limit),
      },
    };
  },

  /**
   * Get performance analytics for a questionnaire
   * Returns avg, median, pass rate, score distribution, per-question difficulty
   */
  async getPerformance(questionnaireId, trainerId) {
    await this.verifyTrainerAccess(questionnaireId, trainerId);

    const attempts = await Attempt.find({
      questionnaire: questionnaireId,
      status: { $in: ['submitted', 'auto_submitted'] },
    }).lean();

    if (attempts.length === 0) {
      return {
        avgScore: 0,
        medianScore: 0,
        passRate: 0,
        scoreDistribution: [],
        questionDifficulty: [],
        attempts: 0,
        passCount: 0,
        failCount: 0,
      };
    }

    // Score statistics
    const scores = attempts.map(a => a.percentage).sort((a, b) => a - b);
    const avgScore = scores.reduce((sum, s) => sum + s, 0) / scores.length;
    const medianScore = scores[Math.floor(scores.length / 2)];
    const passCount = attempts.filter(a => a.passed).length;
    const passRate = (passCount / attempts.length) * 100;

    // Score distribution (buckets of 10)
    const distribution = [];
    for (let i = 0; i <= 100; i += 10) {
      const count = scores.filter(s => s >= i && s < i + 10).length;
      distribution.push({ range: `${i}-${Math.min(i + 9, 100)}`, count });
    }

    // Per-question difficulty
    const questions = await Question.find({ questionnaire: questionnaireId }).lean();
    const questionMap = new Map(questions.map(q => [q._id.toString(), q]));

    const questionStats = new Map();
    for (const attempt of attempts) {
      for (const answer of attempt.answers) {
        const qId = answer.question.toString();
        if (!questionStats.has(qId)) {
          questionStats.set(qId, { correct: 0, total: 0 });
        }
        const stats = questionStats.get(qId);
        stats.total++;
        if (answer.isCorrect) stats.correct++;
      }
    }

    const questionDifficulty = [];
    for (const [qId, data] of questionStats) {
      const question = questionMap.get(qId);
      const pct = data.total > 0 ? (data.correct / data.total) * 100 : 0;
      questionDifficulty.push({
        questionId: qId,
        questionText: question?.text?.substring(0, 100) || '',
        correctPercentage: Math.round(pct * 10) / 10,
        attempts: data.total,
      });
    }
    questionDifficulty.sort((a, b) => a.correctPercentage - b.correctPercentage);

    return {
      avgScore: Math.round(avgScore * 10) / 10,
      medianScore: Math.round(medianScore * 10) / 10,
      passRate: Math.round(passRate * 10) / 10,
      scoreDistribution: distribution,
      questionDifficulty,
      attempts: attempts.length,
      passCount,
      failCount: attempts.length - passCount,
    };
  },

  /**
   * Get trainee-wise results for a questionnaire
   * Returns paginated list of attempts with trainee details
   */
  async getTraineeResults(questionnaireId, trainerId, { page = 1, limit = 20, status } = {}) {
    await this.verifyTrainerAccess(questionnaireId, trainerId);

    const filter = { questionnaire: questionnaireId };
    if (status) filter.status = status;

    const [items, total] = await Promise.all([
      Attempt.find(filter)
        .populate('trainee', 'name email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Attempt.countDocuments(filter),
    ]);

    const formattedItems = items.map(attempt => ({
      id: attempt._id,
      trainee: attempt.trainee,
      status: attempt.status,
      score: attempt.percentage,
      passed: attempt.passed,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
    }));

    return {
      items: formattedItems,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  /**
   * Export results as CSV
   * Returns CSV string with trainee results and question-level detail
   */
  async exportResults(questionnaireId, trainerId) {
    await this.verifyTrainerAccess(questionnaireId, trainerId);

    const attempts = await Attempt.find({
      questionnaire: questionnaireId,
      status: { $in: ['submitted', 'auto_submitted'] },
    })
      .populate('trainee', 'name email')
      .lean();

    const questions = await Question.find({ questionnaire: questionnaireId })
      .sort({ order: 1 })
      .lean();

    // Build CSV rows
    const rows = [];

    // Header row
    const headers = [
      'Trainee Name',
      'Trainee Email',
      'Status',
      'Score',
      'Percentage',
      'Passed',
      'Submitted At',
    ];
    questions.forEach(q =>
      headers.push(`Q${q.order}: ${this.escapeCsv(q.text.substring(0, 100))}`)
    );
    rows.push(headers.join(','));

    // Data rows
    for (const attempt of attempts) {
      const row = [
        this.escapeCsv(attempt.trainee?.name || ''),
        this.escapeCsv(attempt.trainee?.email || ''),
        attempt.status,
        attempt.score,
        attempt.percentage,
        attempt.passed ? 'Pass' : 'Fail',
        attempt.submittedAt ? attempt.submittedAt.toISOString() : '',
      ];

      // Add question scores
      for (const question of questions) {
        const answer = attempt.answers.find(a => a.question.toString() === question._id.toString());
        if (!answer) {
          row.push('Not Answered');
        } else if (answer.isCorrect) {
          row.push('Correct');
        } else {
          row.push('Incorrect');
        }
      }

      rows.push(row.join(','));
    }

    return rows.join('\n');
  },

  /**
   * Escape CSV values to prevent formula injection
   */
  escapeCsv(value) {
    if (value === null || value === undefined) return '';
    const str = String(value);
    // Prevent formula injection: prefix with ' if starts with =, +, -, @, or tab/carriage return
    if (/^[\s=+\-@]/.test(str) || str.includes('\n') || str.includes('\r') || str.includes(',')) {
      return `'${str.replace(/'/g, "''")}`;
    }
    // Escape quotes and wrap in quotes if contains comma, newline, or quote
    if (str.includes(',') || str.includes('\n') || str.includes('\r') || str.includes('"')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  },
};
