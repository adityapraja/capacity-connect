import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { hashPassword } from '../src/modules/auth/index.js';

function parseCookies(setCookieHeader = []) {
  return Object.fromEntries(
    setCookieHeader.map(raw => {
      const [pair, ...attrs] = raw.split('; ');
      const eqIdx = pair.indexOf('=');
      const name = pair.slice(0, eqIdx);
      const value = pair.slice(eqIdx + 1);
      return [name, { value, attrs, raw }];
    })
  );
}

describe('Next.js Migration Backend 3.4 - Hint Cookies & CORS', () => {
  test('login and refresh set non-httpOnly cc_auth/cc_role hint cookies; logout and failed refresh clear them', async () => {
    const passwordHash = await hashPassword('Password1!', 4);
    await User.create({
      name: 'Hint Cookie Trainer',
      email: 'hint-trainer@org.in',
      passwordHash,
      role: 'trainer',
      status: 'approved',
    });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'http://localhost:3000')
      .send({ email: 'hint-trainer@org.in', password: 'Password1!' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(loginRes.headers['access-control-allow-credentials']).toBe('true');

    const loginCookies = parseCookies(loginRes.headers['set-cookie']);
    expect(loginCookies.cc_auth?.value).toBe('1');
    expect(loginCookies.cc_role?.value).toBe('trainer');
    expect(loginCookies.cc_auth?.attrs).not.toContain('HttpOnly');
    expect(loginCookies.cc_role?.attrs).not.toContain('HttpOnly');
    expect(loginCookies.cc_auth?.attrs).toContain('Path=/');

    const cookieHeader = [
      `refreshToken=${loginCookies.refreshToken.value}`,
      `cc_csrf=${loginCookies.cc_csrf.value}`,
    ];

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', loginCookies.cc_csrf.value);

    expect(refreshRes.status).toBe(200);
    const refreshCookies = parseCookies(refreshRes.headers['set-cookie']);
    expect(refreshCookies.cc_auth?.value).toBe('1');
    expect(refreshCookies.cc_role?.value).toBe('trainer');

    const failedRefreshRes = await request(app).post('/api/v1/auth/refresh');
    expect(failedRefreshRes.status).toBe(403);
    const failedCookies = parseCookies(failedRefreshRes.headers['set-cookie']);
    expect(failedCookies.cc_auth?.value).toBe('');
    expect(failedCookies.cc_role?.value).toBe('');

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${refreshRes.body.data.accessToken}`)
      .set('Cookie', [`refreshToken=${refreshCookies.refreshToken.value}`]);

    expect(logoutRes.status).toBe(200);
    const logoutCookies = parseCookies(logoutRes.headers['set-cookie']);
    expect(logoutCookies.cc_auth?.value).toBe('');
    expect(logoutCookies.cc_role?.value).toBe('');
  });
});
