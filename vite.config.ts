/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080'
    }
  },
  test: {
    setupFiles: ['./test-setup.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/.claude/**', 'tests/emulator/**'],
    testTimeout: 30000,
    hookTimeout: 60000,
    poolOptions: {
      threads: {
        maxThreads: 4,
      },
      forks: {
        maxForks: 4,
      },
    },
  },
  build: {
    outDir: 'dist'
  }
});
