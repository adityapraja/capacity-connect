import mongoose from 'mongoose';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';
import { softDeletePlugin } from '../../plugins/softDelete.plugin.js';
import { ENROLL_STATUS } from '../../constants/enums.js';

const enrollmentSchema = new mongoose.Schema(
  {
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    trainee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ENROLL_STATUS, default: 'enrolled', index: true },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    completedResources: [{ type: mongoose.Schema.Types.ObjectId, ref: 'LibraryItem' }],
    enrolledAt: { type: Date, default: Date.now },
    completedAt: { type: Date },
    droppedAt: { type: Date },
    finalScorePercent: { type: Number },
  },
  { timestamps: true }
);

enrollmentSchema.index({ course: 1, trainee: 1 }, { unique: true });
enrollmentSchema.index({ trainee: 1, status: 1 });
enrollmentSchema.index({ course: 1, status: 1 });
enrollmentSchema.index({ course: 1, status: 1, enrolledAt: -1 });

enrollmentSchema.plugin(toJSONPlugin);
enrollmentSchema.plugin(softDeletePlugin);

export const Enrollment =
  mongoose.models.Enrollment || mongoose.model('Enrollment', enrollmentSchema);
export default Enrollment;
