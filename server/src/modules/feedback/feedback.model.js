import mongoose from 'mongoose';
import { FEEDBACK_TARGET } from '../../constants/enums.js';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';

const { Schema } = mongoose;

const feedbackSchema = new Schema(
  {
    trainee: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    course: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    targetType: {
      type: String,
      enum: FEEDBACK_TARGET,
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: 'rating must be an integer between 1 and 5',
      },
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    isAnonymous: {
      type: Boolean,
      default: false,
    },
    isHidden: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'feedback',
  }
);

feedbackSchema.index({ trainee: 1, targetType: 1, targetId: 1 }, { unique: true });
feedbackSchema.index({ course: 1, targetType: 1 });
feedbackSchema.index({ targetType: 1, targetId: 1, rating: 1 });
feedbackSchema.index({ targetType: 1, targetId: 1, isHidden: 1, createdAt: -1 });

feedbackSchema.plugin(toJSONPlugin);

export const Feedback = mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema);
export default Feedback;
