import Competency from './competency.model.js';

/**
 * Phase 0 stub for competencyService (M1).
 * Weighted scoring & matrix services land in Phase 2.
 */
export const suggestTrainers = async (_subjectId, _limit = 10) => [];

export const getForTrainer = async userId => {
  if (!userId) return [];
  return Competency.find({ trainer: userId }).populate('subject', 'name code').lean();
};

export const competencyService = { suggestTrainers, getForTrainer };
export default competencyService;
