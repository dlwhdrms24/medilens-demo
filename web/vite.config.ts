import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const root = fileURLToPath(new URL('.', import.meta.url))

// 데모는 포트폴리오와 같은 도메인의 /medilens-demo/ 아래에서 서비스된다.
export default defineConfig({
  root,
  base: '/medilens-demo/',
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    proxy: { '/medilens-demo/api': 'http://127.0.0.1:8000' },
  },
  preview: { host: '127.0.0.1', port: 5181 },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false },
  test: {
    root,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: false,
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
