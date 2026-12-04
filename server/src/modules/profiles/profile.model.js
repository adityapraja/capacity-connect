import mongoose from 'mongoose';
import { SKILL_LEVEL } from '../../constants/enums.js';
import { toJSONPlugin } from '../../plugins/toJSON.plugin.js';

const { Schema } = mongoose;

const qualificationSchema = new Schema({
  degree: { type: String, required: true, trim: true, maxlength: 150 },
  institution: { type: String, required: true, trim: true, maxlength: 200 },
  fieldOfStudy: { type: String, trim: true, maxlength: 150 },
  year: { type: Number, min: 1950, max: 2100 },
  grade: { type: String, trim: true, maxlength: 50 },
});

const experienceSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 150 },
  organization: { type: String, required: true, trim: true, maxlength: 200 },
  from: { type: Date, required: true },
  to: {
    type: Date,
    default: null,
    validate: {
      validator(value) {
        if (!value || !this.from) return true;
        return value >= this.from;
      },
      message: 'experience end date must be after or equal to start date',
    },
  },
  description: { type: String, trim: true, maxlength: 1000 },
});

const skillSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  level: { type: String, enum: SKILL_LEVEL, default: 'beginner' },
});

const certificateSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  issuer: { type: String, trim: true, maxlength: 200 },
  issuedOn: { type: Date },
  expiresOn: { type: Date },
  fileUrl: { type: String, trim: true },
  fileKey: { type: String, trim: true },
  credentialId: { type: String, trim: true, maxlength: 120 },
});

/**
 * Computes profile completeness (0-100) from populated sections (Model.md §7).
 */
export function computeProfileCompleteness(profile = {}) {
  const checks = [
    { filled: Boolean(profile.headline?.trim()), weight: 10 },
    { filled: Boolean(profile.bio?.trim()), weight: 15 },
    { filled: Boolean(profile.avatarUrl?.trim()), weight: 10 },
    { filled: Boolean(profile.location?.trim()), weight: 5 },
    {
      filled: Array.isArray(profile.qualifications) && profile.qualifications.length > 0,
      weight: 15,
    },
    { filled: Array.isArray(profile.experience) && profile.experience.length > 0, weight: 15 },
    { filled: Array.isArray(profile.skills) && profile.skills.length > 0, weight: 15 },
    { filled: Array.isArray(profile.interests) && profile.interests.length > 0, weight: 5 },
    { filled: Array.isArray(profile.certificates) && profile.certificates.length > 0, weight: 10 },
  ];

  return checks.reduce((total, item) => (item.filled ? total + item.weight : total), 0);
}

const profileSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    headline: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    avatarUrl: {
      type: String,
      trim: true,
    },
    avatarKey: {
      type: String,
      trim: true,
    },
    dateOfBirth: {
      type: Date,
    },
    location: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    qualifications: [qualificationSchema],
    experience: [experienceSchema],
    interests: [
      {
        type: String,
        lowercase: true,
        trim: true,
      },
    ],
    skills: [skillSchema],
    certificates: [certificateSchema],
    completeness: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'profiles',
  }
);

profileSchema.index({ 'skills.name': 1 });
profileSchema.index({ interests: 1 });

profileSchema.pre('save', function (next) {
  this.completeness = computeProfileCompleteness(this);
  next();
});

profileSchema.plugin(toJSONPlugin);

export const Profile = mongoose.models.Profile || mongoose.model('Profile', profileSchema);
export default Profile;
