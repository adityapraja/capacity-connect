import { Enrollment } from './index.js';
import { Course } from '../courses/index.js';
import { notificationService } from '../notifications/index.js';
import { ApiError } from '../../utils/ApiError.js';

export const enrollmentService = {
  async enroll(traineeId, courseId, session = null) {
    const course = await Course.findById(courseId).session(session);
    if (!course) throw ApiError.notFound('Course not found');
    if (course.status !== 'published') throw ApiError.badRequest('Course is not published');
    if (course.capacity && course.enrolledCount >= course.capacity) {
      throw new ApiError(400, 'COURSE_FULL', 'Course is full');
    }

    const existing = await Enrollment.findOne({ course: courseId, trainee: traineeId }).session(
      session
    );
    if (existing) {
      if (existing.isDeleted) {
        existing.isDeleted = false;
        existing.deletedAt = null;
        existing.status = 'enrolled';
        existing.enrolledAt = new Date();
        await existing.save({ session });
        await Course.findByIdAndUpdate(courseId, { $inc: { enrolledCount: 1 } }, { session });
        await notificationService.notify(traineeId, {
          type: 'enrollment',
          title: 'Enrollment confirmed',
          message: `You are enrolled in "${course.title}".`,
          link: `/trainee/courses/${course._id}`,
          meta: { courseId: String(course._id) },
        });
        return existing;
      }
      throw ApiError.conflict('ALREADY_ENROLLED', 'Already enrolled in this course');
    }

    const enrollment = new Enrollment({ course: courseId, trainee: traineeId, status: 'enrolled' });
    await enrollment.save({ session });
    await Course.findByIdAndUpdate(courseId, { $inc: { enrolledCount: 1 } }, { session });
    await notificationService.notify(traineeId, {
      type: 'enrollment',
      title: 'Enrollment confirmed',
      message: `You are enrolled in "${course.title}".`,
      link: `/trainee/courses/${course._id}`,
      meta: { courseId: String(course._id) },
    });
    return enrollment;
  },

  async drop(traineeId, courseId, session = null) {
    const enrollment = await Enrollment.findOne({
      course: courseId,
      trainee: traineeId,
      isDeleted: false,
    }).session(session);
    if (!enrollment) throw ApiError.notFound('Enrollment not found');
    if (enrollment.status === 'completed')
      throw ApiError.badRequest('Cannot drop completed course');

    enrollment.status = 'dropped';
    enrollment.droppedAt = new Date();
    await enrollment.save({ session });
    await Course.findByIdAndUpdate(courseId, { $inc: { enrolledCount: -1 } }, { session });
    return enrollment;
  },

  async getMyEnrollments(traineeId, { page = 1, limit = 20, status, sort = '-createdAt' } = {}) {
    const filter = { trainee: traineeId, isDeleted: false };
    if (status) filter.status = status;

    const [items, total] = await Promise.all([
      Enrollment.find(filter)
        .populate(
          'course',
          'title slug description subject level thumbnailUrl startDate endDate status'
        )
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Enrollment.countDocuments(filter),
    ]);

    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  },

  async getParticipants(courseId, { page = 1, limit = 20, status, sort = 'createdAt' } = {}) {
    const filter = { course: courseId, isDeleted: false };
    if (status) filter.status = status;

    const [items, total] = await Promise.all([
      Enrollment.find(filter)
        .populate('trainee', 'name email profile')
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Enrollment.countDocuments(filter),
    ]);

    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  },

  async updateProgress(enrollmentId, traineeId, { progressPercent, completedResourceId }) {
    const enrollment = await Enrollment.findOne({
      _id: enrollmentId,
      trainee: traineeId,
      isDeleted: false,
    });
    if (!enrollment) throw ApiError.notFound('Enrollment not found');

    if (progressPercent !== undefined) {
      enrollment.progressPercent = Math.min(100, Math.max(0, progressPercent));
      if (enrollment.progressPercent === 100 && enrollment.status !== 'completed') {
        enrollment.status = 'completed';
        enrollment.completedAt = new Date();
      }
    }
    if (completedResourceId && !enrollment.completedResources.includes(completedResourceId)) {
      enrollment.completedResources.push(completedResourceId);
    }
    return enrollment.save();
  },

  async isEnrolled(traineeId, courseId) {
    const enr = await Enrollment.findOne({
      trainee: traineeId,
      course: courseId,
      isDeleted: false,
      status: { $in: ['enrolled', 'in_progress', 'completed'] },
    }).lean();
    return !!enr;
  },

  async getEnrolledTraineeIds(courseId) {
    return Enrollment.distinct('trainee', {
      course: courseId,
      isDeleted: false,
      status: { $in: ['enrolled', 'in_progress', 'completed'] },
    });
  },

  async markResourceComplete(traineeId, itemId) {
    const enrollment = await Enrollment.findOne({
      trainee: traineeId,
      completedResources: itemId,
      isDeleted: false,
    }).lean();
    return !!enrollment;
  },

  async getAllAdmin({ page = 1, limit = 20, status, course, trainee, sort = '-createdAt' } = {}) {
    const filter = { isDeleted: false };
    if (status) filter.status = status;
    if (course) filter.course = course;
    if (trainee) filter.trainee = trainee;

    const [items, total] = await Promise.all([
      Enrollment.find(filter)
        .populate('course', 'title slug')
        .populate('trainee', 'name email')
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Enrollment.countDocuments(filter),
    ]);

    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  },
};

export default enrollmentService;
