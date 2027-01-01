import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Cross-origin discovery is limited to the public network descriptions.
function discoveryHeaders(server) {
  server.middlewares.use((req, res, next) => {
    const path = req.url.split('?')[0]
    if (['/agent-manifest.json', '/links.json', '/retailer.network.json'].includes(path)) {
      res.setHeader('Access-Control-Allow-Origin', '*')
    }
    next()
  })
}

export default defineConfig({
  resolve: { dedupe: ['react','react-dom'] },
  plugins: [react(), tailwindcss(), {
    name: 'public-agent-discovery',
    configureServer: discoveryHeaders,
    configurePreviewServer: discoveryHeaders,
  }],
  preview: { cors: false },
  server: {
    port: 3001, strictPort: true, cors: false,
    proxy: { '/api': 'http://127.0.0.1:8001' },
  },
})
