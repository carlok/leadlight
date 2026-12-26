import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs, so the build works from any subpath (GitHub Pages).
  base: './',
  server: {
    host: '0.0.0.0', // Inside the container. ./dev decides what the Mac exposes.
    port: 5173,
    strictPort: true,
    watch: { usePolling: true, interval: 300 }, // Bind mounts do not deliver file events.
  },
  preview: { host: '0.0.0.0', port: 4173, strictPort: true },
  build: { target: 'es2023', assetsInlineLimit: 0 },
  test: { include: ['tests/*.test.ts'], environment: 'node', testTimeout: 60_000 },
});
