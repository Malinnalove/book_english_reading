import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function readLocalEnv(root: string): Record<string, string> {
  const envPath = path.resolve(root, 'local.env')
  if (!fs.existsSync(envPath)) return {}

  const raw = fs.readFileSync(envPath, 'utf8')
  const lines = raw.split(/\r?\n/)
  const result: Record<string, string> = {}

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const separatorIndex = trimmed.indexOf('=')
    if (separatorIndex <= 0) continue

    const key = trimmed.slice(0, separatorIndex).trim()
    let value = trimmed.slice(separatorIndex + 1).trim()

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }

    if (key) result[key] = value
  }

  return result
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const root = process.cwd()
  const viteEnv = loadEnv(mode, root, '')
  const localEnv = readLocalEnv(root)
  const mergedEnv = { ...viteEnv, ...localEnv }

  return {
    plugins: [react()],
    define: {
      'import.meta.env.VITE_DEEPSEEK_API_KEY': JSON.stringify(mergedEnv.VITE_DEEPSEEK_API_KEY || ''),
      'import.meta.env.VITE_DEEPSEEK_MODEL': JSON.stringify(mergedEnv.VITE_DEEPSEEK_MODEL || 'deepseek-chat'),
      'import.meta.env.VITE_DEEPSEEK_BASE_URL': JSON.stringify(mergedEnv.VITE_DEEPSEEK_BASE_URL || 'https://api.deepseek.com'),
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(mergedEnv.VITE_API_BASE_URL || ''),
    },
    optimizeDeps: {
      include: ['react-pdf', 'epubjs']
    },
    build: {
      commonjsOptions: {
        include: [/react-pdf/, /pdfjs-dist/, /epubjs/]
      }
    }
  }
})
