import { resolve } from 'path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';

/**
 * electron-vite build config.
 *
 * We deliberately do NOT use `externalizeDepsPlugin` here. `@tpg/core` and its
 * pure-JS dependencies (adm-zip, axios, semver) are bundled directly into the
 * main-process output. electron-vite still keeps `electron` and Node built-ins
 * external. Bundling makes the packaged app self-contained, which avoids
 * npm-workspace symlink resolution problems when electron-builder collects
 * production dependencies.
 */
export default defineConfig({
  main: {
    build: {
      // @tpg/core is a symlinked workspace package whose real source lives
      // outside node_modules and is CommonJS. Vite's commonjs transform only
      // covers node_modules by default, which would leave core's internal
      // `require('./api')` calls unbundled (and broken in the packaged app).
      // Explicitly include core/src so the whole package is inlined.
      commonjsOptions: {
        include: [/node_modules/, /[\\/]core[\\/]src[\\/]/],
      },
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/main/index.ts') },
      },
    },
  },
  preload: {
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/preload/index.ts') },
      },
    },
  },
  renderer: {
    root: 'src/renderer',
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/renderer/index.html') },
      },
    },
    resolve: {
      alias: {
        '@renderer': resolve(__dirname, 'src/renderer'),
        '@shared': resolve(__dirname, 'src/shared'),
      },
    },
    plugins: [react()],
  },
});
