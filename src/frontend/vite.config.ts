import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import {loadEnv} from 'vite';

export default defineConfig(({mode})=>{
const apiTarget=loadEnv(mode,'.','GITCOSMOS_').GITCOSMOS_API_URL??'http://127.0.0.1:5210';
if(!/^http:\/\/127\.0\.0\.1:(?:52[1-9]\d|530[0-9])$/.test(apiTarget))throw new Error('GITCOSMOS_API_URL must be an IPv4 loopback URL in ports 5210–5309.');

return {
  plugins: [vue()],
  server: {
    port: 5173,
    strictPort: true,
    // Preserve the browser Host so the API can validate Origin through the dev proxy.
    proxy: { '/api': { target: apiTarget, changeOrigin: false }, '/hubs': { target: apiTarget, changeOrigin: false, ws:true } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    // Avoid starting a separate Node process for each file on Windows.
    // Keep each file isolated and run only one worker at a time.
    pool: 'threads',
    maxWorkers: 1,
    fileParallelism: false,
    isolate: true,
    testTimeout: 15000,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,vue}'],
      // Static translation catalogs contain no measured executable items (0/0).
      // Their behavior remains exercised by the language and component tests.
      exclude: ['src/**/*.spec.ts', 'src/**/*.model.ts', 'src/core/i18n/translations/**'],
      reporter: ['text', 'json-summary', 'html'],
      thresholds: { perFile: true, lines: 95, branches: 95, functions: 95, statements: 95 },
    },
  },
};});
