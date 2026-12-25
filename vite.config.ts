import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
  const isDev = mode === 'development'

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    clearScreen: false,
    server: {
      port: 1420,
      strictPort: true,
    },
    envPrefix: ['VITE_', 'TAURI_'],
    build: {
      target: 'chrome118',
      minify: isDev ? false : 'oxc',
      sourcemap: isDev,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'radix-vendor',
                test: /node_modules[\\/]radix-ui/,
              },
              {
                name: 'dnd-vendor',
                test: /node_modules[\\/]@dnd-kit[\\/]/,
              },
              {
                name: 'icons-vendor',
                test: /node_modules[\\/]lucide-react/,
              },
            ],
          },
        },
      },
    },
  }
})
