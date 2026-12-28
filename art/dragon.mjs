// Draws every dragon frame as SVG. One frame is a 320x320 box with the ground at y=286.
export const ELEMENTS = ['fire', 'water', 'earth', 'wind', 'light', 'dark']
export const STAGES = ['baby', 'teen', 'adult']
export const PAL = {
  fire: { a: '#ff9a5c', b: '#f0512d', c: '#b52a1c', line: '#5c1512', belly: '#ffe3b0', wing: '#ffb347', eye: '#d9480f', glow: '#ffb02e', horn: '#fff0d0' },
  water: { a: '#7fd4ff', b: '#2f9be8', c: '#1c62b8', line: '#0f2f63', belly: '#e2f7ff', wing: '#8be9f5', eye: '#1b6fd0', glow: '#5fd0ff', horn: '#eafcff' },
  earth: { a: '#a9d86e', b: '#5fa83f', c: '#38752f', line: '#22401c', belly: '#f3ebc3', wing: '#c98f4e', eye: '#7a4a1c', glow: '#b6e35a', horn: '#d9b88a' },
  wind: { a: '#c9fbe9', b: '#6fd9c1', c: '#38a596', line: '#17524f', belly: '#ffffff', wing: '#f3fffb', eye: '#128a7c', glow: '#a5ffe6', horn: '#f6fffc' },
  light: { a: '#fff0a8', b: '#ffc93c', c: '#e2951b', line: '#6b3f0c', belly: '#fffbe8', wing: '#fff7cf', eye: '#c26a00', glow: '#fff08a', horn: '#ffffff' },
  dark: { a: '#a884f0', b: '#6a3fc4', c: '#432189', line: '#1d0d45', belly: '#e2d3ff', wing: '#8a3fb8', eye: '#c0267e', glow: '#c98bff', horn: '#f0dcff' },
  egg: { a: '#fffaf0', b: '#efe0c8', c: '#cbb592', line: '#5d4a34', belly: '#fff', wing: '#fff', eye: '#333', glow: '#ffe9a8', horn: '#fff' },
}
const S = {
  baby: { hr: 62, hy: 164, br: [42, 40], by: 238, wing: 0.42, horn: 0.35, tail: 0.6, leg: 0.8, eye: 1.08 },
  teen: { hr: 54, hy: 128, br: [48, 54], by: 224, wing: 0.78, horn: 0.75, tail: 0.85, leg: 1, eye: 0.95 },
  adult: { hr: 49, hy: 92, br: [58, 72], by: 208, wing: 1.0, horn: 1.15, tail: 1.1, leg: 1.2, eye: 0.84 },
}
const f = (n) => Math.round(n * 100) / 100
export const at = (x, y, body, r = 0, sx = 1, sy = sx, o = 1) =>
  `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r)}) scale(${f(sx)} ${f(sy)})"${o < 1 ? ` opacity="${f(Math.max(0, o))}"` : ''}>${body}</g>`
const mirror = (s) => `<g transform="scale(-1 1)">${s}</g>`

export function defs(k) {
  const p = PAL[k]
  return `<radialGradient id="${k}B" cx=".38" cy=".25" r=".85"><stop offset="0" stop-color="${p.a}"/><stop offset=".55" stop-color="${p.b}"/><stop offset="1" stop-color="${p.c}"/></radialGradient>
<linearGradient id="${k}W" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="${p.wing}"/><stop offset="1" stop-color="${p.c}"/></linearGradient>
<linearGradient id="${k}Y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${p.belly}"/></linearGradient>
<radialGradient id="${k}G"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${p.glow}" stop-opacity=".85"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>`
}

function wing(k, s, ang) {
  const p = PAL[k], st = `fill="url(#${k}W)" stroke="${p.line}" stroke-width="${f(4.5 / Math.max(s, 0.5))}" stroke-linejoin="round"`
  const bone = `fill="none" stroke="${p.line}" stroke-opacity=".45" stroke-width="${f(3 / Math.max(s, 0.5))}" stroke-linecap="round"`
  const shape = {
    wind: `<path ${st} d="M0 0C10-50 50-88 112-92C108-78 100-70 92-64C104-62 110-58 114-50C100-42 92-38 84-38C92-32 96-26 98-16C82-12 72-12 62-16C66-8 66 0 64 8C36 14 12 14 0 0Z"/><path ${bone} d="M12-8C30-44 58-66 90-80M22-4C44-28 66-42 92-50M30 0C46-14 62-22 80-26"/>`,
    light: `<path ${st} d="M0 0C6-56 48-96 104-106C104-88 98-76 88-66C98-64 104-58 106-48C94-40 84-36 74-36C80-28 80-20 78-10C62-8 52-10 44-14C44-4 40 4 34 10C16 14 6 10 0 0Z"/><path ${bone} d="M10-10C24-48 52-74 86-90M18-8C36-34 58-46 84-52M24-4C36-16 48-22 62-24"/>`,
    water: `<path ${st} d="M0 0C14-46 52-78 108-78C102-60 104-46 112-32C94-32 84-24 82-8C66-14 54-8 48 8C28 10 10 10 0 0Z"/><path ${bone} d="M8-6C34-40 64-60 98-72M12-2C44-22 72-30 98-34M14 2C34-8 52-12 72-12"/>`,
  }[k] ?? `<path ${st} d="M0 0C8-50 44-90 96-104C98-96 102-90 110-86C104-70 104-54 114-38C96-40 84-32 80-16C66-24 54-18 46 0C30-4 12 8 0 0Z"/><path ${bone} d="M6-8C30-50 60-80 98-98M8-6C44-44 80-56 104-46M10-4C36-26 58-30 76-22"/>`
  return at(0, 0, shape, ang, s)
}
function tip(k) {
  const p = PAL[k], l = `stroke="${p.line}" stroke-width="4" stroke-linejoin="round"`
  return {
    fire: `<path ${l} fill="#ffb02e" d="M-12 8C-24-10-10-22-8-40C4-32 6-24 8-18C12-22 13-27 12-32C26-14 22 4 10 10Z"/><path fill="#fff0a0" d="M-5 6C-10-6-2-12 0-20C8-10 10 2 4 7Z"/>`,
    water: `<path ${l} fill="${p.wing}" d="M0 8C-22 2-30-14-30-32C-16-30-6-24 0-14C6-24 16-30 30-32C30-14 22 2 0 8Z"/>`,
    earth: `<path ${l} fill="#7cc142" d="M0 10C-24-4-22-28 0-42C22-28 24-4 0 10Z"/><path d="M0 6V-30" stroke="${p.line}" stroke-opacity=".5" stroke-width="3"/>`,
    wind: `<path ${l} fill="#fff" d="M-8 8C-26-2-24-28-4-34C14-38 24-22 14-12C8-6-2-10 0-18C-12-10-4 6 10 6C6 12-4 12-8 8Z"/>`,
    light: `<path ${l} fill="#fff3a0" d="M0-40L9-20L30-18L14-4L19 16L0 6L-19 16L-14-4L-30-18L-9-20Z"/>`,
    dark: `<path ${l} fill="#c98bff" d="M0 10C-8-2-26-4-28-22C-16-22-10-18-6-14C-6-24-2-32 4-40C8-30 10-22 8-14C14-18 22-20 30-18C26-2 10-2 0 10Z"/>`,
  }[k]
}
function crest(k, h) {
  const p = PAL[k], l = `stroke="${p.line}" stroke-width="4" stroke-linejoin="round"`
  const horn = (d, fill = p.horn) => `<path ${l} fill="${fill}" d="${d}"/>`
  const pair = (s, x, y, r) => at(x, y, s, r, h) + mirror(at(x, y, s, r, h))
  return {
    fire: pair(horn('M-10 6C-8-18 2-36 18-50C20-28 18-8 10 8Z'), 30, -46, 12) + at(0, -54, tip('fire'), 0, 0.5 + h * 0.5),
    water: pair(horn('M-6 14C4-14 24-30 52-36C46-24 46-16 50-8C40-6 36 0 38 10C22 8 8 16-6 14Z', p.wing), 46, -22, 0) + at(0, -56, horn('M-10 8C-10-12 0-28 14-38C16-20 14-6 10 8Z', p.wing), 0, 0.5 + h * 0.5),
    earth: pair(horn('M-10 6C-14-14-8-30 8-40C10-32 16-26 26-26C24-8 18 2 10 8Z'), 32, -44, 10) + at(0, -56, `<path ${l} fill="#8ed14f" d="M0 6C-22 2-28-14-26-28C-10-26-2-18 0-6C2-18 12-28 28-30C28-14 20 2 0 6Z"/>`, 0, 0.55 + h * 0.4),
    wind: pair(horn('M-8 8C-10-18 6-40 34-46C26-34 24-26 26-18C18-14 12-4 10 8Z', '#fff'), 34, -42, 14) + at(0, -56, tip('wind'), 0, 0.45 + h * 0.4),
    light: pair(horn('M-8 6C-10-20-4-40 6-56C14-38 14-14 10 6Z'), 30, -46, 22) + at(0, -62, tip('light'), 0, 0.35 + h * 0.35),
    dark: pair(horn('M-10 8C-22-14-10-44 22-46C10-36 10-26 18-22C28-18 30-28 26-34C42-18 28 6 10 8Z'), 32, -40, 4) + at(0, -30, `<path fill="#ffe08a" stroke="${p.line}" stroke-width="3" d="M8-12A13 13 0 1 0 8 12A10 10 0 1 1 8-12Z"/>`, -20, 0.7),
  }[k]
}
function eye(k, mode, look, side) {
  const p = PAL[k], L = `fill="none" stroke="${p.line}" stroke-width="5.5" stroke-linecap="round"`
  if (mode === 'happy') return `<path ${L} d="M-12 5Q0-13 12 5"/>`
  if (mode === 'blink') return `<path ${L} d="M-12 1Q0 8 12 1"/>`
  if (mode === 'dizzy') return `<path ${L} d="M-9-9L9 9M9-9L-9 9"/>`
  if (mode === 'squeeze') return `<path ${L} d="${side > 0 ? 'M10-9L-8 0L10 9' : 'M-10-9L8 0L-10 9'}"/>`
  const wide = mode === 'wide' ? 1.14 : 1
  return at(0, 0, `<ellipse rx="13.5" ry="17" fill="#fff" stroke="${p.line}" stroke-width="4"/><ellipse cx="${f(look[0] * 4)}" cy="${f(look[1] * 5 + 1)}" rx="10" ry="${mode === 'wide' ? 10 : 13}" fill="${p.eye}"/><ellipse cx="${f(look[0] * 4)}" cy="${f(look[1] * 5 + 2)}" rx="6" ry="8" fill="${p.line}"/><circle cx="${f(look[0] * 4 - 4)}" cy="${f(look[1] * 5 - 6)}" r="4.4" fill="#fff"/><circle cx="${f(look[0] * 4 + 4)}" cy="${f(look[1] * 5 + 7)}" r="2.2" fill="#fff"/>${mode === 'angry' ? `<path d="M${side * 15}-22L${-side * 12}-10" stroke="${p.line}" stroke-width="6" stroke-linecap="round"/>` : ''}`, 0, wide)
}

export const REST = { x: 0, y: 0, sx: 1, sy: 1, rot: 0, head: 0, headY: 0, jaw: 0, eyes: 'open', look: [0, 0], wing: 0, tail: 0, arms: 0, puff: 0, blush: 0.5 }

// Where the mouth is, so food and effects can meet it.
export const mouth = (stage, pose = {}) => {
  const q = { ...REST, ...pose }
  return [160 + q.x, S[stage].hy + S[stage].hr * 0.42 + q.y + q.headY]
}
export const middle = (stage) => (S[stage] ? (S[stage].hy + S[stage].by) / 2 : 200)

export function dragon(k, stage, pose = {}) {
  const q = { ...REST, ...pose }, s = S[stage], p = PAL[k]
  const L = `stroke="${p.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`, B = `fill="url(#${k}B)"`
  const [bx, by] = s.br, t = s.tail
  // the body hangs from the ground point so squash keeps the feet planted
  const G = 286, y = (v) => v - G
  const tail = at(bx * 0.55, y(s.by + by * 0.55), at(0, 0, `<path ${B} ${L} d="M-10-14C26-6 52-10 66-38C70-50 68-60 62-70C80-62 90-42 84-22C74 14 28 28-14 20Z"/>${at(64, -68, tip(k), 6, 0.95)}`, q.tail, t))
  const w = at(bx * 0.6, y(s.by - by * 0.45), wing(k, s.wing, -q.wing))
  const foot = `<ellipse ${B} ${L} rx="${f(21 * s.leg)}" ry="${f(13 * s.leg)}"/><path d="M-8 4v6M1 5v6M10 4v6" stroke="${p.horn}" stroke-width="4.5" stroke-linecap="round" transform="scale(${s.leg})"/>`
  const feet = at(-bx * 0.62, y(276), foot) + at(bx * 0.62, y(276), foot)
  const bands = [0.1, 0.38, 0.64].map((v) => `<path d="M${f(-bx * 0.42)} ${f(by * v)}Q0 ${f(by * v + 9)} ${f(bx * 0.42)} ${f(by * v)}" fill="none" stroke="${p.c}" stroke-opacity=".32" stroke-width="3.5" stroke-linecap="round"/>`).join('')
  const thigh = stage === 'adult' ? at(-bx * 0.7, y(254), `<ellipse ${B} ${L} rx="24" ry="30"/>`, 12) + at(bx * 0.7, y(254), `<ellipse ${B} ${L} rx="24" ry="30"/>`, -12) : ''
  const body = at(0, y(s.by), `<ellipse ${B} ${L} rx="${bx}" ry="${by}"/><ellipse cy="${f(by * 0.2)}" rx="${f(bx * 0.64)}" ry="${f(by * 0.74)}" fill="url(#${k}Y)"/>${bands}`)
  const arm = `<path ${B} ${L} d="M-9-6C-18 10-20 24-14 34C-8 42 6 40 9 30C11 18 10 4 8-6Z"/><path d="M-11 34v5M-3 37v5M5 34v5" stroke="${p.horn}" stroke-width="4" stroke-linecap="round"/>`
  const as = 0.62 + s.leg * 0.32
  const arms = mirror(at(bx * 0.82, y(s.by - by * 0.3), arm, -18 - q.arms * 130, as)) + at(bx * 0.82, y(s.by - by * 0.3), arm, -18 - q.arms * 130, as)
  const gem = stage === 'adult' ? at(0, y(s.by - by * 0.52), `<path d="M0-17L14-4L0 19L-14-4Z" fill="${p.glow}" stroke="${p.line}" stroke-width="4" stroke-linejoin="round"/><path d="M0-12L-8-4L0 0Z" fill="#fff" opacity=".8"/>`) : ''
  const r = s.hr, u = r / 54
  const jaw = Math.max(0, q.jaw)
  const lips = jaw > 0.05
    ? `<path d="M-22 ${20}Q0 ${26} 22 20C24 ${f(24 + 34 * jaw)}-24 ${f(24 + 34 * jaw)}-22 20Z" fill="#6b1230" stroke="${p.line}" stroke-width="4.5" stroke-linejoin="round"/><ellipse cy="${f(24 + 19 * jaw)}" rx="${f(12)}" ry="${f(6 * jaw + 1)}" fill="#ff7d93"/><path d="M-15 21l4 9l5-8zM15 21l-4 9l-5-8z" fill="#fff"/>`
    : `<path d="M-15 21Q-7 29 0 22Q7 29 15 21" fill="none" stroke="${p.line}" stroke-width="4.5" stroke-linecap="round"/><path d="M-13 23l3 7l4-6z" fill="#fff"/>`
  const pf = q.puff * 9
  const cheeks = stage === 'adult' ? [`M-56 2L-74-4L-60 14L-72 22L-50 24Z`] : []
  const headIn = `${at(0, 0, crest(k, s.horn))}
${cheeks.map((d) => { const c = `<path d="${d}" fill="${p.c}" ${L}/>`; return c + mirror(c) }).join('')}
<path ${B} ${L} d="M0-54C34-54 57-30 ${57 + pf} 2C${57 + pf} 32 32 46 0 46C-32 46 ${-57 - pf} 32 ${-57 - pf} 2C-57-30-34-54 0-54Z"/>
<path d="M-34-34C-24-46-8-49 6-47C-6-42-22-36-31-24C-36-20-40-28-34-34Z" fill="#fff" opacity=".4"/>
<ellipse cy="20" rx="${f(32 + pf * 0.6)}" ry="21" fill="url(#${k}Y)"/>
<ellipse cx="-9" cy="9" rx="3" ry="2.4" fill="${p.line}"/><ellipse cx="9" cy="9" rx="3" ry="2.4" fill="${p.line}"/>
<ellipse cx="-39" cy="17" rx="9" ry="6" fill="#ff6f8f" opacity="${q.blush}"/><ellipse cx="39" cy="17" rx="9" ry="6" fill="#ff6f8f" opacity="${q.blush}"/>
${at(-26, -8, eye(k, q.eyes, q.look, -1), 0, s.eye)}${at(26, -8, eye(k, q.eyes, q.look, 1), 0, s.eye)}${lips}`
  const neck = stage === 'adult' ? `<path ${B} ${L} d="M-26 ${y(s.by - by * 0.5)}L-20 ${y(s.hy + 26)}H20L26 ${y(s.by - by * 0.5)}Z"/>` : ''
  const head = at(0, y(s.hy + r * 0.6) + q.headY, at(0, -r * 0.6, headIn, 0, u), q.head)
  const shadow = `<ellipse cx="${160 + q.x}" cy="289" rx="${f((bx + 26) * (1 - Math.min(0.5, -q.y / 120)))}" ry="9" fill="#000" opacity="${f(0.22 * (1 - Math.min(0.7, -q.y / 90)))}"/>`
  return shadow + at(160 + q.x, G + q.y, tail + mirror(w) + w + thigh + feet + body + neck + gem + arms + head, q.rot, q.sx, q.sy)
}

export function egg(o = {}) {
  const q = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, crack: 0, look: null, ...o }, p = PAL.egg
  const spots = [['fire', -26, -96, 13], ['water', 30, -78, 15], ['earth', -34, -48, 11], ['wind', 10, -118, 10], ['light', 24, -34, 12], ['dark', -6, -62, 9]]
    .map(([k, x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.12}" fill="${PAL[k].b}" opacity=".85"/><ellipse cx="${x - r * 0.3}" cy="${y - r * 0.35}" rx="${r * 0.3}" ry="${r * 0.34}" fill="#fff" opacity=".6"/>`).join('')
  const n = Math.round(q.crack * 7)
  const pts = [[-58, -66], [-38, -82], [-24, -62], [-6, -84], [12, -62], [30, -82], [58, -66]].slice(0, n)
  const crack = n > 1 ? `<path d="M${pts.map((a) => a.join(' ')).join('L')}" fill="none" stroke="${p.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>` : ''
  const peep = q.look ? `<path d="M-30-60L-16-74L0-62L16-76L30-60L18-44H-18Z" fill="#2a1a20"/><circle cx="-10" cy="-58" r="6" fill="#fff"/><circle cx="10" cy="-58" r="6" fill="#fff"/><circle cx="${-10 + q.look * 2}" cy="-57" r="3" fill="#222"/><circle cx="${10 + q.look * 2}" cy="-57" r="3" fill="#222"/>` : ''
  return `<ellipse cx="${160 + q.x}" cy="289" rx="${f(52 * (1 + q.y / 120))}" ry="9" fill="#000" opacity=".2"/>` +
    at(160 + q.x, 288 + q.y, `<path d="M0-148C40-148 62-88 62-54C62-18 36 0 0 0C-36 0-62-18-62-54C-62-88-40-148 0-148Z" fill="url(#eggB)" stroke="${p.line}" stroke-width="5"/>${spots}<path d="M-36-92C-32-114-20-130-6-134C-14-118-24-104-28-88Z" fill="#fff" opacity=".7"/>${crack}${peep}`, q.rot, q.sx, q.sy)
}
export function shell(top) { // the two halves after hatching
  const p = PAL.egg
  return top
    ? `<path d="M-58 14L-38-4L-24 16L-6-6L12 16L30-4L58 14C54-34 32-70 0-70C-32-70-54-34-58 14Z" fill="url(#eggB)" stroke="${p.line}" stroke-width="5" stroke-linejoin="round"/>`
    : `<path d="M-62-46L-40-62L-24-42L-6-64L12-42L30-62L62-46C62-14 36 0 0 0C-36 0-62-14-62-46Z" fill="url(#eggB)" stroke="${p.line}" stroke-width="5" stroke-linejoin="round"/>`
}
export function rune(k, r = 20) { // food
  const p = PAL[k], g = {
    fire: 'M0-12C9-3 9 9 0 11C-9 9-8-1-3-4C-3 0 0 0 0-12Z', water: 'M0-12C8-2 9 3 7 7C4 13-4 13-7 7C-9 3-8-2 0-12Z', earth: 'M0 11C-13 3-10-10 0-12C10-10 13 3 0 11Z',
    wind: 'M-10 4H4A5 5 0 1 0 0-5M-10-3H-3M-8 10H8', light: 'M0-12L3-4L11-4L5 2L7 10L0 5L-7 10L-5 2L-11-4L-3-4Z', dark: 'M4-11A11 11 0 1 0 9 8A9 9 0 1 1 4-11Z',
  }[k]
  return `<g transform="scale(${f(r / 20)})"><circle r="20" fill="url(#${k}B)" stroke="${p.line}" stroke-width="4"/><path d="${g}" fill="${k === 'wind' ? 'none' : '#fff'}" stroke="${k === 'wind' ? '#17524f' : 'none'}" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="-7" cy="-11" rx="6" ry="3.5" fill="#fff" opacity=".6" transform="rotate(-30 -7 -11)"/></g>`
}
