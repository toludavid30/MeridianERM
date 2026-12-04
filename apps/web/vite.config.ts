import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

const gateway = process.env.GATEWAY_DEV_URL ?? 'http://127.0.0.1:3000'; // not VITE_*: stays out of the bundle
const proxy = {
  '/api': { target: gateway, changeOrigin: false },
  '/ws': { target: gateway, ws: true },
};
const csp = "default-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
  preview: {
    host: '127.0.0.1', port: 4173, strictPort: true, proxy,
    headers: {
      'Content-Security-Policy': csp,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  },
  build: { sourcemap: false, target: 'es2022' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-polyfills.ts', './src/test-setup.ts'],
    globals: false,
    pool: 'vmThreads',
    maxWorkers: 1,
    testTimeout: 15_000,
    // react-router-dom's Node entry is CJS but requires the ESM-only
    // react-router/dom subpath. Pin every router import to its ESM build so
    // Vitest's Node resolver never mixes require() with .mjs files.
    alias: [
      {
        find: /^react-router-dom$/,
        replacement: fileURLToPath(
          new URL(
            '../../node_modules/react-router-dom/dist/index.mjs',
            import.meta.url,
          ),
        ),
      },
      {
        find: /^react-router\/dom$/,
        replacement: fileURLToPath(
          new URL(
            '../../node_modules/react-router/dist/development/dom-export.mjs',
            import.meta.url,
          ),
        ),
      },
      {
        find: /^react-router$/,
        replacement: fileURLToPath(
          new URL(
            '../../node_modules/react-router/dist/development/index.mjs',
            import.meta.url,
          ),
        ),
      },
    ],
  },
});



// import react, { reactCompilerPreset } from '@vitejs/plugin-react'
// import babel from '@rolldown/plugin-babel'
// import { defineConfig } from 'vite'

// // https://vite.dev/config/
// export default defineConfig({
//   plugins: [
//     react(),
//     babel({ presets: [reactCompilerPreset()] })
//   ],
// })
