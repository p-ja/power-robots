import { defineConfig } from 'vitest/config';

export default defineConfig({
  // three.js alone is ~500 kB minified; a single chunk is fine for this game.
  build: { chunkSizeWarningLimit: 1500 },
  test: { environment: 'node' },
});
