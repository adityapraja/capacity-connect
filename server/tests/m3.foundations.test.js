import mongoose from 'mongoose';
import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import { User } from '../src/modules/users/index.js';
import { Profile, computeProfileCompleteness } from '../src/modules/profiles/index.js';
import {
  RefreshToken,
  PasswordResetToken,
  hashPassword,
  verifyPassword,
  hashToken,
  generateOpaqueToken,
  signAccessToken,
  verifyAccessToken,
} from '../src/modules/auth/index.js';
import { Notification, notificationService } from '../src/modules/notifications/index.js';
import {
  authenticate,
  authorize,
  setTokenBlacklistChecker,
} from '../src/middlewares/auth.middleware.js';

const oid = () => new mongoose.Types.ObjectId();

describe('M3 Phase 0 Mongoose Models', () => {
  test('User validates required fields, lowercases email, and strips passwordHash from JSON', async () => {
    const user = new User({
      name: '  Anita Sharma  ',
      email: 'ANITA@ORG.IN',
      passwordHash: '$2a$12$hashedpasswordplaceholder',
      requestedRole: 'trainee',
    });

    await expect(user.validate()).resolves.toBeUndefined();
    expect(user.name).toBe('Anita Sharma');
    expect(user.email).toBe('anita@org.in');
    expect(user.role).toBe('trainee');
    expect(user.status).toBe('pending');
    expect(user.isDeleted).toBe(false);

    const json = user.toJSON();
    expect(json.id).toBe(user._id.toString());
    expect(json._id).toBeUndefined();
    expect(json.__v).toBeUndefined();
    expect(json.passwordHash).toBeUndefined();
  });

  test('Profile validates sub-resources, experience date ordering, and computes completeness', async () => {
    const profile = new Profile({
      user: oid(),
      headline: 'Data Analyst',
      bio: 'Five years in public-sector analytics.',
      avatarUrl: 'https://cdn.example.org/avatar.png',
      location: 'Pune',
      qualifications: [{ degree: 'MSc Statistics', institution: 'Pune University', year: 2019 }],
      experience: [
        {
          title: 'Analyst',
          organization: 'Training Dept',
          from: new Date('2020-01-01T00:00:00.000Z'),
          to: new Date('2023-01-01T00:00:00.000Z'),
        },
      ],
      interests: ['Python', 'Policy'],
      skills: [{ name: 'SQL', level: 'advanced' }],
      certificates: [{ title: 'Analytics Pro', issuer: 'Gov Institute' }],
    });

    await expect(profile.validate()).resolves.toBeUndefined();
    expect(computeProfileCompleteness(profile)).toBe(100);
    expect(computeProfileCompleteness({})).toBe(0);

    const invalidExperience = new Profile({
      user: oid(),
      experience: [
        {
          title: 'Analyst',
          organization: 'Org',
          from: new Date('2024-01-01T00:00:00.000Z'),
          to: new Date('2023-01-01T00:00:00.000Z'),
        },
      ],
    });
    await expect(invalidExperience.validate()).rejects.toThrow(/experience end date/);
  });

  test('RefreshToken and PasswordResetToken validate fields and hide tokenHash in JSON', async () => {
    const refreshToken = new RefreshToken({
      user: oid(),
      tokenHash: hashToken('raw-refresh-token'),
      family: 'fam-123',
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    await expect(refreshToken.validate()).resolves.toBeUndefined();
    expect(refreshToken.toJSON().tokenHash).toBeUndefined();

    const resetToken = new PasswordResetToken({
      user: oid(),
      tokenHash: hashToken('raw-reset-token'),
      expiresAt: new Date(Date.now() + 1_800_000),
    });
    await expect(resetToken.validate()).resolves.toBeUndefined();
    expect(resetToken.toJSON().tokenHash).toBeUndefined();
  });

  test('Notification validates enum type and required fields', async () => {
    const valid = new Notification({
      user: oid(),
      type: 'account',
      title: 'Account approved',
      message: 'You can now sign in to Capacity Connect.',
    });
    await expect(valid.validate()).resolves.toBeUndefined();
    expect(valid.readAt).toBeNull();

    const invalid = new Notification({
      user: oid(),
      type: 'unknown_type',
      title: 'Invalid',
      message: 'Bad enum',
    });
    await expect(invalid.validate()).rejects.toThrow();
  });
});

describe('M3 Phase 0 Auth Utilities, Middleware & Notification Stub', () => {
  afterEach(() => {
    setTokenBlacklistChecker(null);
  });

  test('hashPassword and verifyPassword round-trip accurately', async () => {
    const hash = await hashPassword('Str0ngPass!', 4);
    expect(hash).not.toBe('Str0ngPass!');
    await expect(verifyPassword('Str0ngPass!', hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPass!', hash)).resolves.toBe(false);
  });

  test('signAccessToken, verifyAccessToken, and generateOpaqueToken produce valid tokens', () => {
    const raw = generateOpaqueToken(16);
    expect(raw).toHaveLength(32);

    const { token, jti } = signAccessToken({
      id: 'user-1',
      role: 'trainer',
      status: 'approved',
    });
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe('user-1');
    expect(decoded.role).toBe('trainer');
    expect(decoded.status).toBe('approved');
    expect(decoded.jti).toBe(jti);
  });

  test('authenticate rejects missing, expired, blacklisted, and non-approved tokens', async () => {
    const callAuth = async authHeader => {
      const req = { headers: authHeader ? { authorization: authHeader } : {} };
      let nextErr;
      await authenticate(req, {}, err => {
        nextErr = err;
      });
      return { req, err: nextErr };
    };

    const missing = await callAuth();
    expect(missing.err.statusCode).toBe(401);
    expect(missing.err.code).toBe('UNAUTHENTICATED');

    const expiredJwt = jwt.sign(
      { sub: 'u1', role: 'trainee', status: 'approved', jti: 'j1' },
      process.env.JWT_ACCESS_SECRET || 'dev-only-access-secret-change-in-production',
      { expiresIn: -10 }
    );
    const expired = await callAuth(`Bearer ${expiredJwt}`);
    expect(expired.err.statusCode).toBe(401);
    expect(expired.err.code).toBe('TOKEN_EXPIRED');

    const { token: pendingToken } = signAccessToken({
      id: 'u2',
      role: 'trainee',
      status: 'pending',
    });
    const pending = await callAuth(`Bearer ${pendingToken}`);
    expect(pending.err.statusCode).toBe(403);
    expect(pending.err.code).toBe('ACCOUNT_PENDING');

    const { token: approvedToken, jti } = signAccessToken({
      id: 'u3',
      role: 'admin',
      status: 'approved',
    });
    setTokenBlacklistChecker(async tokenJti => tokenJti === jti);
    const revoked = await callAuth(`Bearer ${approvedToken}`);
    expect(revoked.err.statusCode).toBe(401);

    setTokenBlacklistChecker(null);
    const ok = await callAuth(`Bearer ${approvedToken}`);
    expect(ok.err).toBeUndefined();
    expect(ok.req.user).toEqual({
      id: 'u3',
      role: 'admin',
      status: 'approved',
      jti,
    });
  });

  test('authorize enforces role list and returns 403 FORBIDDEN on mismatch', () => {
    const guard = authorize('admin', 'trainer');

    let forbiddenErr;
    guard({ user: { id: 'u1', role: 'trainee' } }, {}, err => {
      forbiddenErr = err;
    });
    expect(forbiddenErr.statusCode).toBe(403);
    expect(forbiddenErr.code).toBe('FORBIDDEN');

    let allowedErr;
    guard({ user: { id: 'u2', role: 'trainer' } }, {}, err => {
      allowedErr = err;
    });
    expect(allowedErr).toBeUndefined();
  });

  test('notificationService.notify and notifyMany persist normalized payloads via Notification', async () => {
    const u1 = oid();
    const u2 = oid();
    const createSpy = jest
      .spyOn(Notification, 'create')
      .mockImplementation(async doc => ({ toJSON: () => ({ id: oid().toString(), ...doc }) }));
    const insertManySpy = jest
      .spyOn(Notification, 'insertMany')
      .mockImplementation(async docs =>
        docs.map(doc => ({ toJSON: () => ({ id: oid().toString(), ...doc }) }))
      );

    try {
      const single = await notificationService.notify(u1, {
        type: 'enrollment',
        title: 'Enrolled',
        message: 'Welcome to Data Analytics 101',
      });
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          user: u1,
          type: 'enrollment',
          title: 'Enrolled',
          message: 'Welcome to Data Analytics 101',
        })
      );
      expect(single.type).toBe('enrollment');

      const batch = await notificationService.notifyMany([u1, u1.toString(), u2], {
        type: 'system',
        title: 'Maintenance',
        message: 'Scheduled update',
      });
      expect(insertManySpy).toHaveBeenCalledTimes(1);
      expect(batch).toHaveLength(2);
      expect(batch[1].user).toBe(u2.toString());
    } finally {
      createSpy.mockRestore();
      insertManySpy.mockRestore();
    }
  });
});
