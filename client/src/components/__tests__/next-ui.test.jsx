import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import * as ReactDom from 'react-dom';
import { NavLink, SubmitButton } from '../ui/index.js';
import { mockUseLinkStatus, mockUsePathname } from '@/test/setup';

vi.mock('react-dom', async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    useFormStatus: vi.fn(() => ({ pending: false })),
  };
});

describe('Next.js 16 Navigation & Form UI Helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUsePathname.mockReturnValue('/courses/intro-js');
    mockUseLinkStatus.mockReturnValue({ pending: false });
  });

  it('NavLink derives active aria-current from pathname and shows pending indicator when transitioning', () => {
    mockUseLinkStatus.mockReturnValueOnce({ pending: true });

    render(<NavLink href="/courses">Courses</NavLink>);
    const link = screen.getByRole('link', { name: /Courses/i });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(screen.getByLabelText('Loading page')).toBeInTheDocument();
  });

  it('SubmitButton disables and sets aria-busy when useFormStatus reports pending', () => {
    ReactDom.useFormStatus.mockReturnValueOnce({ pending: true });
    render(<SubmitButton>Save changes</SubmitButton>);

    const button = screen.getByRole('button', { name: /Save changes/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});
