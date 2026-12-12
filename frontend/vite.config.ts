import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks so app changes do not bust the whole cache.
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'ui-vendor', test: /node_modules[\\/](radix-ui|@radix-ui|framer-motion|motion-dom|motion-utils|lucide-react|sonner)[\\/]/ },
            { name: 'data-vendor', test: /node_modules[\\/](@tanstack|axios)[\\/]/ },
            // Recharts + its d3/redux deps: only the dashboard needs them.
            {
              name: 'charts-vendor',
              test: /node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|@reduxjs|react-redux|immer|reselect|redux|internmap|decimal\.js-light|eventemitter3|es-toolkit)[\\/]/,
            },
          ],
        },
      },
    },
  },
})
