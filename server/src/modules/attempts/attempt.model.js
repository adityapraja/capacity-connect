import mongoose from 'mongoose';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';
import { ATTEMPT_STATUS } from '../../constants/enums.js';

const answerSchema = new mongoose.Schema(
  {
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
    selectedOptionIds: { type: [String], default: [] },
    isCorrect: { type: Boolean, default: false },
    marksAwarded: { type: Number, default: 0 },
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema(
  {
    questionnaire: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Questionnaire',
      required: true,
      index: true,
    },
    trainee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    attemptNo: { type: Number, required: true, min: 1 },
    startedAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, required: true, index: true },
    submittedAt: { type: Date },
    questionOrder: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Question' }],
    answers: { type: [answerSchema], default: [] },
    score: { type: Number },
    totalMarks: { type: Number },
    passMarks: { type: Number },
    percentage: { type: Number },
    passed: { type: Boolean },
    status: { type: String, enum: ATTEMPT_STATUS, default: 'in_progress', index: true },
  },
  { timestamps: true }
);

attemptSchema.index({ questionnaire: 1, trainee: 1, attemptNo: 1 }, { unique: true });
attemptSchema.index({ trainee: 1, submittedAt: -1 });
attemptSchema.index({ questionnaire: 1, status: 1 });
attemptSchema.index({ questionnaire: 1, status: 1, submittedAt: -1 });
attemptSchema.index({ status: 1, expiresAt: 1 });
attemptSchema.index({ course: 1, trainee: 1 });

attemptSchema.plugin(toJSONPlugin);

export const Attempt = mongoose.models.Attempt || mongoose.model('Attempt', attemptSchema);
export default Attempt;
