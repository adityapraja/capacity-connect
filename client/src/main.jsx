import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Providers } from './app/providers.jsx';
import { router } from './app/routes.jsx';
import { worker } from './mocks/browser.js';
import './index.css';

if (import.meta.env.DEV) {
  worker.start({ onUnhandledRequest: 'bypass' });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>
);
