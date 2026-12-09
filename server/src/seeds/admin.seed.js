import { User } from '../modules/users/index.js';
import { hashPassword } from '../modules/auth/index.js';

/**
 * Idempotently seeds the initial approved Admin account from environment variables.
 */
export async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || '';

  if (!email || !password) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set');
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
