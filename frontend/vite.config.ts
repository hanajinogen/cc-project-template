import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // PWA の Service Worker（public/sw.js）と Web App Manifest（public/manifest.webmanifest）は
  // Vite の public/ から配信する。プラグインは使わない（ビルド時の Service Worker 生成が
  // Node 18 で失敗したため。Service Worker は手書きのため生成は不要）。
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
