import mongoose from 'mongoose';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';

const pdfSchema = new mongoose.Schema(
  {
    url: { type: String },
    key: { type: String },
  },
  { _id: false }
);

const certificateSchema = new mongoose.Schema(
  {
    enrollment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Enrollment',
      required: true,
      unique: true,
    },
    trainee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    certificateNo: { type: String, required: true, unique: true },
    verificationCode: { type: String, required: true, unique: true },
    issuedAt: { type: Date, required: true, default: Date.now },
    scorePercent: { type: Number },
    pdf: { type: pdfSchema },
    revokedAt: { type: Date },
    revokeReason: { type: String },
    revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    revocationHistory: [
      {
        revokedAt: { type: Date },
        revokeReason: { type: String },
        revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
    ],
  },
  { timestamps: true }
);

certificateSchema.index({ trainee: 1, issuedAt: -1 });
certificateSchema.index({ course: 1 });
certificateSchema.plugin(toJSONPlugin);

export const Certificate =
  mongoose.models.Certificate || mongoose.model('Certificate', certificateSchema);
export default Certificate;
