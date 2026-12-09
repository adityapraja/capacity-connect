import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { NotFoundPage, ServerErrorPage } from '../index.js';
import { mockRouter } from '@/test/setup';

function renderWithStore(ui, authState = {}) {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
    preloadedState: {
      auth: {
        user: null,
        accessToken: null,
        isAuthenticated: false,
        bootstrapped: true,
        sessionExpired: false,
        ...authState,
      },
    },
  });
  return render(<Provider store={store}>{ui}</Provider>);
}

describe('Error boundary screens', () => {
  beforeEach(() => {
    mockRouter.push.mockClear();
  });

  test('NotFoundPage renders catalog search and navigates cleanly', async () => {
    const user = userEvent.setup();
    renderWithStore(<NotFoundPage />);

    expect(screen.getByText('404 — Page Not Found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Go to Home/i })).toHaveAttribute('href', '/');

    await user.type(screen.getByLabelText('Search courses'), 'Leadership');
    await user.click(screen.getByRole('button', { name: /Search Courses/i }));
    expect(mockRouter.push).toHaveBeenCalledWith('/courses?q=Leadership');
  });

  test('NotFoundPage directs authenticated user back to role dashboard', () => {
    renderWithStore(<NotFoundPage />, {
      isAuthenticated: true,
      user: { id: '1', name: 'Anita', role: 'trainee' },
    });

    expect(screen.getByRole('link', { name: /Back to Dashboard/i })).toHaveAttribute(
      'href',
      '/trainee/dashboard'
    );
  });

  test('ServerErrorPage triggers onRetry callback', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<ServerErrorPage onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('500 — Unexpected Error');
    await user.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
