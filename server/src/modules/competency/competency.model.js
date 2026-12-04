import mongoose from 'mongoose';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';

const { Schema } = mongoose;

const competencySchema = new Schema(
  {
    trainer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    subject: {
      type: Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
    },
    proficiency: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: 'proficiency must be an integer between 1 and 5',
      },
    },
    yearsOfExperience: {
      type: Number,
      default: 0,
      min: 0,
    },
    certifications: [
      {
        type: String,
        trim: true,
      },
    ],
    evidenceUrls: [
      {
        type: String,
        trim: true,
      },
    ],
    verified: {
      type: Boolean,
      default: false,
    },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    verifiedAt: {
      type: Date,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'competencies',
  }
);

competencySchema.index({ trainer: 1, subject: 1 }, { unique: true });
competencySchema.index({ subject: 1, proficiency: -1 });
competencySchema.index({ verified: 1 });

competencySchema.plugin(toJSONPlugin);

export const Competency =
  mongoose.models.Competency || mongoose.model('Competency', competencySchema);
export default Competency;
