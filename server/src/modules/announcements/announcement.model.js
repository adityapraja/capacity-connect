import mongoose from 'mongoose';
import { ANNOUNCE_TYPE } from '../../constants/enums.js';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';

const { Schema } = mongoose;

const announcementSchema = new Schema(
  {
    type: {
      type: String,
      enum: ANNOUNCE_TYPE,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    body: {
      type: String,
      trim: true,
    },
    imageUrl: {
      type: String,
      trim: true,
    },
    link: {
      type: String,
      trim: true,
    },
    refModel: {
      type: String,
      enum: ['Course', 'LibraryItem'],
    },
    refId: {
      type: Schema.Types.ObjectId,
      refPath: 'refModel',
    },
    pinned: {
      type: Boolean,
      default: false,
    },
    publishAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      default: null,
      validate: {
        validator(value) {
          if (!value || !this.publishAt) return true;
          return value > this.publishAt;
        },
        message: 'expiresAt must be after publishAt',
      },
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
    publishedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'announcements',
  }
);

announcementSchema.index({ isPublished: 1, pinned: -1, publishAt: -1 });
announcementSchema.index({ isPublished: 1, type: 1, publishAt: -1 });
announcementSchema.index({ type: 1, publishAt: -1 });
announcementSchema.index({ expiresAt: 1 });

announcementSchema.plugin(toJSONPlugin);

export const Announcement =
  mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema);
export default Announcement;
