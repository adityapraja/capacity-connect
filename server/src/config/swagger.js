import 'dotenv/config';
import swaggerJsdoc from 'swagger-jsdoc';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Capacity Connect API',
      version: '1.0.0',
      description: 'Capacity Connect REST API Documentation',
      contact: {
        name: 'Capacity Connect Team',
        email: 'support@capacity-connect.local',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: `http://localhost:${process.env.PORT || 5000}/api/v1`,
        description: 'Development server',
      },
      {
        url: 'https://api.capacity-connect.local/api/v1',
        description: 'Production server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'VALIDATION_ERROR' },
                message: { type: 'string', example: 'Request validation failed' },
                details: { type: 'array', items: { type: 'object' } },
                requestId: { type: 'string', example: 'req_abc123' },
              },
            },
          },
        },
        Success: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Success' },
            data: { type: 'object' },
          },
        },
        PaginatedResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Success' },
            data: { type: 'array', items: { type: 'object' } },
            meta: {
              type: 'object',
              properties: {
                page: { type: 'integer', example: 1 },
                limit: { type: 'integer', example: 20 },
                total: { type: 'integer', example: 100 },
                totalPages: { type: 'integer', example: 5 },
              },
            },
          },
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
    tags: [
      { name: 'Auth', description: 'Authentication endpoints' },
      { name: 'Subjects', description: 'Subject management' },
      { name: 'Courses', description: 'Course management' },
      { name: 'Enrollments', description: 'Enrollment management' },
      { name: 'Questionnaires', description: 'Questionnaire management' },
      { name: 'Questions', description: 'Question management' },
      { name: 'Attempts', description: 'Attempt management' },
      { name: 'Certificates', description: 'Certificate management' },
      { name: 'Trainer Monitoring', description: 'Trainer dashboard and monitoring' },
      { name: 'Feedback', description: 'Feedback and moderation' },
      { name: 'Library', description: 'Library items' },
      { name: 'Announcements', description: 'Announcements' },
      { name: 'Admin Users', description: 'Admin user management' },
      { name: 'Admin Analytics', description: 'Admin analytics and reports' },
      { name: 'Profiles', description: 'User profiles' },
      { name: 'Notifications', description: 'Notifications' },
      { name: 'Library', description: 'Library items' },
      { name: 'Competency', description: 'Competency management' },
      { name: 'Uploads', description: 'File uploads' },
      { name: 'Audit', description: 'Audit logs' },
      { name: 'Notifications', description: 'Notifications' },
      { name: 'Subjects', description: 'Subjects' },
    ],
  },
  apis: [
    join(dirname(__filename), '../modules/**/*.routes.js'),
    join(dirname(__filename), '../modules/**/*.controller.js'),
  ],
};

export const swaggerSpec = swaggerJsdoc(options);
export default swaggerSpec;
