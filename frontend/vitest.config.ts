import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

// 単体テスト（Vitest）。純粋関数・ロジックを対象とし、ブラウザ操作は Playwright（e2e/）で行う。
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'node',
      env: {
        VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
        VITE_SUPABASE_ANON_KEY: 'test-anon-key',
      },
      setupFiles: ['src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', '../supabase/functions/**/*.test.ts'],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/**/*.test.{ts,tsx}', 'src/main.tsx'],
      },
    },
  }),
);
