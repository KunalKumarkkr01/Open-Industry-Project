// Generates the tileable "worn paint" albedo for the WTP-B pipework (wtpPiping.js samples it triplanar in world
// space at 1.2 tiles per metre, tinted by each line's paint colour): near-white with a soft mottle, grain, chips
// where the primer shows and scuffs. Seeded, so it always writes the same image. The part's asset is named by the
// SHA-256 of the bytes this writes.
// Usage: node scripts/wtp/make-paint-wear.mjs <out.webp>
import { Buffer } from 'node:buffer'
import { createRequire } from 'node:module'
import path from 'node:path'
import process from 'node:process'

const [out] = process.argv.slice(2)
const require = createRequire(path.join(process.cwd(), 'package.json'))
const sharp = require('sharp')

const S = 256
let seed = 12345
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)

/**
 * Tileable value noise: random values on an n x n lattice that wraps, smoothly interpolated.
 * In: the lattice size n (cells across the tile). Out: a function (x, y) -> 0..1 over the S x S tile.
 * Example: lattice(4)(x, y) is the broad mottle; lattice(64) the fine grain.
 */
function lattice(n) {
  const g = []
  for (let i = 0; i < n * n; i++) g.push(rnd())
  return (x, y) => {
    const fx = (x / S) * n, fy = (y / S) * n
    const x0 = Math.floor(fx), y0 = Math.floor(fy)
    const tx = fx - x0, ty = fy - y0
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
    const at = (i, j) => g[((j % n) + n) % n * n + (((i % n) + n) % n)]
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx
    return a + (b - a) * sy
  }
}
const low = lattice(4)
const mid = lattice(16)
const fine = lattice(64)
const v = new Float32Array(S * S)
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  v[y * S + x] = 0.88 + (low(x, y) - 0.5) * 0.18 + (mid(x, y) - 0.5) * 0.08 + (fine(x, y) - 0.5) * 0.04
}
// chips (primer showing through, darker) and scuffs (short light-dark streaks), wrapped at the edges
for (let c = 0; c < 55; c++) {
  const cx = rnd() * S, cy = rnd() * S, r = 1.2 + rnd() * 3.8, dark = 0.4 + rnd() * 0.3
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const d = Math.hypot(dx * (0.8 + rnd() * 0.4), dy)
    if (d > r) continue
    const px = (((Math.round(cx + dx)) % S) + S) % S, py = (((Math.round(cy + dy)) % S) + S) % S
    v[py * S + px] *= dark + (1 - dark) * (d / r) * 0.6
  }
}
for (let c = 0; c < 30; c++) {
  let x = rnd() * S, y = rnd() * S
  const a = rnd() * Math.PI, len = 8 + rnd() * 30
  for (let t = 0; t < len; t++) {
    x += Math.cos(a); y += Math.sin(a)
    const px = ((Math.round(x) % S) + S) % S, py = ((Math.round(y) % S) + S) % S
    v[py * S + px] *= 0.72
    v[((py + 1) % S) * S + px] *= 0.88
  }
}
const buf = Buffer.alloc(S * S * 3)
for (let i = 0; i < S * S; i++) {
  const g = Math.max(0, Math.min(255, Math.round(v[i] * 255)))
  buf[i * 3] = g; buf[i * 3 + 1] = g; buf[i * 3 + 2] = Math.max(0, g - 3)
}
await sharp(buf, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 92 }).toFile(out)
process.stdout.write(`wrote ${out}
`)
