import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const aiServerUrl = process.env.FORME_AI_SERVER_URL
const proxy = aiServerUrl ? { '/api/agent': aiServerUrl } : undefined

function mountAgentApi(server) {
  server.middlewares.use(async (req, res, next) => {
    if (req.url.split('?')[0] !== '/api/agent') return next()

    try {
      const { handleAgentRequest } = await import('./server/agentHttp.js')
      await handleAgentRequest(req, res)
    } catch (error) {
      server.config.logger.error(`AI API failed: ${error.message}`)
      if (res.headersSent) return res.end()
      res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: 'The assistant server is unavailable. Please try again shortly.' }))
    }
  })
}

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [
    react(),
    !aiServerUrl && {
      name: 'forme-agent-api',
      configureServer: mountAgentApi,
      configurePreviewServer: mountAgentApi,
    },
  ],
  server: { proxy },
  preview: { proxy },
})
