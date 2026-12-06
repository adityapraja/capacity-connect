import mongoose from 'mongoose';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';

const analyticsSnapshotSchema = new mongoose.Schema(
  {
    snapshotKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    overview: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    generatedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { timestamps: true }
);

analyticsSnapshotSchema.index({ generatedAt: -1 });
analyticsSnapshotSchema.plugin(toJSONPlugin);

export const AnalyticsSnapshot =
  mongoose.models.AnalyticsSnapshot || mongoose.model('AnalyticsSnapshot', analyticsSnapshotSchema);

export default AnalyticsSnapshot;
