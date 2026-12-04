import { ApiResponse } from '../../utils/ApiResponse.js';
import { auditService } from './audit.service.js';

export async function list(req, res) {
  const { items, meta } = await auditService.listAuditLogs(req.query);
  return ApiResponse.paginated(res, items, meta);
}

export const auditController = { list };
export default auditController;
