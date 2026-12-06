import mongoose from 'mongoose';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';

const { Schema } = mongoose;

const emailVerificationTokenSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
      private: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'email_verification_tokens',
  }
);

emailVerificationTokenSchema.index({ user: 1 });
emailVerificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

emailVerificationTokenSchema.plugin(toJSONPlugin);

export const EmailVerificationToken =
  mongoose.models.EmailVerificationToken ||
  mongoose.model('EmailVerificationToken', emailVerificationTokenSchema);

export default EmailVerificationToken;
