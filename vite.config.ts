import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'exclude-aistudio-raw-assets',
      closeBundle() {
        // Keep public/assets/aistudio for scripts/import-india-cosmetics.mjs without deploying 48 MB of raw CSV/README/source files.
        const rawDir = path.resolve(process.cwd(), 'dist', 'assets', 'aistudio')
        if (fs.existsSync(rawDir)) {
          fs.rmSync(rawDir, { recursive: true, force: true })
        }
      },
    },
  ],
  server: {
    port: 3000,
    host: '0.0.0.0'
  },
  base: '/',
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-mui': ['@mui/material', '@mui/icons-material', '@emotion/react', '@emotion/styled'],
        },
      },
    },
  }
})