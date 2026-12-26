import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// `vite build --mode single` makes one self-contained HTML file; the default build is a normal web bundle.
export default defineConfig(({ mode }) => ({
  base: './',
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: { target: 'es2022', chunkSizeWarningLimit: 6000, outDir: mode === 'single' ? 'dist-single' : 'dist', assetsInlineLimit: mode === 'single' ? 1e8 : 4096 },
}));
