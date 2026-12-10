import mongoose from 'mongoose';

export const withTransaction = async fn => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const result = await fn(session);
    await session.commitTransaction();
    return result;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    await session.endSession();
  }
};

export const withTransactionOrFallback = async fn => {
  try {
    return await withTransaction(fn);
  } catch (err) {
    if (
      err.message?.includes('Transaction numbers are only allowed') ||
      err.message?.includes('replica set') ||
      err.message?.includes('retryable writes')
    ) {
      return await fn(null);
    }
    throw err;
  }
};

export default { withTransaction, withTransactionOrFallback };
