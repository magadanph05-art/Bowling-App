import { defineConfig } from 'vite';

// base relativa: funciona en GitHub Pages (subcarpeta) y en local.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  server: { host: true },
  test: { environment: 'node' },
} as never);
