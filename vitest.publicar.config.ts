import { defineConfig } from 'vitest/config'
import path from 'node:path'

// Trava de publicação: `npm run check:publicar`. Falha (saída 1) enquanto houver item provisório.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    environment: 'node',
    include: ['tests/publicar/**/*.check.ts'],
  },
})
