import { certificateService } from './index.js';
import { questionnaireService } from '../questionnaires/index.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { withTransactionOrFallback } from '../../utils/withTransaction.js';

const runWithTx = withTransactionOrFallback;

/**
 * Certificate Controller
 * Handles certificate issuance, verification, download, and management
 */

export const certificateController = {
  /**
   * POST /api/v1/certificates/issue
   * Issue a certificate for a completed enrollment (auto-triggered or manual)
   */
  async issue(req, res, next) {
    try {
      const result = await runWithTx(async () => {
        const { enrollmentId } = req.body;
        if (!enrollmentId) {
          throw new Error('Enrollment ID is required');
        }
        return certificateService.issueCertificate(enrollmentId);
      });
      return ApiResponse.created(res, result, 'Certificate issued successfully');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/certificates/me
   * List current user's certificates
   */
  async listMine(req, res, next) {
    try {
      const { page, limit } = req.query;
      const result = await certificateService.listMyCertificates(req.user.id, {
        page: page ? parseInt(page) : 1,
        limit: limit ? parseInt(limit) : 20,
      });
      return ApiResponse.paginated(res, result.items, result.meta, 'Certificates retrieved');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/certificates (admin)
   * List all certificates with optional filters
   */
  async listAll(req, res, next) {
    try {
      const query = req.validated?.query ?? req.query;
      const result = await certificateService.listAllCertificates(query);
      return ApiResponse.paginated(res, result.items, result.meta, 'Certificates retrieved');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/certificates/:id
   * Get certificate details (trainee owns it, or trainer/admin)
   */
  async get(req, res, next) {
    try {
      const certificate = await certificateService.getCertificate(
        req.params.id,
        req.user.id,
        req.user.role
      );
      return ApiResponse.ok(res, certificate, 'Certificate retrieved');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/certificates/:id/download
   * Get signed download URL for certificate PDF
   */
  async download(req, res, next) {
    try {
      const { downloadUrl } = await certificateService.getDownloadUrl(
        req.params.id,
        req.user.id,
        req.user.role
      );
      return ApiResponse.ok(res, { downloadUrl }, 'Download URL generated');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/certificates/verify/:code
   * Public endpoint to verify a certificate by verification code
   */
  async verify(req, res, next) {
    try {
      const { code } = req.params;
      if (!code) {
        throw new Error('Verification code is required');
      }
      const result = await certificateService.verifyCertificate(code);
      return ApiResponse.ok(
        res,
        result,
        result.valid ? 'Certificate is valid' : 'Certificate is invalid'
      );
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/certificates/:id/revoke (admin only)
   * Revoke a certificate
   */
  async revoke(req, res, next) {
    try {
      const { reason } = req.body;
      if (!reason) {
        throw new Error('Revocation reason is required');
      }
      const certificate = await certificateService.revokeCertificate(
        req.params.id,
        reason,
        req.user.id
      );
      return ApiResponse.ok(res, certificate, 'Certificate revoked');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/certificates/questionnaires/:id/export
   * Export questionnaire results as CSV
   */
  async exportResults(req, res, next) {
    try {
      const csv = await certificateService.exportResultsCSV(req.params.id);
      const questionnaire = await questionnaireService.getById(
        req.params.id,
        req.user.id,
        req.user.role
      );
      const filename = `questionnaire-${questionnaire?.title?.replace(/[^a-z0-9]/gi, '-') || 'results'}-${Date.now()}.csv`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(csv);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/certificates/questionnaires/:id/import
   * Import questions from CSV for a questionnaire
   */
  async importQuestions(req, res, next) {
    try {
      const csvText = req.body.csv;
      if (!csvText || typeof csvText !== 'string') {
        throw new Error('CSV text is required in request body');
      }
      const result = await certificateService.importQuestionsFromCSV(req.params.id, csvText);
      return ApiResponse.ok(res, result, `Imported ${result.imported} questions`);
    } catch (err) {
      next(err);
    }
  },
};

export default certificateController;
