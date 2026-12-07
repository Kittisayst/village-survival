import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const base =
  process.env.VITE_BASE ??
  (process.env.GITHUB_ACTIONS && repoName ? `/${repoName}/` : '/');

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // The 3D libraries change rarely, so browsers can keep them cached
        manualChunks: { three: ['three', '@react-three/fiber', '@react-three/drei'] },
      },
    },
    chunkSizeWarningLimit: 1100,
  },
});
