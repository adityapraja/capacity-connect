import express from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { certificateController } from './certificate.controller.js';
import {
  issueCertificateSchema,
  certificateParamsSchema,
  verifyCertificateSchema,
  revokeCertificateSchema,
  listMineQuerySchema,
  listAllCertificatesQuerySchema,
  questionnaireParamsSchema,
  importQuestionsSchema,
} from './certificate.validation.js';

const router = express.Router();

// Rate limiter for public certificate verification (10 requests per minute per IP)
const verifyRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.ip,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many verification attempts. Please try again later.',
    },
  },
});

/**
 * @swagger
 * tags:
 *   name: Certificates
 *   description: Certificate management endpoints
 */

/**
 * @swagger
 * /api/v1/certificates/me:
 *   get:
 *     summary: List current user's certificates
 *     tags: [Certificates]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *     responses:
 *       200:
 *         description: Certificates retrieved
 */
router.get(
  '/certificates',
  authenticate,
  authorize('admin'),
  validate(listAllCertificatesQuerySchema),
  certificateController.listAll
);

router.get(
  '/certificates/me',
  authenticate,
  authorize('trainee'),
  validate(listMineQuerySchema),
  certificateController.listMine
);

/**
 * @swagger
 * /api/v1/certificates/{id}:
 *   get:
 *     summary: Get certificate details
 *     tags: [Certificates]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Certificate ID
 *     responses:
 *       200:
 *         description: Certificate retrieved
 */
router.get(
  '/certificates/:id',
  authenticate,
  authorize('trainee', 'trainer', 'admin'),
  validate(certificateParamsSchema),
  certificateController.get
);

/**
 * @swagger
 * /api/v1/certificates/{id}/download:
 *   get:
 *     summary: Get signed download URL for certificate PDF
 *     tags: [Certificates]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Certificate ID
 *     responses:
 *       200:
 *         description: Download URL generated
 */
router.get(
  '/certificates/:id/download',
  authenticate,
  authorize('trainee', 'trainer', 'admin'),
  validate(certificateParamsSchema),
  certificateController.download
);

/**
 * @swagger
 * /api/v1/certificates/verify/{code}:
 *   get:
 *     summary: Verify a certificate by verification code (public)
 *     tags: [Certificates]
 *     parameters:
 *       - in: path
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: Verification code
 *     responses:
 *       200:
 *         description: Verification result
 */
router.get(
  '/certificates/verify/:code',
  verifyRateLimiter,
  validate(verifyCertificateSchema),
  certificateController.verify
);

/**
 * @swagger
 * /api/v1/certificates/issue:
 *   post:
 *     summary: Issue a certificate for a completed enrollment (admin/trainer)
 *     tags: [Certificates]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - enrollmentId
 *             properties:
 *               enrollmentId:
 *                 type: string
 *                 description: Enrollment ID
 *     responses:
 *       201:
 *         description: Certificate issued
 */
router.post(
  '/certificates/issue',
  authenticate,
  authorize('admin', 'trainer'),
  validate(issueCertificateSchema),
  certificateController.issue
);

/**
 * @swagger
 * /api/v1/certificates/{id}/revoke:
 *   post:
 *     summary: Revoke a certificate (admin only)
 *     tags: [Certificates]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Certificate ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - reason
 *             properties:
 *               reason:
 *                 type: string
 *                 description: Revocation reason
 *     responses:
 *       200:
 *         description: Certificate revoked
 */
router.post(
  '/certificates/:id/revoke',
  authenticate,
  authorize('admin'),
  validate(revokeCertificateSchema),
  certificateController.revoke
);

/**
 * @swagger
 * /api/v1/certificates/questionnaires/{id}/export:
 *   get:
 *     summary: Export questionnaire results as CSV
 *     tags: [Certificates]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Questionnaire ID
 *     responses:
 *       200:
 *         description: CSV file downloaded
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 */
router.get(
  '/certificates/questionnaires/:id/export',
  authenticate,
  authorize('trainer', 'admin'),
  validate(questionnaireParamsSchema),
  certificateController.exportResults
);

/**
 * @swagger
 * /api/v1/certificates/questionnaires/{id}/import:
 *   post:
 *     summary: Import questions from CSV for a questionnaire
 *     tags: [Certificates]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Questionnaire ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - csv
 *             properties:
 *               csv:
 *                 type: string
 *                 description: CSV text content
 *     responses:
 *       200:
 *         description: Questions imported
 */
router.post(
  '/certificates/questionnaires/:id/import',
  authenticate,
  authorize('trainer', 'admin'),
  validate(importQuestionsSchema),
  certificateController.importQuestions
);

export default router;
