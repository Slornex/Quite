import { defineConfig } from 'vitest/config';

// Unit tests only cover pure logic (services) — the Electron/Vite plugins in
// vite.config.ts are intentionally not loaded here.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
