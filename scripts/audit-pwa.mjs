import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const dist = path.resolve('dist')
const manifest = JSON.parse(await readFile(path.join(dist, 'manifest.webmanifest'), 'utf8'))
if (manifest.name !== 'SCISENSE') throw new Error('Manifest name must be SCISENSE.')
if (manifest.display !== 'standalone') throw new Error('Manifest display mode must be standalone.')

const requiredIcons = [
  ['icons/pwa-192x192.png', 192, 'any'],
  ['icons/pwa-512x512.png', 512, 'any'],
  ['icons/maskable-icon-512x512.png', 512, 'maskable']
]

for (const [relativePath, expectedSize, purpose] of requiredIcons) {
  const icon = manifest.icons.find(entry => entry.src.replace(/^\//, '') === relativePath && (entry.purpose || 'any') === purpose)
  if (!icon) throw new Error(`Missing manifest icon ${relativePath} (${purpose}).`)
  const bytes = await readFile(path.join(dist, relativePath))
  if (bytes.toString('ascii', 1, 4) !== 'PNG') throw new Error(`${relativePath} is not a PNG file.`)
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  if (width !== expectedSize || height !== expectedSize) throw new Error(`${relativePath} is ${width}x${height}, expected ${expectedSize}x${expectedSize}.`)
}

const worker = await readFile(path.join(dist, 'sw.js'), 'utf8')
const workerSource = await readFile(path.resolve('src/sw.ts'), 'utf8')
if (!worker.includes('/offline.html')) throw new Error('Service worker does not include the offline fallback.')
if (!worker.includes('/api/')) throw new Error('Service worker does not explicitly exclude API requests from caching.')
if (!worker.includes('/media/')) throw new Error('Service worker does not explicitly exclude protected media from caching.')
if (!workerSource.includes('new NetworkOnly()')) throw new Error('Service worker privacy routes are not configured as NetworkOnly.')
if (/"url":"\/?api\//.test(worker)) throw new Error('An API URL was included in the service-worker precache manifest.')

const index = await readFile(path.join(dist, 'index.html'), 'utf8')
if (!index.includes('rel="manifest"')) throw new Error('Built index does not link the generated manifest.')
await stat(path.join(dist, 'offline.html'))

console.log('PWA audit passed:', {
  name: manifest.name,
  display: manifest.display,
  icons: requiredIcons.map(([src, size, purpose]) => ({ src, size: `${size}x${size}`, purpose })),
  serviceWorker: 'generated',
  privateRoutes: 'NetworkOnly',
  offlineFallback: 'offline.html'
})
