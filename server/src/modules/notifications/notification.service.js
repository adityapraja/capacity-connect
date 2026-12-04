// Phase 0 stub; Phase 3 replaces with Notification persistence + email queue (TEAM_PLAN_BALANCED.md §2.2)
export const notify = async (userId, payload = {}) => ({
  stub: true,
  userId: userId ?? null,
  type: payload.type ?? 'system',
  title: payload.title ?? '',
  message: payload.message ?? '',
  link: payload.link ?? null,
  meta: payload.meta ?? null,
  createdAt: new Date().toISOString(),
});

export const notifyMany = async (userIds = [], payload = {}) =>
  Promise.all(userIds.map(userId => notify(userId, payload)));

export const notificationService = { notify, notifyMany };
export default notificationService;
