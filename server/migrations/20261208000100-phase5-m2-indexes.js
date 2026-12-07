export async function up(db) {
  await db
    .collection('attempts')
    .createIndex(
      { questionnaire: 1, status: 1, submittedAt: -1 },
      { name: 'questionnaire_1_status_1_submittedAt_-1' }
    );

  await db
    .collection('questions')
    .createIndex({ questionnaire: 1, _id: 1 }, { name: 'questionnaire_1__id_1' });

  await db
    .collection('enrollments')
    .createIndex(
      { course: 1, status: 1, enrolledAt: -1 },
      { name: 'course_1_status_1_enrolledAt_-1' }
    );

  await db
    .collection('certificates')
    .createIndex({ verificationCode: 1 }, { name: 'verificationCode_1', unique: true });

  await db
    .collection('certificates')
    .createIndex({ trainee: 1, issuedAt: -1 }, { name: 'trainee_1_issuedAt_-1' });
}

export async function down(db) {
  const dropIfExists = async (collection, indexName) => {
    const indexes = await db
      .collection(collection)
      .indexes()
      .catch(() => []);
    if (indexes.some(idx => idx.name === indexName)) {
      await db.collection(collection).dropIndex(indexName);
    }
  };

  await dropIfExists('attempts', 'questionnaire_1_status_1_submittedAt_-1');
  await dropIfExists('questions', 'questionnaire_1__id_1');
  await dropIfExists('enrollments', 'course_1_status_1_enrolledAt_-1');
  // Certificate unique/trainee indexes are also declared on Certificate schema and retained on rollback.
}
