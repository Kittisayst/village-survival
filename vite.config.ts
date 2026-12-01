import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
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
