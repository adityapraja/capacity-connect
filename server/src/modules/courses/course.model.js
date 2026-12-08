import mongoose from 'mongoose';
import { COURSE_LEVEL, COURSE_STATUS } from '../../constants/enums.js';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';
import { softDeletePlugin } from '../../plugins/softDelete.plugin.js';

const { Schema } = mongoose;

const courseSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 200,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
    },
    trainers: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    thumbnailUrl: {
      type: String,
      trim: true,
    },
    thumbnailKey: {
      type: String,
      trim: true,
    },
    level: {
      type: String,
      enum: COURSE_LEVEL,
      default: 'beginner',
    },
    durationHours: {
      type: Number,
      min: 0,
    },
    startDate: {
      type: Date,
    },
    endDate: {
      type: Date,
      validate: {
        validator(value) {
          if (!value || !this.startDate) return true;
          return value >= this.startDate;
        },
        message: 'endDate must be greater than or equal to startDate',
      },
    },
    capacity: {
      type: Number,
      min: 1,
      default: null,
    },
    enrolledCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    passPercentage: {
      type: Number,
      default: 60,
      min: 0,
      max: 100,
    },
    status: {
      type: String,
      enum: COURSE_STATUS,
      required: true,
      default: 'draft',
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    isFeatured: {
      type: Boolean,
      default: false,
    },
    avgRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'courses',
  }
);

courseSchema.index({ subject: 1, status: 1 });
courseSchema.index({ trainers: 1, status: 1 });
courseSchema.index({ status: 1, startDate: 1 });
courseSchema.index({ isDeleted: 1, status: 1, isFeatured: -1, enrolledCount: -1, createdAt: -1 });
courseSchema.index({ title: 'text', description: 'text', tags: 'text' });

courseSchema.plugin(softDeletePlugin);
courseSchema.plugin(toJSONPlugin);

export const Course = mongoose.models.Course || mongoose.model('Course', courseSchema);
export default Course;
