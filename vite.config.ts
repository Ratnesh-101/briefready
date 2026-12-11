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

const buildInfo = resolveBuildInfo()

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    __APP_BUILD_HASH__: JSON.stringify(buildInfo.hash),
    __APP_BUILD_DATE__: JSON.stringify(buildInfo.date),
  },
})
