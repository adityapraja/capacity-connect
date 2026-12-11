import PDFDocument from 'pdfkit';
import crypto from 'node:crypto';
import { Certificate } from './certificate.model.js';
import { Course } from '../courses/index.js';
import { Enrollment } from '../enrollments/index.js';
import { Attempt } from '../attempts/index.js';
import { Questionnaire } from '../questionnaires/index.js';
import { Question } from '../questions/index.js';
import { uploadService } from '../uploads/index.js';
import { notificationService } from '../notifications/index.js';
import { questionnaireService } from '../questionnaires/index.js';
import { auditService } from '../../modules/audit/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { env } from '../../config/env.js';
import { getNextSequence } from '../counters/index.js';

/**
 * Certificate Service
 * Handles certificate issuance, PDF generation, verification, and notifications
 */

export const certificateService = {
  /**
   * Check if a trainee is eligible for a certificate for a course
   * Criteria: enrollment completed, all questionnaires passed with minimum score
   */
  async checkEligibility(traineeId, courseId) {
    const enrollment = await Enrollment.findOne({
      trainee: traineeId,
      course: courseId,
      isDeleted: false,
      status: 'completed',
    }).lean();

    if (!enrollment) {
      return { eligible: false, reason: 'Enrollment not completed' };
    }

    const course = await Course.findById(courseId).lean();
    if (!course) {
      return { eligible: false, reason: 'Course not found' };
    }

    // Check if all published questionnaires are passed
    const questionnaires = await Questionnaire.find({
      course: courseId,
      status: { $in: ['published', 'closed'] },
    }).lean();

    if (questionnaires.length === 0) {
      return { eligible: false, reason: 'No assessments in this course' };
    }

    const questionnaireIds = questionnaires.map(q => q._id);

    const attempts = await Attempt.find({
      questionnaire: { $in: questionnaireIds },
      trainee: traineeId,
      status: { $in: ['submitted', 'auto_submitted'] },
    }).lean();

    // Check if trainee has attempted all questionnaires
    const attemptedQuestionnaireIds = new Set(attempts.map(a => a.questionnaire.toString()));
    const missingQuestionnaires = questionnaireIds.filter(
      id => !attemptedQuestionnaireIds.has(id.toString())
    );

    if (missingQuestionnaires.length > 0) {
      return {
        eligible: false,
        reason: `Missing ${missingQuestionnaires.length} assessment(s)`,
      };
    }

    // Best passed attempt per questionnaire (supports maxAttempts > 1)
    const bestScoreByQnr = new Map();
    for (const attempt of attempts) {
      if (attempt.passed !== true) continue;
      const qId = attempt.questionnaire.toString();
      const prev = bestScoreByQnr.get(qId);
      const pct = attempt.percentage || 0;
      if (prev === undefined || pct > prev) {
        bestScoreByQnr.set(qId, pct);
      }
    }

    if (bestScoreByQnr.size !== questionnaires.length) {
      return { eligible: false, reason: 'Not all assessments passed' };
    }

    // Check if average score meets course pass percentage
    const scores = [...bestScoreByQnr.values()];
    const avgScore = scores.reduce((sum, s) => sum + s, 0) / scores.length;
    if (avgScore < course.passPercentage) {
      return {
        eligible: false,
        reason: `Average score ${avgScore.toFixed(1)}% below required ${course.passPercentage}%`,
      };
    }

    // Check if certificate already issued
    const existingCert = await Certificate.findOne({ enrollment: enrollment._id }).lean();
    if (existingCert) {
      return { eligible: false, reason: 'Certificate already issued', certificate: existingCert };
    }

    return { eligible: true, enrollment, avgScore };
  },

  /**
   * Generate a unique certificate number
   * Format: CERT-{YYYY}-{6-digit sequence}
   */
  async generateCertificateNumber() {
    const year = new Date().getFullYear();
    const seq = await getNextSequence(`certificate-${year}`);
    return `CERT-${year}-${String(seq).padStart(6, '0')}`;
  },

  /**
   * Generate a unique verification code
   * Format: 12-character alphanumeric
   */
  generateVerificationCode() {
    return crypto.randomBytes(6).toString('hex').toUpperCase();
  },

  /**
   * Generate PDF certificate using PDFKit
   */
  async generatePDF(certificate, trainee, course) {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          layout: 'landscape',
          size: 'A4',
          margins: { top: 50, bottom: 50, left: 72, right: 72 },
        });

        const chunks = [];
        doc.on('data', chunk => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        // Background/border
        doc
          .lineWidth(4)
          .rect(36, 36, doc.page.width - 72, doc.page.height - 72)
          .stroke('#1e3a8a');

        // Header
        doc
          .fontSize(14)
          .fillColor('#6b7280')
          .text('CERTIFICATE OF COMPLETION', 0, 80, { align: 'center', width: doc.page.width });

        // Title
        doc
          .moveDown(0.5)
          .fontSize(36)
          .fillColor('#1e3a8a')
          .font('Helvetica-Bold')
          .text('Certificate of Completion', 0, 120, { align: 'center', width: doc.page.width });

        // Subtitle
        doc
          .moveDown(0.5)
          .fontSize(18)
          .fillColor('#374151')
          .font('Helvetica')
          .text('This certifies that', 0, 200, { align: 'center', width: doc.page.width });

        // Trainee name
        doc
          .moveDown(0.5)
          .fontSize(28)
          .fillColor('#111827')
          .font('Helvetica-Bold')
          .text(trainee.name, 0, 240, { align: 'center', width: doc.page.width });

        // Course text
        doc
          .moveDown(0.5)
          .fontSize(18)
          .fillColor('#374151')
          .font('Helvetica')
          .text('has successfully completed the course', 0, 290, {
            align: 'center',
            width: doc.page.width,
          });

        // Course title
        doc
          .moveDown(0.5)
          .fontSize(24)
          .fillColor('#1e3a8a')
          .font('Helvetica-Bold')
          .text(course.title, 0, 330, { align: 'center', width: doc.page.width });

        // Details section
        const detailsY = 390;
        doc.moveDown(2).fontSize(12).fillColor('#6b7280').font('Helvetica');

        // Certificate number and verification code
        doc.text(`Certificate No: ${certificate.certificateNo}`, 0, detailsY, {
          align: 'center',
          width: doc.page.width,
        });
        doc
          .moveDown(0.3)
          .text(`Verification Code: ${certificate.verificationCode}`, 0, detailsY + 20, {
            align: 'center',
            width: doc.page.width,
          });
        doc
          .moveDown(0.3)
          .text(
            `Issued: ${certificate.issuedAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`,
            0,
            detailsY + 40,
            { align: 'center', width: doc.page.width }
          );
        doc
          .moveDown(0.3)
          .text(
            `Score: ${certificate.scorePercent ? certificate.scorePercent.toFixed(1) + '%' : 'N/A'}`,
            0,
            detailsY + 60,
            { align: 'center', width: doc.page.width }
          );

        // Verification URL
        const verifyUrl = `${process.env.CLIENT_URL || env.CLIENT_URL}/certificates/verify/${certificate.verificationCode}`;
        doc
          .moveDown(1)
          .fontSize(10)
          .fillColor('#6b7280')
          .font('Helvetica-Oblique')
          .text(`Verify at: ${verifyUrl}`, 0, detailsY + 100, {
            align: 'center',
            width: doc.page.width,
          });

        // Signature line
        doc
          .moveDown(2)
          .fontSize(12)
          .fillColor('#6b7280')
          .font('Helvetica')
          .text('Authorized Signature', 0, doc.page.height - 120, {
            align: 'center',
            width: doc.page.width,
          });

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  },

  /**
   * Upload PDF to Cloudinary and return delivery URL
   */
  async uploadPDF(pdfBuffer, certificateNo) {
    const uploaded = await uploadService.uploadBuffer({
      buffer: pdfBuffer,
      fileName: `${certificateNo}.pdf`,
      mimeType: 'application/pdf',
      purpose: 'certificate',
    });

    return { key: uploaded.fileKey, downloadUrl: uploaded.url };
  },

  /**
   * Issue a certificate for a completed enrollment
   */
  async issueCertificate(enrollmentId) {
    const enrollment = await Enrollment.findById(enrollmentId)
      .populate('trainee', 'name email')
      .populate('course', 'title passPercentage')
      .lean();

    if (!enrollment) {
      throw ApiError.notFound('Enrollment not found');
    }

    if (enrollment.status !== 'completed') {
      throw ApiError.badRequest('Enrollment is not completed');
    }

    // Check eligibility
    const eligibility = await this.checkEligibility(enrollment.trainee._id, enrollment.course._id);
    if (!eligibility.eligible) {
      throw ApiError.badRequest(`Not eligible for certificate: ${eligibility.reason}`);
    }

    const trainee = enrollment.trainee;
    const course = enrollment.course;

    // Generate certificate details
    const certificateNo = await this.generateCertificateNumber();
    const verificationCode = this.generateVerificationCode();

    // Calculate average score from attempts
    const avgScore = eligibility.avgScore;

    // Create certificate record
    const certificate = await Certificate.create({
      enrollment: enrollment._id,
      trainee: trainee._id,
      course: course._id,
      certificateNo,
      verificationCode,
      issuedAt: new Date(),
      scorePercent: Math.round(avgScore * 10) / 10,
    });

    // Generate PDF
    const pdfBuffer = await this.generatePDF(certificate, trainee, course);

    // Upload PDF to Cloudinary
    const { key, downloadUrl } = await this.uploadPDF(pdfBuffer, certificate.certificateNo);

    // Update certificate with PDF info
    certificate.pdf = { url: downloadUrl, key };
    await certificate.save();

    // Audit log
    await auditService.log({
      actor: trainee._id,
      action: 'certificate_issued',
      entityType: 'certificate',
      entityId: certificate._id,
      meta: {
        certificateNo,
        courseId: String(course._id),
        scorePercent: certificate.scorePercent,
      },
    });

    // Send notification
    await notificationService.notify(trainee._id, {
      type: 'certificate',
      title: 'Certificate Earned!',
      message: `Congratulations! You've earned a certificate for "${course.title}".`,
      link: `/trainee/certificates/${certificate._id}`,
      meta: {
        certificateId: String(certificate._id),
        certificateNo: certificate.certificateNo,
        courseId: String(course._id),
      },
    });

    return certificate.toJSON();
  },

  /**
   * Get certificate by ID
   */
  async getCertificate(certificateId, userId, userRole) {
    const certificate = await Certificate.findById(certificateId)
      .populate('trainee', 'name email')
      .populate('course', 'title')
      .lean();

    if (!certificate) {
      throw ApiError.notFound('Certificate not found');
    }

    // Authorization: trainee can only view their own, trainers/admins can view all
    if (userRole === 'trainee' && certificate.trainee._id.toString() !== String(userId)) {
      throw ApiError.forbidden('Not your certificate');
    }

    return certificate;
  },

  /**
   * List trainee's certificates
   */
  async listMyCertificates(traineeId, { page = 1, limit = 20 } = {}) {
    const filter = { trainee: traineeId, revokedAt: null };

    const [items, total] = await Promise.all([
      Certificate.find(filter)
        .populate('course', 'title thumbnailUrl')
        .sort({ issuedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Certificate.countDocuments(filter),
    ]);

    return {
      items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  /**
   * List all issued certificates (admin)
   */
  async listAllCertificates({ page = 1, limit = 20, course, trainee, revoked } = {}) {
    const filter = {};
    if (course) filter.course = course;
    if (trainee) filter.trainee = trainee;
    if (revoked === 'true') filter.revokedAt = { $ne: null };
    if (revoked === 'false') filter.revokedAt = null;

    const [items, total] = await Promise.all([
      Certificate.find(filter)
        .populate('trainee', 'name email')
        .populate('course', 'title slug')
        .sort({ issuedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Certificate.countDocuments(filter),
    ]);

    return {
      items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  /**
   * Verify certificate by verification code (public endpoint)
   */
  async verifyCertificate(verificationCode) {
    const certificate = await Certificate.findOne({
      verificationCode: verificationCode.toUpperCase(),
      revokedAt: null,
    })
      .populate('trainee', 'name')
      .populate('course', 'title')
      .lean();

    if (!certificate) {
      return { valid: false, reason: 'Certificate not found or revoked' };
    }

    return {
      valid: true,
      certificate: {
        certificateNo: certificate.certificateNo,
        verificationCode: certificate.verificationCode,
        traineeName: certificate.trainee.name,
        courseTitle: certificate.course.title,
        issuedAt: certificate.issuedAt,
        scorePercent: certificate.scorePercent,
      },
    };
  },

  /**
   * Get signed download URL for certificate PDF
   */
  async getDownloadUrl(certificateId, userId, userRole) {
    const certificate = await this.getCertificate(certificateId, userId, userRole);

    if (!certificate.pdf?.key) {
      throw ApiError.notFound('Certificate PDF not available');
    }

    const download = await uploadService.getSignedDownloadUrl(
      certificate.pdf.key,
      3600 // 1 hour
    );

    return { downloadUrl: download.url };
  },

  /**
   * Revoke a certificate (admin only)
   */
  async revokeCertificate(certificateId, reason, adminId) {
    const certificate = await Certificate.findById(certificateId);
    if (!certificate) {
      throw ApiError.notFound('Certificate not found');
    }

    const now = new Date();
    certificate.revokedAt = now;
    certificate.revokeReason = reason;
    certificate.revokedBy = adminId;
    certificate.revocationHistory.push({
      revokedAt: now,
      revokeReason: reason,
      revokedBy: adminId,
    });
    await certificate.save();

    // Audit log
    await auditService.log({
      actor: adminId,
      action: 'certificate_revoked',
      entityType: 'certificate',
      entityId: certificate._id,
      meta: {
        certificateNo: certificate.certificateNo,
        reason,
        revokedBy: adminId,
      },
    });

    // Notify trainee
    await notificationService.notify(certificate.trainee, {
      type: 'certificate',
      title: 'Certificate Revoked',
      message: `Your certificate ${certificate.certificateNo} has been revoked. Reason: ${reason}`,
      meta: { certificateId: String(certificate._id), reason },
    });

    return certificate.toJSON();
  },

  /**
   * Export results as CSV for a questionnaire
   */
  async exportResultsCSV(questionnaireId) {
    const questionnaire = await Questionnaire.findById(questionnaireId).lean();
    if (!questionnaire) {
      throw ApiError.notFound('Questionnaire not found');
    }

    const attempts = await Attempt.find({
      questionnaire: questionnaireId,
      status: { $in: ['submitted', 'auto_submitted'] },
    })
      .populate('trainee', 'name email')
      .lean();

    const questions = await Question.find({ questionnaire: questionnaireId })
      .sort({ order: 1 })
      .lean();

    // Build CSV rows
    const rows = [];

    // Header row
    const headers = [
      'Trainee Name',
      'Trainee Email',
      'Status',
      'Score',
      'Percentage',
      'Passed',
      'Submitted At',
    ];
    questions.forEach(q =>
      headers.push(`Q${q.order}: ${this.escapeCsv(q.text.substring(0, 100))}`)
    );
    rows.push(headers.join(','));

    // Data rows
    for (const attempt of attempts) {
      const row = [
        this.escapeCsv(attempt.trainee?.name || ''),
        this.escapeCsv(attempt.trainee?.email || ''),
        attempt.status,
        attempt.score,
        attempt.percentage,
        attempt.passed ? 'Pass' : 'Fail',
        attempt.submittedAt ? attempt.submittedAt.toISOString() : '',
      ];

      // Add question scores
      for (const question of questions) {
        const answer = attempt.answers.find(a => a.question.toString() === question._id.toString());
        if (!answer) {
          row.push('Not Answered');
        } else if (answer.isCorrect) {
          row.push('Correct');
        } else {
          row.push('Incorrect');
        }
      }

      rows.push(row.join(','));
    }

    return rows.join('\n');
  },

  /**
   * Escape CSV values to prevent formula injection
   */
  escapeCsv(value) {
    if (value === null || value === undefined) return '';
    const str = String(value);
    // Prevent formula injection: prefix with ' if starts with =, +, -, @
    if (/^[\s=+\-@]/.test(str) || str.includes('\n') || str.includes('\r') || str.includes(',')) {
      return `'${str.replace(/'/g, "''")}`;
    }
    // Escape quotes and wrap in quotes if contains comma, newline, or quote
    if (str.includes(',') || str.includes('\n') || str.includes('\r') || str.includes('"')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  },

  /**
   * Import questions from CSV for a questionnaire
   * Expected CSV columns: order, text, marks, negativeMarks, optionA, optionB, optionC, optionD, optionE, optionF, correctOptions
   */
  async importQuestionsFromCSV(questionnaireId, csvText) {
    const lines = csvText.trim().split('\n');
    if (lines.length < 2) {
      throw ApiError.badRequest('CSV must have at least header and one data row');
    }

    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const requiredHeaders = ['order', 'text', 'correctoptions'];
    for (const req of requiredHeaders) {
      if (!headers.includes(req)) {
        throw ApiError.badRequest(`Missing required column: ${req}`);
      }
    }

    const questionnaire = await Questionnaire.findById(questionnaireId);
    if (!questionnaire) {
      throw ApiError.notFound('Questionnaire not found');
    }

    const questions = [];
    const errors = [];
    const seenOrders = new Set();
    const seenTexts = new Set();

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const values = this.parseCSVLine(line);
      if (values.length < headers.length) {
        // Pad with empty strings
        values.push(...Array(headers.length - values.length).fill(''));
      }

      const row = {};
      headers.forEach((header, idx) => {
        row[header] = values[idx] || '';
      });

      try {
        const question = this.parseQuestionRow(row, i);

        // Check for duplicate order within CSV
        if (seenOrders.has(question.order)) {
          errors.push({ row: i + 1, error: `Duplicate order number: ${question.order}` });
        } else {
          seenOrders.add(question.order);
        }

        // Check for duplicate question text within CSV
        const textKey = question.text.toLowerCase().trim();
        if (seenTexts.has(textKey)) {
          errors.push({
            row: i + 1,
            error: `Duplicate question text: ${question.text.substring(0, 50)}...`,
          });
        } else {
          seenTexts.add(textKey);
        }

        questions.push(question);
      } catch (err) {
        errors.push({ row: i + 1, error: err.message });
      }
    }

    if (questions.length === 0 && errors.length === 0) {
      throw ApiError.badRequest('No valid questions found in CSV');
    }

    // Check for duplicates against existing questions in questionnaire
    const existingQuestions = await Question.find({ questionnaire: questionnaireId }).lean();
    const existingOrders = new Set(existingQuestions.map(q => q.order));
    const existingTexts = new Set(existingQuestions.map(q => q.text.toLowerCase().trim()));

    const finalQuestions = [];
    for (const question of questions) {
      if (existingOrders.has(question.order)) {
        errors.push({ row: -1, error: `Order ${question.order} already exists in questionnaire` });
      } else if (existingTexts.has(question.text.toLowerCase().trim())) {
        errors.push({
          row: -1,
          error: `Question text "${question.text.substring(0, 50)}..." already exists in questionnaire`,
        });
      } else {
        finalQuestions.push(question);
        existingOrders.add(question.order);
        existingTexts.add(question.text.toLowerCase().trim());
      }
    }

    if (finalQuestions.length === 0 && errors.length === 0) {
      throw ApiError.badRequest('No valid questions found in CSV');
    }

    // Insert valid questions
    const inserted = await Question.insertMany(
      finalQuestions.map((q, idx) => ({
        ...q,
        questionnaire: questionnaireId,
        order: q.order || idx + 1,
      }))
    );

    // Recompute questionnaire totals
    await questionnaireService.recomputeTotals(questionnaireId);

    return {
      imported: inserted.length,
      errors,
      questions: inserted.map(q => ({ id: q._id, order: q.order, text: q.text })),
    };
  },

  /**
   * Parse a CSV line respecting quoted fields
   */
  parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          // Escaped quote
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  },

  /**
   * Parse a single question row from CSV
   */
  parseQuestionRow(row, rowNum) {
    const order = parseInt(row.order, 10);
    if (isNaN(order) || order < 1) {
      throw new Error(`Row ${rowNum}: Invalid order number`);
    }

    const text = row.text?.trim();
    if (!text) {
      throw new Error(`Row ${rowNum}: Question text is required`);
    }

    const marks = parseFloat(row.marks) || 1;
    if (marks < 0 || marks > 100) {
      throw new Error(`Row ${rowNum}: Marks must be between 0 and 100`);
    }
    const negativeMarks = parseFloat(row.negativemarks) || 0;
    if (negativeMarks < 0 || negativeMarks > marks) {
      throw new Error(`Row ${rowNum}: Negative marks must be between 0 and marks value`);
    }

    // Collect options
    const options = [];
    const optionKeys = ['optiona', 'optionb', 'optionc', 'optiond', 'optione', 'optionf'];
    const optionLetters = ['a', 'b', 'c', 'd', 'e', 'f'];

    for (let i = 0; i < optionKeys.length; i++) {
      const optText = row[optionKeys[i]]?.trim();
      if (optText) {
        options.push({ id: optionLetters[i], text: optText });
      }
    }

    if (options.length < 2) {
      throw new Error(`Row ${rowNum}: At least 2 options required`);
    }
    if (options.length > 6) {
      throw new Error(`Row ${rowNum}: Maximum 6 options allowed`);
    }

    // Check for duplicate option texts
    const optionTexts = options.map(o => o.text.toLowerCase());
    if (new Set(optionTexts).size !== optionTexts.length) {
      throw new Error(`Row ${rowNum}: Duplicate option texts are not allowed`);
    }

    // Parse correct options
    const correctStr = row.correctoptions?.trim().toLowerCase();
    if (!correctStr) {
      throw new Error(`Row ${rowNum}: Correct options required`);
    }

    const correctOptionIds = correctStr
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    if (correctOptionIds.length === 0) {
      throw new Error(`Row ${rowNum}: At least one correct option required`);
    }

    // Validate correct options exist in options
    const validOptionIds = options.map(o => o.id);
    for (const correct of correctOptionIds) {
      if (!validOptionIds.includes(correct)) {
        throw new Error(`Row ${rowNum}: Correct option '${correct}' not found in options`);
      }
    }

    return {
      order,
      text,
      options,
      correctOptionIds,
      marks,
      negativeMarks,
    };
  },
};

export default certificateService;
