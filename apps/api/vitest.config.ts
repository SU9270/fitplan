import path from 'node:path';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(import.meta.dirname, 'migrations'));

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        // No connection to Cloudflare: tests need no login and cost nothing. They pass their own `AI`.
        remoteBindings: false,
        miniflare: {
          // Test-only bindings: never use these values outside tests.
          bindings: {
            BETTER_AUTH_SECRET: 'test-only-secret-not-for-production-0123456789',
            BETTER_AUTH_URL: 'http://localhost:8787',
            ENVIRONMENT: 'development',
            // Replaces the real key wrangler reads from .dev.vars, so no test can spend money.
            DEEPSEEK_API_KEY: 'test-only-deepseek-key',
            TEST_MIGRATIONS: migrations,
          },
        },
      }),
    ],
    test: {
      include: ['test/**/*.test.ts'],
      setupFiles: ['./test/apply-migrations.ts'],
    },
  };
});
