import { ApiResponse } from '../../utils/ApiResponse.js';
import { uploadService } from './upload.service.js';

export const presign = async (req, res) => {
  const result = await uploadService.presign({
    ...req.body,
    userId: req.user.id,
  });
  return ApiResponse.ok(res, result, 'Presigned upload URL generated');
};

export const uploadController = { presign };
export default uploadController;
