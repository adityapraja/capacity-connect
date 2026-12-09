import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import authReducer from '../../auth/authSlice.js';
import { HelpGuidePage } from '../HelpGuidePage.jsx';

function renderWithAuth(preloadedAuth = {}) {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        accessToken: null,
        user: null,
        expiresIn: 0,
        isAuthenticated: false,
        isBootstrapping: false,
        sessionExpired: false,
        ...preloadedAuth,
      },
    },
  });

  return render(
    <Provider store={store}>
      <MemoryRouter>
        <HelpGuidePage />
      </MemoryRouter>
    </Provider>
  );
}

describe('Phase 6 M2 - HelpGuidePage', () => {
  it('defaults to Trainee Guide for unauthenticated visitors and allows switching tabs', () => {
    renderWithAuth();

    expect(
      screen.getByRole('heading', { name: /capacity connect help center/i })
    ).toBeInTheDocument();
    const traineeTab = screen.getByRole('tab', { name: /trainee guide/i });
    const adminTab = screen.getByRole('tab', { name: /admin guide/i });

    expect(traineeTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/1\. discover & enroll in courses/i)).toBeInTheDocument();

    fireEvent.click(adminTab);
    expect(adminTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/1\. review approvals & user access/i)).toBeInTheDocument();
  });

  it('auto-selects Trainer Guide and marks Your Role badge when signed in as trainer', () => {
    renderWithAuth({
      isAuthenticated: true,
      accessToken: 'token',
      user: { _id: 'u1', name: 'Trainer One', role: 'trainer' },
    });

    const trainerTab = screen.getByRole('tab', { name: /trainer guide/i });
    expect(trainerTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Your Role')).toBeInTheDocument();
    expect(screen.getByText(/2\. build assessments & question banks/i)).toBeInTheDocument();
  });

  it('filters workflow cards and shows empty state when search has no matches', () => {
    renderWithAuth();

    const searchInput = screen.getByRole('searchbox', { name: /search guides and faqs/i });
    fireEvent.change(searchInput, { target: { value: 'certificates' } });

    expect(screen.getByText(/4\. download & verify certificates/i)).toBeInTheDocument();
    expect(screen.queryByText(/1\. discover & enroll in courses/i)).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'nonexistent-keyword-xyz' } });
    expect(screen.getByText(/no matching guide steps/i)).toBeInTheDocument();
  });
});
