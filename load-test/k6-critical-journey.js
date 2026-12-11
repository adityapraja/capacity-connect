import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';

export const options = {
  stages: [
    { duration: '2m', target: 50 },   // Ramp up to 50 users
    { duration: '5m', target: 100 },  // Ramp up to 100 users
    { duration: '10m', target: 500 }, // Ramp up to 500 users (target)
    { duration: '10m', target: 500 }, // Stay at 500 users
    { duration: '2m', target: 0 },    // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95th percentile < 500ms
    http_req_failed: ['rate<0.01'],   // Error rate < 1%
    http_req_duration: ['p(99)<1000'], // 99th percentile < 1s
  }
}
const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000';
const CLIENT_URL = __ENV.CLIENT_URL || 'http://localhost:3000';

const users = new SharedArray('users', function() {
  const data = [];
  for (let i = 1; i <= 500; i++) {
    data.push({
      email: `loadtest${i}@example.com`,
      password: 'Password1!',
      name: `Load Test User ${i}`
    });
  }
  return data;
});

function getCsrfToken(response) {
  const cookies = response.headers['Set-Cookie'];
  if (!cookies) return null;
  const match = cookies.match(/csrf_token=([^;]+)/);
  return match ? match[1] : null;
}

export default function () {
  const user = users[__ITER % users.length];
  const jar = http.cookieJar();

  // 1. Register (or login if already registered)
  let registerRes = http.post(`${BASE_URL}/api/v1/auth/register`, JSON.stringify({
    name: user.name,
    email: user.email,
    password: user.password,
    requestedRole: 'trainee',
    organization: 'Load Test Org'
  }), {
    headers: { 'Content-Type': 'application/json' },
    jar: jar
  });

  let accessToken = '';
  if (registerRes.status === 201) {
    // Already registered, try login
    const loginRes = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({
      email: user.email,
      password: user.password
    }), {
      headers: { 'Content-Type': 'application/json' },
      jar: jar
    });
    check(loginRes, { 'login successful': (r) => r.status === 200 });
    if (loginRes.status === 200) {
      accessToken = loginRes.json('data.accessToken');
    }
  } else if (registerRes.status === 400 && registerRes.body.includes('ALREADY_EXISTS')) {
    // User exists, try login
    const loginRes = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({
      email: user.email,
      password: user.password
    }), {
      headers: { 'Content-Type': 'application/json' },
      jar: jar
    });
    check(loginRes, { 'login successful': (r) => r.status === 200 });
    if (loginRes.status === 200) {
      accessToken = loginRes.json('data.accessToken');
    }
  } else if (registerRes.status === 201) {
    // Registration successful, need approval - simulate admin approval
    // In real scenario, admin would approve. For load test, we'll skip.
    return;
  }

  if (!accessToken) {
    return; // Skip if couldn't authenticate
  }

  const authHeaders = {
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json'
  };

  // 2. Browse course catalog
  const catalogRes = http.get(`${BASE_URL}/api/v1/courses`, { headers: authHeaders });
  check(catalogRes, { 'catalog loaded': (r) => r.status === 200 });
  sleep(1);

  // 3. Enroll in a course (if available)
  const courses = catalogRes.json('data.items');
  if (courses && courses.length > 0) {
    const courseId = courses[0].id;
    const enrollRes = http.post(`${BASE_URL}/api/v1/courses/${courseId}/enrollments`, null, { headers: authHeaders });
    check(enrollRes, { 'enrollment successful': (r) => r.status === 201 || r.status === 400 });
    sleep(1);

    // 4. Browse assessments
    const assessmentsRes = http.get(`${BASE_URL}/api/v1/questionnaires?course=${courseId}`, { headers: authHeaders });
    check(assessmentsRes, { 'assessments loaded': (r) => r.status === 200 });
    sleep(1);

    // 5. Start an assessment attempt
    const assessments = assessmentsRes.json('data.items');
    if (assessments && assessments.length > 0) {
      const qnrId = assessments[0].id;
      const startRes = http.post(`${BASE_URL}/api/v1/questionnaires/${qnrId}/attempts`, null, { headers: authHeaders });
      check(startRes, { 'attempt started': (r) => r.status === 201 });

      if (startRes.status === 201) {
        const attemptId = startRes.json('data.attempt._id');
        const questions = startRes.json('data.attempt.questions');

        // 6. Answer questions
        if (questions && questions.length > 0) {
          const answers = questions.map(q => ({
            question: q._id,
            selectedOptionIds: [q.options[0].id] // Pick first option
          }));

          const autosaveRes = http.patch(`${BASE_URL}/api/v1/attempts/${attemptId}/answers`, JSON.stringify({ answers }), {
            headers: { ...authHeaders, 'Content-Type': 'application/json' }
          });
          check(autosaveRes, { 'autosave successful': (r) => r.status === 200 });
          sleep(1);

          // 7. Submit attempt
          const submitRes = http.post(`${BASE_URL}/api/v1/attempts/${attemptId}/submit`, null, { headers: authHeaders });
          check(submitRes, { 'attempt submitted': (r) => r.status === 200 });
        }
      }
    }
    sleep(1);
  }

  // 7. View certificates
  const certsRes = http.get(`${BASE_URL}/api/v1/certificates/me`, { headers: authHeaders });
  check(certsRes, { 'certificates loaded': (r) => r.status === 200 });
  sleep(1);

  // 8. View profile
  const profileRes = http.get(`${BASE_URL}/api/v1/profiles/me`, { headers: authHeaders });
  check(profileRes, { 'profile loaded': (r) => r.status === 200 });
  sleep(1);

  sleep(2); // Think time between iterations
}

export function handleSummary(data) {
  return {
    'stdout': textSummary(data, { indent: ' ', enableColors: true }),
    'summary.json': JSON.stringify(data),
  };
}