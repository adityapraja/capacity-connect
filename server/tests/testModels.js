import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    role: { type: String, enum: ['trainee', 'trainer', 'admin'], default: 'trainee' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'suspended'],
      default: 'pending',
    },
    organization: String,
    designation: String,
    passwordHash: { type: String, select: false },
  },
  { timestamps: true }
);

userSchema.plugin(schema => {
  schema.set('toJSON', {
    virtuals: true,
    transform: (_doc, ret) => {
      ret.id = ret._id;
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  });
});

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;
