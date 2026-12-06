import { User } from '../users/index.js';
import { Enrollment } from '../enrollments/index.js';
import { Attempt } from '../attempts/index.js';
import { Certificate } from '../certificates/index.js';
import { auditService } from '../audit/index.js';
import { buildDateRangeFilter } from './analytics.service.js';

function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvBuffer(headers, rows) {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const lines = rows.map(row => row.map(escapeCsvCell).join(','));
  return Buffer.from([headerLine, ...lines].join('\r\n'), 'utf8');
}

function escapePdfText(value) {
  return String(value ?? '')
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function buildPdfBuffer(title, headers, rows) {
  const linesPerPage = 42;
  const allLines = [
    title,
    `Generated: ${new Date().toISOString()}`,
    '-'.repeat(80),
    headers.join(' | '),
    '-'.repeat(80),
    ...(rows.length
      ? rows.map(row => row.map(cell => String(cell ?? '')).join(' | '))
      : ['No records match the selected filters.']),
  ];

  const pageGroups = [];
  for (let i = 0; i < allLines.length; i += linesPerPage) {
    pageGroups.push(allLines.slice(i, i + linesPerPage));
  }

  // Object numbering: 1 = Catalog, 2 = Pages, 3 = Helvetica font, then [pageObj, contentObj] pairs
  const fontObjId = 3;
  const pageIds = [];
  const objects = [];

  for (let i = 0; i < pageGroups.length; i += 1) {
    const pageObjId = 4 + i * 2;
    const contentObjId = pageObjId + 1;
    pageIds.push(pageObjId);

    const streamLines = ['BT', '/F1 10 Tf', '40 760 Td', '14 TL'];
    pageGroups[i].forEach((line, idx) => {
      const prefix = idx === 0 ? '' : 'T* ';
      streamLines.push(`${prefix}(${escapePdfText(line.slice(0, 110))}) Tj`);
    });
    streamLines.push('ET');
    const stream = streamLines.join('\n');

    objects.push({
      id: pageObjId,
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>`,
    });
    objects.push({
      id: contentObjId,
      body: `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`,
    });
  }

  const allObjects = [
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    {
      id: 2,
      body: `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`,
    },
    { id: fontObjId, body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>' },
    ...objects,
  ].sort((a, b) => a.id - b.id);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of allObjects) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += `${obj.id} 0 obj\n${obj.body}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${allObjects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${allObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

async function fetchReportDataset(type, { from, to }) {
  const range = buildDateRangeFilter(from, to);

  switch (type) {
    case 'users': {
      const filter = range ? { createdAt: range } : {};
      const users = await User.find(filter)
        .select('name email role status organization createdAt')
        .sort({ createdAt: -1 })
        .limit(5000)
        .lean();
      return {
        title: 'Users Report',
        headers: ['Name', 'Email', 'Role', 'Status', 'Organization', 'Created At'],
        rows: users.map(u => [
          u.name,
          u.email,
          u.role,
          u.status,
          u.organization || '',
          u.createdAt ? new Date(u.createdAt).toISOString() : '',
        ]),
      };
    }
    case 'enrollments': {
      const filter = range ? { enrolledAt: range } : {};
      const enrollments = await Enrollment.find(filter)
        .populate('trainee', 'name email')
        .populate('course', 'title')
        .sort({ enrolledAt: -1 })
        .limit(5000)
        .lean();
      return {
        title: 'Enrollments Report',
        headers: ['Trainee', 'Email', 'Course', 'Status', 'Progress %', 'Enrolled At'],
        rows: enrollments.map(e => [
          e.trainee?.name || '',
          e.trainee?.email || '',
          e.course?.title || '',
          e.status,
          e.progressPercent ?? 0,
          e.enrolledAt ? new Date(e.enrolledAt).toISOString() : '',
        ]),
      };
    }
    case 'assessments': {
      const filter = {
        status: { $in: ['submitted', 'auto_submitted'] },
        ...(range ? { submittedAt: range } : {}),
      };
      const attempts = await Attempt.find(filter)
        .populate('trainee', 'name email')
        .populate('questionnaire', 'title')
        .populate('course', 'title')
        .sort({ submittedAt: -1 })
        .limit(5000)
        .lean();
      return {
        title: 'Assessments Report',
        headers: ['Trainee', 'Assessment', 'Course', 'Score', 'Percentage', 'Passed', 'Submitted'],
        rows: attempts.map(a => [
          a.trainee?.name || '',
          a.questionnaire?.title || '',
          a.course?.title || '',
          `${a.score ?? 0}/${a.totalMarks ?? 0}`,
          a.percentage ?? 0,
          a.passed ? 'Yes' : 'No',
          a.submittedAt ? new Date(a.submittedAt).toISOString() : '',
        ]),
      };
    }
    case 'certifications': {
      const filter = { revokedAt: null, ...(range ? { issuedAt: range } : {}) };
      const certs = await Certificate.find(filter)
        .populate('trainee', 'name email')
        .populate('course', 'title')
        .sort({ issuedAt: -1 })
        .limit(5000)
        .lean();
      return {
        title: 'Certifications Report',
        headers: ['Certificate No', 'Trainee', 'Email', 'Course', 'Score %', 'Issued At'],
        rows: certs.map(c => [
          c.certificateNo,
          c.trainee?.name || '',
          c.trainee?.email || '',
          c.course?.title || '',
          c.scorePercent ?? '',
          c.issuedAt ? new Date(c.issuedAt).toISOString() : '',
        ]),
      };
    }
    default:
      return { title: 'Report', headers: [], rows: [] };
  }
}

export async function exportReport(type, { format = 'csv', from, to } = {}, actor, context = {}) {
  const dataset = await fetchReportDataset(type, { from, to });
  const isPdf = format === 'pdf';
  const buffer = isPdf
    ? buildPdfBuffer(dataset.title, dataset.headers, dataset.rows)
    : buildCsvBuffer(dataset.headers, dataset.rows);

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${type}-report-${dateTag}.${isPdf ? 'pdf' : 'csv'}`;
  const contentType = isPdf ? 'application/pdf' : 'text/csv; charset=utf-8';

  if (actor?.id) {
    await auditService.log({
      actor: actor.id,
      actorRole: actor.role,
      action: 'report.export',
      entityType: 'analytics',
      entityId: actor.id,
      metadata: { type, format, rowCount: dataset.rows.length },
      ip: context.ip,
      requestId: context.requestId,
    });
  }

  return { buffer, filename, contentType };
}

export const reportsService = {
  exportReport,
  buildCsvBuffer,
  buildPdfBuffer,
};

export default reportsService;
