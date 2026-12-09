import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../../../components/index.js';
import { CertificateVerificationPage } from '../CertificateVerificationPage.jsx';
import { certificatesApi } from '../api.js';

vi.mock('../api.js', () => ({
  certificatesApi: {
    verify: vi.fn(),
  },
}));

function renderVerify(initialEntry = '/certificates/verify') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/certificates/verify" element={<CertificateVerificationPage />} />
          <Route path="/certificates/verify/:code" element={<CertificateVerificationPage />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  );
}

describe('Phase 6 M2 Audit - Public Certificate Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders /certificates/verify entry point and validates empty code submission', () => {
    renderVerify('/certificates/verify');

    expect(screen.getByRole('heading', { name: /verify certificate/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /verify certificate/i }));

    expect(
      screen.getByText(/please enter the 12-character verification code/i)
    ).toBeInTheDocument();
    expect(certificatesApi.verify).not.toHaveBeenCalled();
  });

  it('verifies a valid certificate via direct /certificates/verify/:code URL', async () => {
    certificatesApi.verify.mockResolvedValueOnce({
      success: true,
      data: {
        valid: true,
        certificate: {
          certificateNo: 'CERT-2026-000001',
          verificationCode: 'A1B2C3D4E5F6',
          traineeName: 'Asha Trainee',
          courseTitle: 'Data Analytics Foundations',
          issuedAt: '2026-12-07T00:00:00.000Z',
          scorePercent: 92.5,
        },
      },
    });

    renderVerify('/certificates/verify/a1b2c3d4e5f6');

    await waitFor(() => {
      expect(certificatesApi.verify).toHaveBeenCalledWith('A1B2C3D4E5F6');
    });

    expect(await screen.findByText(/certificate valid/i)).toBeInTheDocument();
    expect(screen.getByText('CERT-2026-000001')).toBeInTheDocument();
    expect(screen.getByText('Asha Trainee')).toBeInTheDocument();
    expect(screen.getByText('92.5%')).toBeInTheDocument();
  });

  it('displays invalid status for nonexistent or revoked certificates via manual form', async () => {
    certificatesApi.verify
      .mockResolvedValueOnce({
        success: true,
        data: { valid: false, reason: 'Certificate not found' },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { valid: false, reason: 'Certificate not found or revoked' },
      });

    renderVerify('/certificates/verify');
    const input = screen.getByLabelText(/verification code/i);
    const submitBtn = screen.getByRole('button', { name: /verify certificate/i });

    fireEvent.change(input, { target: { value: 'invalidcode1' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/certificate invalid/i)).toBeInTheDocument();
    expect(screen.getByText('Certificate not found')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'revoked00001' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByText('Certificate not found or revoked')).toBeInTheDocument();
  });
});
