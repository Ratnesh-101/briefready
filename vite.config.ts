import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export type BuildInfoOptions = {
  env?: Record<string, string | undefined>
  runGit?: () => string
  now?: Date
}

export function resolveBuildInfo(options: BuildInfoOptions = {}): {
  hash: string
  date: string
} {
  const env = options.env ?? process.env
  const vercelSha = env.VERCEL_GIT_COMMIT_SHA?.trim()
  let hash = vercelSha ? vercelSha.slice(0, 7) : ''

  if (!hash) {
    try {
      const gitOut = options.runGit
        ? options.runGit()
        : execSync('git rev-parse --short HEAD', {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
          })
      hash = gitOut.trim()
    } catch {
      hash = ''
    }
  }

  if (!hash) {
    hash = 'dev'
  }

  const date = (options.now ?? new Date()).toISOString().slice(0, 10)
  return { hash, date }
}

// https://vite.dev/config/
export default defineConfig(() => {
  const buildInfo = resolveBuildInfo()
  const apiProxyTarget = process.env.VERCEL_DEV_URL?.trim()
  const apiProxy = apiProxyTarget
    ? {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      }
    : undefined

  return {
    plugins: [react()],
    define: {
      __APP_BUILD_HASH__: JSON.stringify(buildInfo.hash),
      __APP_BUILD_DATE__: JSON.stringify(buildInfo.date),
    },
    ...(apiProxy
      ? {
          server: { proxy: apiProxy },
          preview: { proxy: apiProxy },
        }
      : {}),
  }
})
