import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// every build gets an id; the app compares it with /version.json to tell open tabs a new version is live
const BUILD = String(Date.now());
const versionFile = { name: 'version-file', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) }); } };

export default defineConfig({
  plugins: [react(), versionFile],
  define: { __BUILD__: JSON.stringify(BUILD) },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  build: { chunkSizeWarningLimit: 4000 },
});
