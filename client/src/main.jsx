import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Providers } from './app/providers.jsx';
import { router } from './app/routes.jsx';
import { worker } from './mocks/browser.js';
import './index.css';

async function prepareApp() {
  if (import.meta.env.DEV) {
    try {
      await worker.start({ onUnhandledRequest: 'bypass' });
    } catch (err) {
      // Do not block app rendering if MSW service worker cannot register in this browser context.
      console.warn('MSW startup skipped:', err);
    }
  }
}

prepareApp().then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>
  );
});
