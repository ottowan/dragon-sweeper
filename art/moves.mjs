// Every animation: a function from time t (0..1) to one 320x320 SVG frame.
import { PAL, at, dragon, egg, shell, rune, mouth, middle } from './dragon.mjs'
const { sin, cos, PI, min, max, abs } = Math
const T = 2 * PI
const wave = (t, n = 1, o = 0) => sin((t * n + o) * T)
const clamp = (v) => max(0, min(1, v))
const seg = (t, a, b) => clamp((t - a) / (b - a)) // progress of a part of the clip
const ease = (v) => v * v * (3 - 2 * v)
const hump = (v) => sin(clamp(v) * PI)
const lerp = (a, b, v) => a + (b - a) * v
const f = (n) => n.toFixed(1)
const spark = (x, y, r, c, o = 1) => at(x, y, `<path d="M0-10Q1.5-1.5 10 0Q1.5 1.5 0 10Q-1.5 1.5-10 0Q-1.5-1.5 0-10Z" fill="${c}" stroke="#fff" stroke-width="1.5"/>`, 0, r / 10, r / 10, o)
const heart = (x, y, r, o) => at(x, y, `<path d="M0 9C-18-3-9-14 0-5C9-14 18-3 0 9Z" fill="#ff5d86" stroke="#7a1235" stroke-width="2.5"/>`, 0, r, r, o)
const glow = (k, x, y, r, o) => (o > 0.01 ? `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(min(r, 322 - y))}" fill="url(#${k}G)" opacity="${clamp(o).toFixed(2)}"/>` : '')
const puff = (x, y, r, c, o) => (o > 0.01 && r > 0 ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}" opacity="${clamp(o).toFixed(2)}"/>` : '')

// One dragon: (element, stage) => t => frame
export const DRAGON = {
  idle: (k, s) => (t) => dragon(k, s, { sy: 1 + 0.018 * wave(t), sx: 1 - 0.012 * wave(t), headY: -2 * wave(t, 1, -0.12), tail: 7 * wave(t), wing: 6 * wave(t, 1, 0.2), eyes: t > 0.72 && t < 0.86 ? 'blink' : 'open' }),
  eat: (k, s, food = k) => (t) => {
    const come = seg(t, 0, 0.36), chew = seg(t, 0.42, 0.78), yum = seg(t, 0.78, 1)
    const open = t < 0.36 ? ease(seg(t, 0.02, 0.24)) : t < 0.44 ? 1 - seg(t, 0.36, 0.42) : 0
    const c = chew > 0 && chew < 1 ? abs(sin(chew * 3 * PI)) : 0
    const q = { jaw: open, arms: 0.45 * open + 0.6 * hump(yum), puff: c * 0.9, sy: 1 - 0.045 * c + 0.05 * open + 0.05 * hump(yum), sx: 1 + 0.03 * c - 0.02 * open, y: -16 * hump(yum), eyes: t < 0.36 ? 'open' : 'happy', look: [0, t < 0.36 ? -1 + 1.8 * come : 0], tail: 12 * wave(t, 2), wing: 10 * open + 22 * hump(yum), blush: 0.5 + 0.4 * chew }
    const [mx, my] = mouth(s, q)
    let o = dragon(k, s, q)
    if (come < 1) o += at(lerp(268, mx, ease(come)), lerp(70, my + 8, come) - 70 * hump(come), rune(food), come * 300, lerp(1.1, 0.5, seg(come, 0.7, 1)))
    if (chew > 0 && chew < 1) for (let i = 0; i < 5; i++) o += puff(mx + (i - 2) * 13 * (0.6 + chew), my + 12 + 40 * ((chew * 1.6 + i * 0.23) % 1), 3.4, PAL[food].b, 1 - ((chew * 1.6 + i * 0.23) % 1))
    if (yum > 0) o += heart(mx + 58, my - 50 - 30 * yum, 1 + 0.5 * hump(yum), 1 - yum * 0.6) + heart(mx - 60, my - 38 - 24 * yum, 0.8 * hump(yum) + 0.2, 1 - yum * 0.6)
    return o
  },
  happy: (k, s) => (t) => {
    const h = abs(sin(t * T)), land = 1 - min(1, h * 3)
    return dragon(k, s, { y: -30 * h, sy: 1 + 0.05 * h - 0.09 * land, sx: 1 - 0.03 * h + 0.07 * land, eyes: 'happy', jaw: 0.55, arms: 0.7 + 0.25 * h, wing: 24 * h, tail: 14 * wave(t, 2), head: 5 * wave(t), blush: 0.9 })
  },
  bomb: (k, s) => (t) => {
    const hit = seg(t, 0.12, 0.3), m = middle(s), daze = seg(t, 0.3, 1)
    const q = t < 0.12 ? { eyes: 'wide', jaw: 0.5, arms: 0.7, sy: 1.05 } : { eyes: 'dizzy', jaw: 0.35 * (1 - daze) + 0.1, sy: 1 - 0.16 * hump(hit), sx: 1 + 0.12 * hump(hit), rot: 7 * wave(daze, 1.5) * (1 - daze * 0.6), head: 9 * wave(daze, 1.5, 0.1), arms: 0.35 * (1 - hit), wing: -14 * hit, tail: -10, blush: 0.2 }
    let o = dragon(k, s, q)
    if (hit > 0 && t < 0.42) {
      const b = seg(t, 0.12, 0.42)
      o += `<path transform="translate(160 ${m}) rotate(${b * 30}) scale(${f(40 + 95 * ease(b))})" d="${Array.from({ length: 24 }, (_, i) => `${i ? 'L' : 'M'}${(cos((i / 24) * T) * (i % 2 ? 0.62 : 1)).toFixed(3)} ${(sin((i / 24) * T) * (i % 2 ? 0.62 : 1)).toFixed(3)}`).join('')}Z" fill="#ff7a1a" stroke="#fff3b0" stroke-width=".08" opacity="${(1 - b * b).toFixed(2)}"/>`
      o += puff(160, m, 34 + 46 * b, '#fff4b8', 1 - b)
    }
    for (let i = 0; i < 6; i++) { const a = seg(t, 0.2 + i * 0.02, 1); if (a > 0) o += puff(160 + cos(i * 1.05) * (40 + 62 * a), m + 20 + sin(i * 1.05) * 40 - 60 * a, 13 + 12 * a, '#4c4652', 0.6 * (1 - a)) }
    if (daze > 0) for (let i = 0; i < 3; i++) { const a = (daze * 1.5 + i / 3) * T, y = mouth(s, { x: 0, y: 0, headY: 0 })[1] - (s === 'baby' ? 100 : 88); o += spark(160 + cos(a) * 50, max(14, y) + sin(a) * 11, 9, '#ffd84a', min(1, daze * 5)) }
    return o
  },
  frozen: (k, s) => (t) => {
    const g = ease(seg(t, 0, 0.35)), shiver = t > 0.35 ? wave(t, 12) * 1.6 : 0, [, my] = mouth(s), h = s === 'adult' ? 246 : s === 'teen' ? 218 : 194
    let o = dragon(k, s, { x: shiver, eyes: t < 0.18 ? 'wide' : 'squeeze', arms: 0.15, sy: 1 - 0.03 * g, blush: 0.15 })
    o += `<g opacity="${(0.62 * g).toFixed(2)}"><path d="M78 288L64 ${288 - h * 0.55}L92 ${288 - h * 0.93}L160 ${288 - h}L230 ${288 - h * 0.9}L256 ${288 - h * 0.5}L242 288Z" fill="#a8e6ff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="M92 ${288 - h * 0.93}L116 ${288 - h * 0.6}L100 288M230 ${288 - h * 0.9}L214 ${288 - h * 0.55}L226 288M116 ${288 - h * 0.6}L160 ${288 - h}" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M130 ${288 - h * 0.86}L112 ${288 - h * 0.66}M146 ${288 - h * 0.86}L118 ${288 - h * 0.55}" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g>`
    o += at(160, my + 6, `<path d="M-34-9H34L28 15H-28Z" fill="#dff6ff" stroke="#3f8fc2" stroke-width="4" stroke-linejoin="round"/><path d="M-22 15l5 16l6-16M-4 15l5 22l6-22M14 15l4 13l6-13" fill="#dff6ff" stroke="#3f8fc2" stroke-width="3.5" stroke-linejoin="round"/>`, 0, 0.8 * g + 0.01)
    for (let i = 0; i < 6; i++) { const a = (t + i / 6) % 1; o += at(56 + i * 42 + 8 * wave(a), 40 + 230 * a, '<path d="M0-9V9M-8-4.5L8 4.5M-8 4.5L8-4.5" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>', a * 180, 0.9, 0.9, g * hump(a)) }
    return o
  },
  win: (k, s) => (t) => {
    const top = { baby: 88, teen: 60, adult: 34 }[s]
    let o = glow(k, 160, middle(s), 150, 0.6 + 0.2 * wave(t))
    o += dragon(k, s, { y: -8 + -8 * wave(t), eyes: 'happy', jaw: 0.75 + 0.2 * wave(t, 2), arms: 1, wing: 18 + 16 * wave(t, 2), tail: 14 * wave(t, 2), head: 4 * wave(t), blush: 0.9 })
    o += at(160, top - 8 - 8 * wave(t), '<path d="M-28 12L-34-18L-15-5L0-28L15-5L34-18L28 12Z" fill="#ffd23f" stroke="#7a4a08" stroke-width="5" stroke-linejoin="round"/><circle cy="0" r="5" fill="#ff4f7b"/>', 4 * wave(t))
    for (let i = 0; i < 12; i++) { const a = (t + i * 0.37) % 1; o += at(18 + ((i * 67) % 288), 10 + 270 * a, `<rect x="-5" y="-3.5" width="10" height="7" rx="1.5" fill="${['#ff5d86', '#ffd23f', '#5fd0ff', '#8be36a', '#c98bff'][i % 5]}"/>`, a * 540 + i * 40, 1, max(0.2, abs(wave(a, 2))), hump(a) * 1.4 > 1 ? 1 : hump(a) * 1.4) }
    return o
  },
}

export const EGG = {
  idle: (t) => egg({ rot: 2.5 * wave(t), sy: 1 + 0.012 * wave(t, 2) }),
  eat: (t) => { // the egg soaks the rune up
    const c = seg(t, 0, 0.4), g = seg(t, 0.38, 1)
    let o = glow('egg', 160, 215, 120, hump(g) * 1.1) + egg({ sy: 1 - 0.08 * hump(seg(t, 0.36, 0.56)) + 0.05 * hump(seg(t, 0.56, 0.8)), sx: 1 + 0.07 * hump(seg(t, 0.36, 0.56)), rot: 4 * wave(g, 2) * (1 - g) })
    if (c < 1) o += at(lerp(270, 160, ease(c)), lerp(60, 200, c) - 60 * hump(c), rune('light'), c * 300, lerp(1.1, 0.3, seg(c, 0.6, 1)))
    if (g > 0) for (let i = 0; i < 6; i++) o += spark(160 + cos(i * 1.05) * (50 + 50 * g), 212 + sin(i * 1.05) * (60 + 40 * g), 11 * hump(g), '#ffe27a')
    return o
  },
  bomb: (t) => { const b = seg(t, 0.1, 0.5), d = seg(t, 0.4, 1); let o = egg({ x: 7 * wave(t, 4) * (1 - d), rot: 12 * wave(t, 2) * (1 - d) }); if (b > 0 && b < 1) o += puff(160, 214, 40 + 80 * b, '#ff8a2a', 0.8 * (1 - b)) + puff(160, 214, 24 + 50 * b, '#fff4b8', 1 - b); for (let i = 0; i < 5; i++) o += puff(110 + i * 25, 210 - 80 * d - (i % 2) * 20, 12 + 12 * d, '#4c4652', b > 0.6 ? 0.55 * (1 - d) : 0); return o },
  frozen: (t) => { const g = ease(seg(t, 0, 0.35)); return egg({ x: t > 0.35 ? 1.4 * wave(t, 12) : 0 }) + `<g opacity="${(0.62 * g).toFixed(2)}"><path d="M84 288L78 190L104 134L160 118L220 136L240 194L234 288Z" fill="#a8e6ff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="M104 134L124 190L112 288M220 136L204 196L214 288" fill="none" stroke="#fff" stroke-width="3.5"/></g>` },
  peek: (t) => egg({ rot: 7 * wave(t, 2) * hump(t), crack: 0.75, look: t > 0.15 ? wave(t, 1, 0.1) : 0 }),
}

// Growing up: from one look to the next through a flash of light.
export const EVOLVE = {
  hatch: (k) => (t) => {
    const a = seg(t, 0, 0.42), pop = seg(t, 0.42, 0.68), end = seg(t, 0.68, 1)
    let o = glow(k, 160, 200, 60 + 110 * a, t < 0.42 ? a : 1 - pop * 0.8)
    if (t < 0.42) return o + egg({ rot: 9 * wave(a, 4) * a, crack: a, sy: 1 + 0.04 * a })
    o += rays(k, 160, 200, pop)
    o += dragon(k, 'baby', { y: -34 * hump(pop), sx: lerp(0.45, 1, ease(seg(pop, 0, 0.6))), sy: lerp(0.45, 1, ease(seg(pop, 0, 0.6))) + 0.06 * hump(end), eyes: end > 0 ? 'happy' : 'wide', jaw: 0.6 * hump(end), arms: 1 - 0.8 * end, tail: 10 * wave(end) })
    o += at(160, 288, shell(false), 0, 1, 1, 1 - seg(end, 0.4, 1)) + at(160 + 92 * pop, 190 - 110 * hump(pop * 0.8) + 74 * pop, shell(true), 130 * pop, 0.85, 0.85, 1 - seg(end, 0, 0.5))
    return o + stars(k, 160, 190, pop)
  },
  grow: (k) => up(k, 'baby', 'teen'),
  adult: (k) => up(k, 'teen', 'adult'),
}
function rays(k, x, y, v) {
  let o = ''
  if (v > 0 && v < 1) for (let i = 0; i < 12; i++) o += at(x, y, `<path d="M0 0L-9-150L9-150Z" fill="${PAL[k].glow}"/>`, i * 30 + v * 40, 1, 0.5 + v * 0.55, 0.7 * (1 - v))
  return o
}
function stars(k, x, y, v) {
  let o = ''
  if (v > 0 && v < 1) for (let i = 0; i < 9; i++) o += spark(x + cos(i * 0.7) * (40 + 100 * v), y + sin(i * 0.7) * (40 + 90 * v), 15 * hump(v), i % 2 ? '#fff' : PAL[k].glow)
  return o
}
const up = (k, from, to) => (t) => {
  const c = seg(t, 0, 0.3), flash = seg(t, 0.25, 0.62), pop = seg(t, 0.52, 0.78), end = seg(t, 0.72, 1)
  const old = t < 0.52, s = old ? from : to, y = middle(s)
  let o = glow(k, 160, y, 80 + 90 * hump(flash), max(c * 0.8, hump(flash) * 1.2) * (1 - end)) + rays(k, 160, y, seg(t, 0.4, 0.85))
  const pose = old
    ? { eyes: c < 0.5 ? 'open' : 'blink', x: 2.5 * wave(t, 9) * c, sy: 1 - 0.07 * c + 0.12 * seg(t, 0.36, 0.52), sx: 1 + 0.05 * c - 0.05 * seg(t, 0.36, 0.52), arms: 0.2 * c }
    : { sx: lerp(0.72, 1, ease(pop)) + 0.05 * hump(pop), sy: lerp(0.72, 1, ease(pop)) + 0.07 * hump(pop), y: -14 * hump(pop), eyes: end > 0 ? 'happy' : 'blink', wing: 30 * hump(end) - 12 * (1 - pop), arms: 0.9 * hump(seg(t, 0.62, 1)), jaw: 0.8 * hump(end), tail: 12 * wave(end) }
  const white = clamp(old ? seg(t, 0.25, 0.42) : 1 - seg(t, 0.56, 0.74))
  o += dragon(k, s, pose)
  if (white > 0) o += `<g filter="url(#white)" opacity="${white.toFixed(2)}">${dragon(k, s, pose)}</g>`
  return o + stars(k, 160, y, seg(t, 0.5, 0.95))
}

// Hero skills: see-through layers laid over a dragon or, for Sol, over a tile.
export const SKILL = {
  ember: (t) => {
    let o = glow('fire', 160, 215, 125, 0.55 * hump(t))
    for (let i = 0; i < 16; i++) { const a = clamp(t * 1.7 - i * 0.045), an = a * 5 + i * 2.4, r = 104 - 40 * a; if (a > 0 && a < 1) o += at(160 + cos(an) * r, 270 - 215 * a + sin(an) * 18, `<path d="M0 16C-15 8-12-6-3-14C-3-7 0-5 3-22C15-9 15 9 0 16Z" fill="${i % 2 ? '#ff6a24' : '#ffb32e'}" stroke="#b52a1c" stroke-width="2.5"/><path d="M0 12C-7 7-5 0 0-6C6 1 7 8 0 12Z" fill="#fff1a8"/>`, cos(an) * 14, 1.35 * hump(a)) }
    const h = seg(t, 0.5, 1); if (h > 0) o += heart(160, 150 - 70 * h, 2.4 * hump(h), 1)
    return o
  },
  marin: (t) => {
    const c = ease(seg(t, 0, 0.35)), ice = seg(t, 0.4, 0.62), out = 1 - seg(t, 0.86, 1); let o = ''
    for (let i = 0; i < 9; i++) { const a = clamp(t * 1.7 - i * 0.05); if (a < 1) o += at(lerp(i % 2 ? 24 + i * 5 : 300 - i * 5, 160, ease(a)), lerp(270 - ((i * 97) % 200), 178, a) - 46 * hump(a), `<circle r="${9 + (i % 3) * 4}" fill="#9fe4ff" fill-opacity=".55" stroke="#fff" stroke-width="3"/><circle cx="-3" cy="-4" r="3" fill="#fff"/>`, 0, hump(a) * 0.7 + 0.5) }
    o += `<g opacity="${(c * out).toFixed(2)}"><circle cx="160" cy="178" r="${f(96 * c + 5 * hump(ice))}" fill="${ice > 0 ? '#c5f0ff' : '#7fd4ff'}" fill-opacity=".38" stroke="#fff" stroke-width="6"/><path d="M96 142A74 74 0 0 1 138 100" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" opacity="${c}"/></g>`
    if (ice > 0) for (let i = 0; i < 8; i++) o += at(160 + cos(i * 0.785) * 97, 178 + sin(i * 0.785) * 97, '<path d="M0-22L10 4L0 12L-10 4Z" fill="#e6f9ff" stroke="#3f8fc2" stroke-width="3.5" stroke-linejoin="round"/>', i * 45 + 90, 1.25 * ease(ice), undefined, out)
    if (ice > 0) o += at(160, 178, '<path d="M0-40V40M-35-20L35 20M-35 20L35-20M-10-34L0-25L10-34M-10 34L0 25L10 34M-34-8L-22-12L-24-25M34 8L22 12L24 25M-34 8L-22 12L-24 25M34-8L22-12L24-25" fill="none" stroke="#3f8fc2" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M0-40V40M-35-20L35 20M-35 20L35-20M-10-34L0-25L10-34M-10 34L0 25L10 34M-34-8L-22-12L-24-25M34 8L22 12L24 25M-34 8L-22 12L-24 25M34-8L22-12L24-25" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>', ice * 60, ease(ice), undefined, out)
    return o
  },
  sylvan: (t) => {
    const g = ease(seg(t, 0, 0.55)), out = 1 - seg(t, 0.88, 1), len = 330; let o = glow('earth', 160, 200, 135, 0.5 * hump(seg(t, 0.4, 1)))
    const vine = 'M40 288C10 210 30 110 160 62', in2 = 'M78 288C40 220 70 140 160 104'
    for (const d of [vine, in2]) for (const m of ['', 'translate(320 0) scale(-1 1)']) for (const [c, w] of [['#4a2c12', 21], ['#9b6530', 13], ['#c89455', 4]]) o += `<path transform="${m}" d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${f(len * (1 - g))}" opacity="${g > 0.02 ? out : 0}"/>`
    const leaf = [[31, 200, -60], [48, 140, -30], [96, 88, 10], [62, 232, -80], [84, 156, 20]]
    leaf.forEach(([x, y, r], i) => { const v = ease(seg(t, 0.25 + i * 0.05, 0.5 + i * 0.05)); if (v > 0) for (const m of [1, -1]) o += at(m > 0 ? x : 320 - x, y, '<path d="M0 6C-20-6-16-26 0-38C16-26 20-6 0 6Z" fill="#8ed14f" stroke="#22401c" stroke-width="3.5"/><path d="M0 2V-28" stroke="#4d8a2c" stroke-width="2.5"/>', r * m, v, undefined, out) })
    const s = seg(t, 0.55, 0.75); if (s > 0) o += at(160, 82, '<path d="M0-40L34-28C34 6 22 26 0 40C-22 26-34 6-34-28Z" fill="#7cc142" stroke="#22401c" stroke-width="6" stroke-linejoin="round"/><path d="M0-28L0 28C-14 18-23 4-23-20Z" fill="#fff" opacity=".35"/>', 0, ease(s) + 0.25 * hump(s), undefined, out)
    return o
  },
  zephyr: (t) => {
    const out = min(1, t * 6) * (1 - seg(t, 0.88, 1)); let o = ''
    for (let i = 0; i < 6; i++) { const y = 270 - i * 36, r = 44 + i * 15, d = -(t * 3 + i * 0.16) * 300; for (const [c, w] of [['#38a596', 13], ['#eafff8', 7]]) o += `<ellipse cx="${f(160 + 7 * wave(t, 2, i * 0.15))}" cy="${y}" rx="${r}" ry="${f(r * 0.24)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${f(r * 2.4)} ${f(r * 1.5)}" stroke-dashoffset="${f(d)}" opacity="${(out * 0.9).toFixed(2)}"/>` }
    const a = ease(seg(t, 0.12, 0.85)) * 3 * PI
    for (const [k, p] of [['fire', PI], ['water', 0]]) o += at(160 + cos(a + p) * 112, 172 + sin(a + p) * 44, rune(k, 24), a * 57, 1.05 + 0.25 * sin(a + p), undefined, out)
    return o
  },
  sol: (t) => {
    const c = ease(seg(t, 0, 0.3)), out = 1 - seg(t, 0.86, 1), flip = seg(t, 0.35, 0.6)
    let o = `<path d="M${f(160 - 26 * c)} 40L${f(160 - 92 * c)} 262H${f(160 + 92 * c)}L${f(160 + 26 * c)} 40Z" fill="#fff08a" opacity="${(0.42 * c * out).toFixed(2)}"/><ellipse cx="160" cy="262" rx="${f(92 * c)}" ry="22" fill="#fff6bd" opacity="${(0.7 * out).toFixed(2)}"/>`
    o += at(160, 46, Array.from({ length: 10 }, (_, i) => `<path transform="rotate(${i * 36})" d="M-8-34L0-56L8-34Z" fill="#ffc93c" stroke="#6b3f0c" stroke-width="3.5" stroke-linejoin="round"/>`).join('') + '<circle r="29" fill="#ffe16b" stroke="#6b3f0c" stroke-width="5"/><circle cx="-9" cy="-10" r="8" fill="#fff" opacity=".8"/>', t * 180, 0.8 * c + 0.01, undefined, out)
    o += at(160, 212, `<path d="M-62 0Q0-54 62 0Q0 54-62 0Z" fill="#fff" stroke="#6b3f0c" stroke-width="6" stroke-linejoin="round"/><circle cx="${f(15 * wave(seg(t, 0.55, 0.88)))}" r="21" fill="#ffb21f" stroke="#6b3f0c" stroke-width="5"/><circle cx="${f(15 * wave(seg(t, 0.55, 0.88)))}" r="9" fill="#3a1f05"/><circle cx="-7" cy="-8" r="6" fill="#fff"/>`, 0, 1, max(0.02, ease(flip)), flip > 0 ? out : 0)
    for (let i = 0; i < 7; i++) { const a = (t * 1.3 + i / 7) % 1; o += spark(92 + i * 23, 250 - 160 * a, 10 * hump(a), '#ffd84a', c * out) }
    return o
  },
  nyx: (t) => {
    const rise = ease(seg(t, 0, 0.35)), bite = seg(t, 0.45, 0.6), sink = ease(seg(t, 0.72, 1)), up = rise - sink
    const open = t < 0.45 ? ease(seg(t, 0.12, 0.4)) : 1 - ease(bite), chew = t > 0.6 && t < 0.78 ? abs(wave(t, 8)) * 0.18 : 0, y = 410 - 228 * up, j = open + chew
    let o = `<ellipse cx="160" cy="284" rx="${f(112 * min(1, up * 1.6))}" ry="20" fill="#1d0d45" opacity=".85"/>`
    const L = 'stroke="#150833" stroke-width="6" stroke-linejoin="round"', teeth = (d) => [-48, -24, 0, 24, 48].map((x) => `<path d="M${x - 11} 0L${x} ${d * 21}L${x + 11} 0Z" fill="#fff" stroke="#150833" stroke-width="3" stroke-linejoin="round"/>`).join('')
    if (up > 0.02) o += `<clipPath id="nyxGround"><rect width="320" height="284"/></clipPath><g clip-path="url(#nyxGround)">` + at(160, y, `<path d="M-76 ${f(-58 * j)}H76V60H-76Z" fill="#1a0a33" ${L}/><ellipse cy="${f(20 + 14 * j)}" rx="46" ry="${f(4 + 16 * j)}" fill="#d64a86"/><path d="M-84 110V${f(4 + 22 * j)}Q0 ${f(20 + 34 * j)} 84 ${f(4 + 22 * j)}V110Z" fill="#432189" ${L}/>${at(0, 12 + 30 * j, teeth(-1))}${at(0, -58 * j, `<path d="M-86 4C-98-50-62-84-54-110C-40-96-30-84-20-82H20C30-84 40-96 54-110C62-84 98-50 86 4Q0 20-86 4Z" fill="#6a3fc4" ${L}/><path d="M-50-44L-16-32Q-32-12-50-24ZM50-44L16-32Q32-12 50-24Z" fill="#ffe14d" stroke="#150833" stroke-width="4" stroke-linejoin="round"/>${at(0, 8, teeth(1))}`)}`, 0, 1) + '</g>'
    const fly = ease(seg(t, 0.05, 0.42)); if (t < 0.52) o += at(lerp(286, 160, fly), lerp(70, 176, fly) - 30 * hump(fly), rune('earth', 26), 200 * fly, 1, undefined, 1)
    if (bite > 0) for (let i = 0; i < 8; i++) { const a = seg(t, 0.52, 0.85); o += puff(160 + cos(i * 0.8) * (24 + 88 * a), 172 + sin(i * 0.8) * (16 + 60 * a), 6 * (1 - a), i % 2 ? '#8ed14f' : '#c98bff', 1 - a) }
    return o
  },
}
