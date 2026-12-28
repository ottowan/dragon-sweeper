// Bakes the sprite sheets. node bake.mjs <package.json of a project with playwright> <out dir>
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ELEMENTS, STAGES, defs } from './dragon.mjs'
import { DRAGON, EGG, EVOLVE, SKILL } from './moves.mjs'
const { chromium } = createRequire(process.argv[2])('playwright')
const out = process.argv[3], SIZE = 256
mkdirSync(out, { recursive: true })
// a loop never repeats its first frame; a one-shot clip ends exactly on its last
const LOOP = new Set(['idle', 'happy', 'win', 'peek'])
const rows = (set, n, arg) => Object.entries(set).map(([name, make]) => ({ name, loop: LOOP.has(name), draw: arg ? make(...arg) : make, n }))
const sheets = { egg: rows(EGG, 12), skills: rows(SKILL, 16) }
for (const k of ELEMENTS) {
  for (const s of STAGES) sheets[`${k}-${s}`] = rows(DRAGON, 12, [k, s])
  sheets[`${k}-evolve`] = rows(EVOLVE, 16, [k])
}
const head = `<defs><clipPath id="cell"><rect width="320" height="320"/></clipPath><filter id="white"><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 .92 0 0 0 1 0"/></filter>${['egg', ...ELEMENTS].map(defs).join('')}</defs>`
const br = await chromium.launch({ channel: 'chrome' })
const manifest = { size: SIZE, sheets: {} }
const jobs = Object.entries(sheets)
await Promise.all([0, 1, 2, 3].map(async () => {
  const pg = await br.newPage()
  for (let j; (j = jobs.shift()); ) {
    const [name, list] = j, n = list[0].n, w = n * SIZE, h = list.length * SIZE
    let b = ''
    list.forEach((r, y) => { for (let x = 0; x < n; x++) b += `<g transform="translate(${x * 320} ${y * 320})" clip-path="url(#cell)"><g transform="translate(160 288) scale(.85) translate(-160 -288)">${r.draw(x / (r.loop ? n : n - 1))}</g></g>` })
    if (/NaN|undefined/.test(b)) throw new Error('bad number in ' + name)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${n * 320} ${list.length * 320}">${head}${b}</svg>`
    const data = await pg.evaluate(async ([svg, w, h]) => {
      const bad = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror')
      if (bad) throw new Error(bad.textContent.slice(0, 300))
      const i = new Image(); i.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); await i.decode()
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, 0, 0)
      return c.toDataURL('image/png')
    }, [svg, w, h])
    writeFileSync(join(out, name + '.png'), Buffer.from(data.split(',')[1], 'base64'))
    manifest.sheets[name] = { frames: n, rows: Object.fromEntries(list.map((r, y) => [r.name, { row: y, loop: r.loop }])) }
  }
}))
manifest.sheets = Object.fromEntries(Object.entries(manifest.sheets).sort())
writeFileSync(join(out, 'sprites.json'), JSON.stringify(manifest, null, 1))
await br.close()
