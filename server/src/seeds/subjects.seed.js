import { Subject } from '../modules/subjects/index.js';

export const STARTER_SUBJECTS = [
  {
    code: 'LEAD101',
    name: 'Leadership & Management',
    description: 'Core leadership, team management, and decision-making skills.',
  },
  {
    code: 'DATA101',
    name: 'Data Analytics',
    description: 'Statistical analysis, data visualization, and evidence-based decision making.',
  },
  {
    code: 'COMM101',
    name: 'Communication Skills',
    description: 'Effective workplace communication, presentation, and stakeholder engagement.',
  },
  {
    code: 'CYB101',
    name: 'Cyber Security',
    description: 'Information security hygiene, threat awareness, and data protection.',
  },
  {
    code: 'PROJ101',
    name: 'Project Management',
    description: 'Planning, execution, risk management, and agile delivery fundamentals.',
  },
  {
    code: 'GOV101',
    name: 'Digital Governance & Policy',
    description: 'Public-sector digital transformation, compliance, and policy design.',
  },
];

/**
 * Idempotently seeds starter subject taxonomy (Model.md §11).
 */
export async function seedSubjects() {
  let created = 0;
  let existing = 0;

  for (const subject of STARTER_SUBJECTS) {
    const result = await Subject.updateOne(
      { code: subject.code },
      { $setOnInsert: { ...subject, isActive: true } },
      { upsert: true }
    );
    if (result.upsertedCount > 0) {
      created += 1;
    } else {
      existing += 1;
    }
  }

  return { total: STARTER_SUBJECTS.length, created, existing };
}

export default seedSubjects;
