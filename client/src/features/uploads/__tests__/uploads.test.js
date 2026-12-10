import { afterEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import api from '@/lib/apiClient';
import { uploadFileWithPresign } from '../api';

describe('Cloudinary uploads client helper', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('uploads via multipart POST FormData when presign returns Cloudinary uploadFields', async () => {
    const file = new File(['hello pdf'], 'guide.pdf', { type: 'application/pdf' });

    vi.spyOn(api, 'post').mockResolvedValue({
      data: {
        data: {
          stub: false,
          provider: 'cloudinary',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo-cloud/raw/upload',
          uploadMethod: 'POST',
          uploadFields: {
            api_key: '123456',
            timestamp: 1733392800,
            signature: 'sig123',
            public_id: 'library/u1/guide.pdf',
          },
          fileKey: 'library/u1/guide.pdf',
          publicUrl: 'https://res.cloudinary.com/demo-cloud/raw/upload/library/u1/guide.pdf',
          mimeType: 'application/pdf',
        },
      },
    });

    const axiosPostSpy = vi.spyOn(axios, 'post').mockResolvedValue({
      data: {
        secure_url: 'https://res.cloudinary.com/demo-cloud/raw/upload/v1/library/u1/guide.pdf',
      },
    });

    const result = await uploadFileWithPresign(file, 'library');

    expect(axiosPostSpy).toHaveBeenCalledTimes(1);
    const [targetUrl, body] = axiosPostSpy.mock.calls[0];
    expect(targetUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/raw/upload');
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('api_key')).toBe('123456');
    expect(body.get('signature')).toBe('sig123');
    expect(body.get('public_id')).toBe('library/u1/guide.pdf');
    expect(body.get('file')).toBe(file);
    expect(result).toMatchObject({
      key: 'library/u1/guide.pdf',
      url: 'https://res.cloudinary.com/demo-cloud/raw/upload/v1/library/u1/guide.pdf',
      stub: false,
    });
  });
});
