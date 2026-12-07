// Home Screen icons and web app manifest, from public/favicon.svg and design/tokens.json.
// Run: npm run icons. Writes public/icons/*.png and public/manifest.webmanifest.
// No image library: the favicon is plain rounded squares, drawn here with 4×4 supersampling.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const tokens = JSON.parse(readFileSync('design/tokens.json', 'utf8'))
const resolve = (v) => {
  const m = typeof v === 'string' && v.match(/^\{(.+)\}$/)
  return m ? resolve(m[1].split('.').reduce((n, k) => n[k], tokens)) : v
}
const bgLight = resolve(tokens.semantic.light.color.bg)
const bgDark = resolve(tokens.semantic.dark.color.bg)

// The favicon's squares: x, y, width, height, corner radius, fill (viewBox 0 0 32 32).
const svg = readFileSync('public/favicon.svg', 'utf8')
const rects = [...svg.matchAll(/<rect ([^>]+)\/>/g)].map(([, attrs]) => {
  const a = Object.fromEntries([...attrs.matchAll(/(\w+)="([^"]+)"/g)].map(([, k, v]) => [k, v]))
  return { x: +a.x, y: +a.y, w: +a.width, h: +a.height, r: +(a.rx ?? 0), fill: hex(a.fill) }
})

function hex(c) {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Inside a rounded rectangle (viewBox units)? */
function inside(px, py, { x, y, w, h, r }) {
  const dx = Math.max(x + r - px, 0, px - (x + w - r))
  const dy = Math.max(y + r - py, 0, py - (y + h - r))
  if (px < x || px > x + w || py < y || py > y + h) return false
  return dx * dx + dy * dy <= r * r
}

/**
 * A square icon: the page background (opaque, as iOS wants), the favicon centred at
 * `scale` of the side. Maskable icons use 0.58, inside the round safe zone Android may cut to.
 */
function draw(size, scale = 0.66) {
  const bg = hex(bgLight)
  const px = Buffer.alloc(size * size * 3)
  const glyph = size * scale
  const offset = (size - glyph) / 2
  const S = 4
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const sum = [0, 0, 0]
      for (let sj = 0; sj < S; sj++) {
        for (let si = 0; si < S; si++) {
          // Sample point in viewBox units.
          const vx = ((i + (si + 0.5) / S - offset) / glyph) * 32
          const vy = ((j + (sj + 0.5) / S - offset) / glyph) * 32
          const hit = rects.find((r) => inside(vx, vy, r))
          const c = hit ? hit.fill : bg
          sum[0] += c[0]
          sum[1] += c[1]
          sum[2] += c[2]
        }
      }
      const k = (j * size + i) * 3
      for (let ch = 0; ch < 3; ch++) px[k + ch] = Math.round(sum[ch] / (S * S))
    }
  }
  return png(size, px)
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

/** RGB, 8 bits per channel, no filtering. */
function png(size, rgb) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let j = 0; j < size; j++) rgb.copy(raw, j * (size * 3 + 1) + 1, j * size * 3, (j + 1) * size * 3)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public/icons', { recursive: true })
const icons = { 'apple-touch-icon.png': [180], 'icon-192.png': [192], 'icon-512.png': [512], 'icon-maskable-512.png': [512, 0.58] }
for (const [name, [size, scale]] of Object.entries(icons)) writeFileSync(`public/icons/${name}`, draw(size, scale))

// Paths are relative to the manifest, so the app works under GitHub Pages' /training-calendar/ and locally.
const manifest = {
  name: 'Training log',
  short_name: 'Training',
  description: 'Log and plan training and climbing sessions.',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'portrait',
  background_color: bgLight,
  theme_color: bgLight,
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}
writeFileSync('public/manifest.webmanifest', JSON.stringify(manifest, null, 2) + '\n')
console.log(`icons: ${Object.keys(icons).join(', ')}; manifest (background ${bgLight}, dark page ${bgDark})`)
