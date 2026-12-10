import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localReact = path.resolve(__dirname, 'node_modules/react');
const localReactDom = path.resolve(__dirname, 'node_modules/react-dom');

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      ...(fs.existsSync(localReact) ? { react: localReact } : {}),
      ...(fs.existsSync(localReactDom) ? { 'react-dom': localReactDom } : {}),
    },
    dedupe: ['react', 'react-dom'],
  },
  test: {
    globals: true,
    clearMocks: false,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup-react-resolve.js', './src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    testTimeout: 15000,
    server: {
      deps: {
        inline: [
          /@testing-library/,
          /lucide-react/,
          /react-redux/,
          /@reduxjs\/toolkit/,
          /@tanstack/,
          /react-hook-form/,
          /recharts/,
          /use-sync-external-store/,
        ],
      },
    },
  },
});
