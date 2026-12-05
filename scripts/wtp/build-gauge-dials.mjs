#!/usr/bin/env node
// Draws the WTP-B plant's pressure gauge dial faces and writes them into the plant part's assets.
//
//   node scripts/wtp/build-gauge-dials.mjs [--check]
//
// The local gauges are the downloaded "Pressure Gauge Animated" (Insane Ninja, CC BY 4.0, ASSETS.md). Its printed face
// reads 0-1.6 MPa, so at the plant's 0.5-2 bar the needle would hardly move. The plant keeps the model's case, glass
// and bolt and lays its own face over the model's `Dial` material (a package material, `materials: { Dial }` on the
// rig link), drawn here: an EN 837-1 style bar scale over 270 degrees with a red band from the alarm limit up.
//
// The face is centred on the needle's pivot (the model's `Needle_3` node), not on the dial disc, which sits 1.3 mm
// higher. The model maps its dial with v rising with +Y and flipY off, so image row 0 is the BOTTOM of the dial: the
// face is drawn upright and flipped before it is saved. Each face is written as WebP named by the SHA-256 of its
// bytes. With --check it writes nothing and exits 1 when a committed face differs from what it would draw.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import draco3d from 'draco3dgltf'
import sharp from 'sharp'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const ASSETS = join(ROOT, 'examples/projects/water-treatment/parts/wtp.plant/assets')
const GAUGE = join(ASSETS, 'f3cfcfeec6bf0ac34c693ac4f8c7d823b8d02e0442765e3d9296eb93e16d25d5.glb')
const SIZE = 512
// the scale's sweep and its radii, in texels of the 512 px face (the dial disc is about 87 mm across)
const SWEEP_DEG = 270
const TICK_R = 196
const MAJOR_LEN = 30
const MID_LEN = 22
const MINOR_LEN = 13
const NUMBER_R = 136
const RED_BAND = [176, 200]
const FONT = 'Helvetica, Arial, sans-serif'

// The two faces the plant uses: span, the numbered, mid and minor steps, the red band's start (bar), and the size
// of the numbers (texels).
// Keep in step with GAUGE_FACES in parts/_shared/wtpInstruments.js.
const FACES = [
  { id: 'dial4bar', max: 4, major: 1, mid: 0.5, minor: 0.1, red: 2.0, digits: 0, numberPx: 46 },
  { id: 'dial16bar', max: 1.6, major: 0.2, mid: 0.1, minor: 0.05, red: 1.0, digits: 1, numberPx: 34 },
]

/**
 * Where the gauge's needle pivots on its dial texture, in texels of the upright face.
 * In: the gauge GLB's path. Out: { x, y } with y down the upright face (not the stored, flipped image).
 * Example: pivotTexel(GAUGE) is about { x: 255, y: 264 } for the downloaded gauge.
 */
async function pivotTexel(file) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() })
  const doc = await io.read(file)
  const root = doc.getRoot()
  const dial = root.listMeshes().flatMap((m) => m.listPrimitives()).find((p) => p.getMaterial()?.getName() === 'Dial')
  const pos = dial.getAttribute('POSITION')
  const uv = dial.getAttribute('TEXCOORD_0')
  // u and v are linear in x and y on the flat disc: fit each from its two extreme vertices
  const fit = (axis, ch) => {
    let lo = 0
    let hi = 0
    for (let i = 1; i < pos.getCount(); i++) {
      if (pos.getElement(i, [])[axis] < pos.getElement(lo, [])[axis]) lo = i
      if (pos.getElement(i, [])[axis] > pos.getElement(hi, [])[axis]) hi = i
    }
    const a = (uv.getElement(hi, [])[ch] - uv.getElement(lo, [])[ch]) / (pos.getElement(hi, [])[axis] - pos.getElement(lo, [])[axis])
    return (p) => uv.getElement(lo, [])[ch] + a * (p - pos.getElement(lo, [])[axis])
  }
  const u = fit(0, 0)
  const v = fit(1, 1)
  const t = root.listNodes().find((n) => n.getName() === 'Needle_3').getTranslation()
  return { x: u(t[0]) * SIZE, y: SIZE - v(t[1]) * SIZE }
}

/**
 * One dial face as SVG, upright (as seen from the front).
 * In: the face spec from FACES, the pivot texel. Out: the SVG text.
 * Example: faceSvg(FACES[0], pivot) gives the 0-4 bar face with its red band from 2 bar.
 */
function faceSvg(face, c) {
  const at = (value, r) => {
    const a = ((value / face.max - 0.5) * SWEEP_DEG * Math.PI) / 180
    return [c.x + r * Math.sin(a), c.y - r * Math.cos(a)]
  }
  const f = (n) => n.toFixed(2)
  const out = []
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">`)
  out.push(`<rect width="${SIZE}" height="${SIZE}" fill="#f4f3ef"/>`)
  // the red band: an annular sector from the alarm limit to full scale
  const [r0, r1] = RED_BAND
  const [ax0, ay0] = at(face.red, r1)
  const [ax1, ay1] = at(face.max, r1)
  const [bx1, by1] = at(face.max, r0)
  const [bx0, by0] = at(face.red, r0)
  const large = ((face.max - face.red) / face.max) * SWEEP_DEG > 180 ? 1 : 0
  out.push(`<path d="M ${f(ax0)} ${f(ay0)} A ${r1} ${r1} 0 ${large} 1 ${f(ax1)} ${f(ay1)} L ${f(bx1)} ${f(by1)} A ${r0} ${r0} 0 ${large} 0 ${f(bx0)} ${f(by0)} Z" fill="#c8141e"/>`)
  // the scale's arc and its ticks
  const [sx, sy] = at(0, TICK_R)
  const [ex, ey] = at(face.max, TICK_R)
  out.push(`<path d="M ${f(sx)} ${f(sy)} A ${TICK_R} ${TICK_R} 0 1 1 ${f(ex)} ${f(ey)}" fill="none" stroke="#111" stroke-width="3"/>`)
  const steps = Math.round(face.max / face.minor)
  for (let i = 0; i <= steps; i++) {
    const value = i * face.minor
    const isMajor = Math.abs(value / face.major - Math.round(value / face.major)) < 1e-6
    const isMid = !isMajor && Math.abs(value / face.mid - Math.round(value / face.mid)) < 1e-6
    const len = isMajor ? MAJOR_LEN : isMid ? MID_LEN : MINOR_LEN
    const [x0, y0] = at(value, TICK_R)
    const [x1, y1] = at(value, TICK_R - len)
    out.push(`<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" stroke="#111" stroke-width="${isMajor ? 6 : isMid ? 4 : 2.5}" stroke-linecap="butt"/>`)
    if (isMajor) {
      const [nx, ny] = at(value, NUMBER_R)
      const label = value.toFixed(face.digits).replace(/\.0$/, '')
      out.push(`<text x="${f(nx)}" y="${f(ny + face.numberPx * 0.35)}" font-family="${FONT}" font-size="${face.numberPx}" font-weight="bold" text-anchor="middle" fill="#111">${label}</text>`)
    }
  }
  // the unit, the accuracy class and the standard, as a real dial prints them
  out.push(`<text x="${f(c.x)}" y="${f(c.y + 62)}" font-family="${FONT}" font-size="40" font-weight="bold" text-anchor="middle" fill="#111">bar</text>`)
  out.push(`<text x="${f(c.x)}" y="${f(c.y + 100)}" font-family="${FONT}" font-size="26" text-anchor="middle" fill="#222">Cl. 1.6</text>`)
  out.push(`<text x="${f(c.x)}" y="${f(c.y + 128)}" font-family="${FONT}" font-size="20" text-anchor="middle" fill="#444">EN 837-1</text>`)
  out.push('</svg>')
  return out.join('\n')
}

const check = process.argv.includes('--check')
const pivot = await pivotTexel(GAUGE)
let stale = false
for (const face of FACES) {
  const png = await sharp(Buffer.from(faceSvg(face, pivot))).png().toBuffer()
  // the model's UVs put image row 0 at the bottom of the dial
  const webp = await sharp(png).flip().webp({ quality: 90 }).toBuffer()
  const name = `${createHash('sha256').update(webp).digest('hex')}.webp`
  const path = join(ASSETS, name)
  if (check) {
    if (!existsSync(path) || !readFileSync(path).equals(webp)) {
      console.log(`${face.id}: ${name} is missing or differs`)
      stale = true
    }
    continue
  }
  writeFileSync(path, webp)
  console.log(`${face.id}: assets/${name} (${webp.length} bytes, pivot ${pivot.x.toFixed(1)}, ${pivot.y.toFixed(1)})`)
}
if (stale) process.exit(1)
