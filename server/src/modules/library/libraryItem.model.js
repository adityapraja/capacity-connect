import mongoose from 'mongoose';
import { LIBRARY_TYPE, LIBRARY_VISIBILITY } from '../../constants/enums.js';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';
import { softDeletePlugin } from '../../plugins/softDelete.plugin.js';

const { Schema } = mongoose;

const fileMetaSchema = new Schema(
  {
    url: { type: String, trim: true },
    key: { type: String, trim: true },
    mimeType: { type: String, trim: true },
    sizeBytes: { type: Number, min: 0 },
    durationSec: { type: Number, min: 0 },
    originalName: { type: String, trim: true },
  },
  { _id: false }
);

const libraryItemSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    type: {
      type: String,
      enum: LIBRARY_TYPE,
      required: true,
    },
    subject: {
      type: Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
    },
    course: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    file: {
      type: fileMetaSchema,
      default: undefined,
    },
    externalUrl: {
      type: String,
      trim: true,
    },
    thumbnailUrl: {
      type: String,
      trim: true,
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    visibility: {
      type: String,
      enum: LIBRARY_VISIBILITY,
      required: true,
      default: 'enrolled',
    },
    views: {
      type: Number,
      default: 0,
      min: 0,
    },
    downloads: {
      type: Number,
      default: 0,
      min: 0,
    },
    isFeatured: {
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
    collection: 'library_items',
  }
);

libraryItemSchema.pre('validate', function (next) {
  const hasFile = Boolean(this.file && (this.file.key || this.file.url));
  const hasExternalUrl = Boolean(this.externalUrl && this.externalUrl.trim().length > 0);

  if (hasFile === hasExternalUrl) {
    this.invalidate(
      'file',
      'Exactly one of file (key/url) or externalUrl must be provided for a library item'
    );
  }
  next();
});

libraryItemSchema.index({ subject: 1, type: 1 });
libraryItemSchema.index({ course: 1 });
libraryItemSchema.index({ uploadedBy: 1, createdAt: -1 });
libraryItemSchema.index({ visibility: 1, createdAt: -1 });
libraryItemSchema.index({ isDeleted: 1, isHidden: 1, isFeatured: -1, createdAt: -1 });
libraryItemSchema.index({ title: 'text', description: 'text', tags: 'text' });

libraryItemSchema.plugin(softDeletePlugin);
libraryItemSchema.plugin(toJSONPlugin);

export const LibraryItem =
  mongoose.models.LibraryItem || mongoose.model('LibraryItem', libraryItemSchema);
export default LibraryItem;
