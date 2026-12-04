import mongoose from 'mongoose';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';
import { softDeletePlugin } from '../../plugins/softDelete.plugin.js';
import { QUESTIONNAIRE_STATUS, SHOW_ANSWERS_AFTER } from '../../constants/enums.js';

const questionnaireSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    instructions: { type: String },
    durationMinutes: { type: Number, required: true, min: 1 },
    totalMarks: { type: Number, default: 0 },
    passMarks: { type: Number, required: true, min: 0 },
    questionCount: { type: Number, default: 0 },
    opensAt: { type: Date, required: true, index: true },
    deadline: { type: Date, required: true, index: true },
    maxAttempts: { type: Number, default: 1, min: 1 },
    shuffleQuestions: { type: Boolean, default: false },
    shuffleOptions: { type: Boolean, default: false },
    showAnswersAfter: { type: String, enum: SHOW_ANSWERS_AFTER, default: 'never' },
    status: { type: String, enum: QUESTIONNAIRE_STATUS, default: 'draft', index: true },
  },
  { timestamps: true, versionKey: false }
);

questionnaireSchema.index({ course: 1, status: 1 });
questionnaireSchema.index({ createdBy: 1, status: 1 });
questionnaireSchema.index({ subject: 1 });
questionnaireSchema.index({ status: 1, deadline: 1 });

questionnaireSchema.plugin(toJSONPlugin);
questionnaireSchema.plugin(softDeletePlugin);

export const Questionnaire =
  mongoose.models.Questionnaire || mongoose.model('Questionnaire', questionnaireSchema);
export default Questionnaire;
