import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error 本地开发期纯 Node ESM 插件
import { localNeuralTtsPlugin } from './vite-tts-plugin.mjs';

export default defineConfig({
  plugins: [react(), localNeuralTtsPlugin()],
  base: './',
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: {
      '/api/sensenova': {
        target: 'https://token.sensenova.cn/v1',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/sensenova/, ''),
      },
    },
  },
  build: {
    target: 'es2019',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
});
