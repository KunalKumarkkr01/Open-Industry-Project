// Screenshot a whole project, headless, from given camera poses: the plant inside its building, as the app shows it
// after File > Import, stopped or after running for a while.
//
//   node scripts/wtp/shot-scene.mjs <project-folder> --out <dir> --view <name>=<px>,<py>,<pz>,<tx>,<ty>,<tz> ...
//                                   [--run <seconds>] [--size <w>x<h>]
//
// The project folder is zipped as an .oip (its part.js sources and parts/_shared left out, as the app never reads
// them) and imported through the app's own import input, so the scene, its packages and its PLC program load as they
// do for a user. With --run the program and the simulation run for that many seconds (real time) before the shots,
// so lamps and live captions show running values. Each view is shot with e2e/_shot.mjs cleanShot() to
// <dir>/<name>.png.
// Exit 0 = shots written, 1 = load or render problem, 2 = usage.

/* global window */
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { zipSync } from 'fflate'

const USAGE = 'usage: node scripts/wtp/shot-scene.mjs <project-folder> --out <dir> --view <name>=px,py,pz,tx,ty,tz ... [--run <s>] [--size WxH]'
const usage = (msg) => {
  if (msg) console.error(msg)
  console.error(USAGE)
  process.exit(2)
}

const argv = process.argv.slice(2)
let folder = null
let outDir = null
let runS = 0
let size = [1600, 1000]
const views = []
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a === '--out') outDir = argv[++i]
  else if (a === '--run') runS = Number(argv[++i])
  else if (a === '--size') size = (argv[++i] ?? '').split('x').map(Number)
  else if (a === '--view') {
    const m = /^([\w-]+)=(.*)$/.exec(argv[++i] ?? '')
    const nums = m ? m[2].split(',').map(Number) : []
    if (!m || nums.length !== 6 || !nums.every(Number.isFinite)) usage('--view: expected name=px,py,pz,tx,ty,tz')
    views.push({ name: m[1], pose: { px: nums[0], py: nums[1], pz: nums[2], tx: nums[3], ty: nums[4], tz: nums[5] } })
  } else if (a.startsWith('--')) usage(`unknown option ${a}`)
  else folder = a
}
if (!folder || !outDir || views.length === 0 || !Number.isFinite(runS) || size.length !== 2) usage()
folder = resolve(folder)
outDir = resolve(outDir)

/**
 * The project folder as an .oip archive: every file the app reads, part sources and shared modules left out.
 * In: the folder. Out: a Buffer. Example: page.setInputFiles(input, { name: 'p.oip', buffer: zipProject(dir) }).
 */
function zipProject(dir) {
  const files = {}
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n)
      if (statSync(p).isDirectory()) {
        if (n !== '_shared' && n !== 'shots') walk(p)
      } else if (n !== 'part.js') files[relative(dir, p).replace(/\\/g, '/')] = new Uint8Array(readFileSync(p))
    }
  }
  walk(dir)
  return Buffer.from(zipSync(files))
}

const { startServer } = await import('../../e2e/_server.mjs')
const { cleanShot } = await import('../../e2e/_shot.mjs')
const { chromium } = await import('playwright')

const errors = []
const benign = (s) => /GLTFLoader: Couldn't load texture|Download the React DevTools|\[vite\]/.test(s)
const { port, vite } = await startServer({ quiet: true })
let browser
let failed = false
try {
  mkdirSync(outDir, { recursive: true })
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } })
  page.on('pageerror', (e) => !benign(String(e)) && errors.push(`pageerror: ${String(e)}`))
  page.on('console', (m) => m.type() === 'error' && !benign(m.text()) && errors.push(`console: ${m.text()}`))
  page.on('dialog', (d) => void (d.type() === 'confirm' ? d.accept() : d.dismiss()))
  const waitFor = (fn, arg = null, timeout = 180000) => page.waitForFunction(fn, arg, { timeout, polling: 100 })
  await page.goto(`http://localhost:${port}/app/`)
  await waitFor(() => !!(window.__oip?.store && window.__oip.view && window.__oip.controller))
  const name = JSON.parse(readFileSync(join(folder, 'project.json'), 'utf8')).name
  await page.setInputFiles('[data-testid="project-import"]', { name: 'project.oip', mimeType: 'application/zip', buffer: zipProject(folder) })
  await waitFor((n) => window.__oip?.store?.getState().projectName === n, name)
  await waitFor(() => window.__oip?.assetsBusy?.() === false)
  await page.waitForTimeout(2000)
  if (runS > 0) {
    await page.evaluate(() => window.__oip.controller.run())
    await page.waitForTimeout(runS * 1000)
  }
  for (const v of views) {
    await page.evaluate((pose) => {
      const view = window.__oip.view
      if (view.controls) view.controls.minDistance = 0.05
      view.camera.near = 0.02
      view.camera.updateProjectionMatrix()
      view.setCameraPose(pose, { instant: true })
    }, v.pose)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await page.waitForTimeout(800)
    const file = join(outDir, `${v.name}.png`)
    await cleanShot(page, file)
    console.log(file)
  }
} catch (e) {
  failed = true
  errors.push(`script: ${e.message}`)
} finally {
  await browser?.close().catch(() => {})
  vite.kill()
}
console.log(`${failed || errors.length ? '✗' : '✓'} ${views.length} view(s), ${errors.length} error(s)`)
for (const e of errors.slice(0, 10)) console.log(`    ✗ ${e}`)
process.exit(failed || errors.length ? 1 : 0)
