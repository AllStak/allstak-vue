import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  define: {
    // Mirror the tsup build-time define so source modules that read the
    // injected version constant typecheck and run under the test runner.
    __ALLSTAK_VUE_VERSION__: JSON.stringify('0.1.0-test'),
  },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.ts'],
    globals: true,
  },
});
