import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import app from '../src/app.js';
import { Subject } from '../src/modules/subjects/subject.model.js';
import { Course } from '../src/modules/courses/course.model.js';
import { Announcement } from '../src/modules/announcements/announcement.model.js';
import { LibraryItem } from '../src/modules/library/libraryItem.model.js';
import { Feedback } from '../src/modules/feedback/feedback.model.js';
import { AuditLog } from '../src/modules/audit/auditLog.model.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function extractApiDocOperations(markdown) {
  const ops = new Set(['GET /health', 'GET /ready']);
  for (const line of markdown.split('\n')) {
    const match = line.match(/^\|\s*([A-Z/]+)\s*\|\s*`([^`]+)`\s*\|/);
    if (!match) continue;
    const methods = match[1].split('/');
    const rawPath = match[2].split('?')[0];
    if (rawPath.includes('[/:itemId]')) {
      const base = rawPath.replace('[/:itemId]', '');
      for (const method of methods) {
        if (method === 'POST') {
          ops.add(`POST /api/v1${base}`.replace(/:[a-zA-Z0-9_]+/g, '{param}'));
        } else {
          ops.add(`${method} /api/v1${base}/{param}`.replace(/:[a-zA-Z0-9_]+/g, '{param}'));
        }
      }
    } else {
      for (const method of methods) {
        ops.add(`${method} /api/v1${rawPath}`.replace(/:[a-zA-Z0-9_]+/g, '{param}'));
      }
    }
  }
  return ops;
}

describe('Member 1 Phase 6 - OpenAPI 3.1 Spec, Indexes & Production Launch Readiness', () => {
  test('serves OpenAPI 3.1 spec from Zod schemas with 100% parity against docs/API.md', async () => {
    const [jsonRes, htmlRes] = await Promise.all([
      request(app).get('/api/v1/docs/openapi.json'),
      request(app).get('/api/v1/docs'),
    ]);

    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.openapi).toBe('3.1.0');
    expect(jsonRes.body.info?.title).toBe('Capacity Connect API');
    expect(jsonRes.body.components?.securitySchemes?.bearerAuth?.scheme).toBe('bearer');

    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers['content-type']).toMatch(/text\/html/);
    expect(htmlRes.text).toContain('/api/v1/docs/openapi.json');

    // Verify Zod schemas are converted into OpenAPI parameters and requestBody schemas
    const createCourseOp = jsonRes.body.paths?.['/api/v1/courses']?.post;
    expect(createCourseOp?.requestBody?.content?.['application/json']?.schema?.required).toEqual(
      expect.arrayContaining(['title', 'description', 'subject'])
    );
    expect(
      createCourseOp?.requestBody?.content?.['application/json']?.schema?.properties?.level?.enum
    ).toEqual(['beginner', 'intermediate', 'advanced']);

    const listCoursesParams = jsonRes.body.paths?.['/api/v1/courses']?.get?.parameters || [];
    expect(listCoursesParams.map(p => p.name)).toEqual(
      expect.arrayContaining(['page', 'limit', 'sort', 'status', 'isFeatured', 'q'])
    );

    const specOps = new Set();
    for (const [routePath, methods] of Object.entries(jsonRes.body.paths || {})) {
      for (const method of Object.keys(methods)) {
        specOps.add(`${method.toUpperCase()} ${routePath.replace(/\{[^}]+\}/g, '{param}')}`);
      }
    }

    const apiMd = fs.readFileSync(path.join(REPO_ROOT, 'docs/API.md'), 'utf8');
    const docOps = extractApiDocOperations(apiMd);

    const missingInSpec = [...docOps].filter(op => !specOps.has(op));
    const missingInDoc = [...specOps].filter(op => !docOps.has(op));

    expect(missingInSpec).toEqual([]);
    expect(missingInDoc).toEqual([]);
  });

  test('ensures Phase 6 compound & hot-path indexes are created cleanly on M1 collections', async () => {
    await Promise.all([
      Subject.syncIndexes(),
      Course.syncIndexes(),
      Announcement.syncIndexes(),
      LibraryItem.syncIndexes(),
      Feedback.syncIndexes(),
      AuditLog.syncIndexes(),
    ]);

    const [subjectIdx, courseIdx, announcementIdx, libraryIdx, feedbackIdx, auditIdx] =
      await Promise.all([
        Subject.collection.indexes(),
        Course.collection.indexes(),
        Announcement.collection.indexes(),
        LibraryItem.collection.indexes(),
        Feedback.collection.indexes(),
        AuditLog.collection.indexes(),
      ]);

    expect(subjectIdx.map(i => i.name)).toContain('isActive_1_name_1');
    expect(courseIdx.map(i => i.name)).toContain(
      'isDeleted_1_status_1_isFeatured_-1_enrolledCount_-1_createdAt_-1'
    );
    expect(announcementIdx.map(i => i.name)).toContain('isPublished_1_type_1_publishAt_-1');
    expect(libraryIdx.map(i => i.name)).toContain(
      'isDeleted_1_isHidden_1_isFeatured_-1_createdAt_-1'
    );
    expect(feedbackIdx.map(i => i.name)).toContain(
      'targetType_1_targetId_1_isHidden_1_createdAt_-1'
    );
    expect(auditIdx.map(i => i.name)).toContain('createdAt_-1');
  });

  test('production deployment, Nginx TLS, CI/CD, and 500-VU load test artifacts are present and valid', () => {
    const requiredFiles = [
      'docker-compose.prod.yml',
      'client/nginx.prod.conf',
      '.env.production.example',
      'scripts/deploy-prod.sh',
      '.github/workflows/deploy-production.yml',
      'loadtest/k6-500vu.js',
      'scripts/load-test.mjs',
    ];
    for (const rel of requiredFiles) {
      expect(fs.existsSync(path.join(REPO_ROOT, rel))).toBe(true);
    }

    const nginxProd = fs.readFileSync(path.join(REPO_ROOT, 'client/nginx.prod.conf'), 'utf8');
    expect(nginxProd).toContain('listen 443 ssl;');
    expect(nginxProd).toContain('Strict-Transport-Security');
    expect(nginxProd).toContain('TLSv1.2 TLSv1.3');

    const k6Script = fs.readFileSync(path.join(REPO_ROOT, 'loadtest/k6-500vu.js'), 'utf8');
    expect(k6Script).toContain('target: 500');
    expect(k6Script).toContain('p(95)<500');
  });
});
