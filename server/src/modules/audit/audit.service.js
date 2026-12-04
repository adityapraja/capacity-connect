// shortcut: Phase 0 no-op stub; Phase 1 replaces with MongoDB AuditLog persistence
export const log = async ({ entityType, entityId, entity, ...rest } = {}) => ({
  stub: true,
  ...rest,
  entityType: entityType ?? entity?.type ?? 'unknown',
  entityId: entityId ?? entity?.id ?? null,
  createdAt: new Date().toISOString(),
});

export const auditService = { log };
export default auditService;
