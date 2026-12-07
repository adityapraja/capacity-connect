import mongoose from 'mongoose';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';

const optionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, match: /^[a-f]$/ },
    text: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    questionnaire: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Questionnaire',
      required: true,
      index: true,
    },
    text: { type: String, required: true },
    imageUrl: { type: String },
    options: {
      type: [optionSchema],
      required: true,
      validate: {
        validator: v => v.length >= 2 && v.length <= 6,
        message: 'Options must be between 2 and 6',
      },
    },
    correctOptionIds: {
      type: [String],
      required: true,
      select: false,
      private: true,
      validate: {
        validator: v => v.length >= 1,
        message: 'At least one correct option required',
      },
    },
    marks: { type: Number, default: 1, min: 0 },
    negativeMarks: { type: Number, default: 0, min: 0 },
    explanation: { type: String, select: false, private: true },
    order: { type: Number, required: true },
  },
  { timestamps: true }
);

questionSchema.index({ questionnaire: 1, order: 1 });
questionSchema.index({ questionnaire: 1, _id: 1 });
questionSchema.plugin(toJSONPlugin);

export const Question = mongoose.models.Question || mongoose.model('Question', questionSchema);
export default Question;
