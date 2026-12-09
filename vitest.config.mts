// Unit tests (npm test): pure logic only, no browser and no database.
// The database has its own checks (tools/db-test), the look has tools/style-check.
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
