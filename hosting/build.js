import { build } from 'vite'
import { rolldown } from 'rolldown'
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { extname } from 'node:path'

// Bundle the small Vue build alongside the API for a single Worker deployment.
await build({ build: { outDir: 'hosting/client' } })
const types = { '.html': 'text/html', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.css': 'text/css' }
const assets = {}
for (const file of readdirSync('hosting/client', { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue
  const path = file.parentPath.replaceAll('\\', '/') + '/' + file.name
  const url = path.slice('hosting/client'.length)
  assets[url] = [types[extname(path)], readFileSync(path, 'utf8')]
}
assets['/'] = assets['/index.html']
delete assets['/index.html']
writeFileSync('hosting/assets.js', 'export const assets = ' + JSON.stringify(assets))
const bundle = await rolldown({
  input: 'hosting/worker.js',
  platform: 'node',
  external: [/^cloudflare:/],
})
mkdirSync('dist/server', { recursive: true })
await bundle.write({ file: 'dist/server/index.js', format: 'esm', codeSplitting: false })
await bundle.close()
