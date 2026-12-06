import mongoose from 'mongoose';
import { ROLES, USER_STATUS } from '../../constants/enums.js';
import { softDeletePlugin } from '../../plugins/softDelete.plugin.js';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';
import { isPasswordHashed } from '../auth/auth.utils.js';

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Must be a valid email address'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
      private: true,
    },
    role: {
      type: String,
      enum: ROLES,
      required: true,
      default: 'trainee',
      index: true,
    },
    requestedRole: {
      type: String,
      enum: ['trainee', 'trainer'],
    },
    status: {
      type: String,
      enum: USER_STATUS,
      required: true,
      default: 'pending',
      index: true,
    },
    organization: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    designation: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    approvedAt: {
      type: Date,
    },
    failedLoginCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'users',
  }
);

userSchema.index({ role: 1, status: 1 });
userSchema.index({ isDeleted: 1, status: 1, role: 1 });
userSchema.index({ status: 1, createdAt: -1 });
userSchema.index({ name: 'text', email: 'text' });

userSchema.pre('save', function (next) {
  if (this.isModified('passwordHash') && !isPasswordHashed(this.passwordHash)) {
    return next(new Error('passwordHash must be hashed before saving'));
  }
  return next();
});

userSchema.plugin(softDeletePlugin);
userSchema.plugin(toJSONPlugin);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;
