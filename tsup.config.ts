import { defineConfig } from 'tsup';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const pkgPath = resolve(dirname(fileURLToPath(import.meta.url)), 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string };
const VERSION = JSON.stringify(pkg.version);

/**
 * Single-bundle browser build. `vue` and `vue-router` are externals so
 * the host app's installed versions win — no duplicate Vue runtime.
 * `@allstak/js` is also external so consumers can pin its version in
 * their own dependencies.
 */
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  platform: 'browser',
  external: ['vue', 'vue-router', '@allstak/js'],
  define: {
    __ALLSTAK_VUE_VERSION__: VERSION,
  },
  treeshake: true,
});
