import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice.js';
import uiReducer from '../features/ui/uiSlice.js';
import { ProtectedRoute } from './ProtectedRoute.jsx';

const renderWithProviders = (
  component,
  { authState = { isAuthenticated: false, user: null } } = {}
) => {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
    preloadedState: { auth: authState, ui: {} },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/protected" element={component} />
          <Route path="/login" element={<div>Login</div>} />
          <Route path="/" element={<div>Home</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};

describe('ProtectedRoute', () => {
  test('redirects to login when not authenticated', () => {
    renderWithProviders(
      <ProtectedRoute>
        <div>Protected</div>
      </ProtectedRoute>
    );
    expect(screen.queryByText('Protected')).not.toBeInTheDocument();
    expect(screen.getByText('Login')).toBeInTheDocument();
  });

  test('renders children when authenticated with correct role', () => {
    renderWithProviders(
      <ProtectedRoute roles={['admin']}>
        <div>Admin Only</div>
      </ProtectedRoute>,
      { authState: { isAuthenticated: true, user: { role: 'admin' } } }
    );
    expect(screen.getByText('Admin Only')).toBeInTheDocument();
  });

  test('redirects when authenticated but wrong role', () => {
    renderWithProviders(
      <ProtectedRoute roles={['admin']}>
        <div>Admin Only</div>
      </ProtectedRoute>,
      { authState: { isAuthenticated: true, user: { role: 'trainee' } } }
    );
    expect(screen.queryByText('Admin Only')).not.toBeInTheDocument();
    expect(screen.getByText('Home')).toBeInTheDocument();
  });
});
