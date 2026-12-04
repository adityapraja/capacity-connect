import { User } from '../modules/users/index.js';
import { hashPassword } from '../modules/auth/index.js';

export const DEFAULT_SEED_ADMIN_EMAIL = 'admin@capacity-connect.local';

/**
 * Idempotently seeds the initial approved Admin account (Model.md §11).
 */
export async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || DEFAULT_SEED_ADMIN_EMAIL).trim().toLowerCase();
  const password =
    process.env.SEED_ADMIN_PASSWORD ||
    (process.env.NODE_ENV === 'production' ? null : 'ChangeMe123!');

  if (!password) {
    throw new Error('SEED_ADMIN_PASSWORD must be set in production');
  }

  const passwordHash = await hashPassword(password);

  const result = await User.updateOne(
    { email },
    {
      $setOnInsert: {
        name: 'Platform Admin',
        email,
        passwordHash,
        role: 'admin',
        status: 'approved',
        emailVerified: true,
        isDeleted: false,
        deletedAt: null,
      },
    },
    { upsert: true }
  );

  return {
    email,
    created: result.upsertedCount > 0,
  };
}

export default seedAdmin;
