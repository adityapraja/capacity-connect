import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one digit');

const emailSchema = z.string().trim().toLowerCase().email('Must be a valid email address');

export const registerSchema = {
  body: z
    .object({
      name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
      email: emailSchema,
      password: passwordSchema,
      organization: z.string().trim().max(150).optional(),
      designation: z.string().trim().max(150).optional(),
      phone: z.string().trim().max(30).optional(),
      requestedRole: z.enum(['trainee', 'trainer']).default('trainee'),
    })
    .strict(),
};

export const loginSchema = {
  body: z
    .object({
      email: emailSchema,
      password: z.string().min(1, 'Password is required'),
    })
    .strict(),
};

export const forgotPasswordSchema = {
  body: z
    .object({
      email: emailSchema,
    })
    .strict(),
};

export const resetPasswordSchema = {
  body: z
    .object({
      token: z.string().trim().min(1, 'Reset token is required'),
      password: passwordSchema,
    })
    .strict(),
};

export const changePasswordSchema = {
  body: z
    .object({
      currentPassword: z.string().min(1, 'Current password is required'),
      newPassword: passwordSchema,
    })
    .strict(),
};

export const verifyEmailSchema = {
  body: z
    .object({
      token: z.string().trim().min(1, 'Verification token is required'),
    })
    .strict(),
};
