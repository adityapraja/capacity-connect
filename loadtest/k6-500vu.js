/* global __ENV, __VU */
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000';
const BEARER_TOKEN = __ENV.BEARER_TOKEN || '';

export const options = {
  stages: [
    { duration: '15s', target: 150 },
    { duration: '30s', target: 500 },
    { duration: '30s', target: 500 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const headers = {
    'X-Forwarded-For': `10.10.${Math.floor(__VU / 250)}.${(__VU % 250) + 1}`,
  };
  if (BEARER_TOKEN) {
    headers.Authorization = `Bearer ${BEARER_TOKEN}`;
  }

  const healthRes = http.get(`${BASE_URL}/health`, { headers });
  check(healthRes, { 'health status 200': r => r.status === 200 });

  const homeRes = http.get(`${BASE_URL}/api/v1/home`, { headers });
  check(homeRes, { 'home status 200': r => r.status === 200 });

  const announcementsRes = http.get(`${BASE_URL}/api/v1/announcements?page=1&limit=10`, {
    headers,
  });
  check(announcementsRes, { 'announcements status 200': r => r.status === 200 });

  const specRes = http.get(`${BASE_URL}/api/v1/docs/openapi.json`, { headers });
  check(specRes, { 'openapi status 200': r => r.status === 200 });

  if (BEARER_TOKEN) {
    const coursesRes = http.get(`${BASE_URL}/api/v1/courses?page=1&limit=20`, { headers });
    check(coursesRes, { 'courses status 200': r => r.status === 200 });
  }

  sleep(0.2);
}
