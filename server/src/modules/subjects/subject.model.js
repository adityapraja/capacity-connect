import mongoose from 'mongoose';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';

const { Schema } = mongoose;

const subjectSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 24,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    parent: {
      type: Schema.Types.ObjectId,
      ref: 'Subject',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'subjects',
  }
);

subjectSchema.index({ isActive: 1, name: 1 });

subjectSchema.plugin(toJSONPlugin);

export const Subject = mongoose.models.Subject || mongoose.model('Subject', subjectSchema);
export default Subject;
