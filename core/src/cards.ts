/** Designed cards (title, document, quote, number, timeline, place, drawn scene, placeholder). Pure: returns an ASS file (text and vector shapes in the project's own fonts)
 *  plus the background to put under it, and the boxes the artwork covers so a test can prove nothing collides with the captions or a layout's panel text.
 *  Palette: paper and ink, one vermilion accent per card. */
import type { RenderFormat } from './render'
import { FORMATS } from './render'
import { PAPER_AND_INK, CAPTION_STYLES, DEFAULT_CAPTIONS, captionGeom, assColor, type Look, type CaptionStyle } from './looks'

export type CardKind = 'title' | 'document' | 'quote' | 'counter' | 'timeline' | 'place' | 'drawn' | 'clip_slot' | 'photo_slot'
export interface CardSpec { card: CardKind; text: string; kicker?: string; /** "Source: ..." line */ source?: string; /** short label under a number or place */ label?: string; years?: string[]; /** picks one of several compositions */ variant?: number; no?: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }
export interface CardArt { ass: string; bg: 'paper' | 'ink'; grain: number; boxes: Box[]; /** estimated boxes of every text and rule, for the inside-card collision test */ items: Item[] }
export interface Item { kind: 'text' | 'rule' | 'bar'; box: Box; tag?: string }

const bgr = (hex: string) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`
export const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
/** the zone the burned-in captions occupy: bottom edge at the style's margin, at most two lines */
export function captionBox(format: RenderFormat, style: CaptionStyle = CAPTION_STYLES[DEFAULT_CAPTIONS], lines = 2): Box {
  const { width: W, height: H } = FORMATS[format]; const g = captionGeom(format, style, H, W); const pad = style.plate ? g.outline : 0
  return { x0: g.marginL / W, x1: 1 - g.marginR / W, y1: 1 - (g.marginV - pad) / H, y0: 1 - (g.marginV + lines * g.lineH + pad) / H }
}
/** text drawn by the layouts (credit bar, split-screen panel label) */
export const layoutText = (look: Look = PAPER_AND_INK): Record<'bar' | 'split', Box> => { const l = look.layout; return { bar: { x0: 0.05, x1: 0.95, y0: l.barTop, y1: l.barTop + l.barHeight }, split: { x0: 0.05, x1: 0.95, y0: l.splitLabelY - l.labelSize * 0.6, y1: l.splitLabelY + l.labelSize * 0.6 } } }
export const LAYOUT_TEXT = layoutText()

const wrap = (t: string, max: number) => { const out: string[] = []; let cur = ''; for (const w of t.trim().split(/\s+/)) { if (cur && (cur + ' ' + w).length > max) { out.push(cur); cur = w } else cur = cur ? `${cur} ${w}` : w } if (cur) out.push(cur); return out }
const esc = (s: string) => s.replace(/[\\{}]/g, '').replace(/\n/g, ' ')
const ts = (x: number) => { const cs = Math.round(x * 100); return `0:${String(Math.floor(cs / 6000)).padStart(2, '0')}:${String(Math.floor((cs % 6000) / 100)).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}` }

export function buildCard(spec: CardSpec, format: RenderFormat, d: number, look: Look = PAPER_AND_INK, captions: CaptionStyle = CAPTION_STYLES[DEFAULT_CAPTIONS]): CardArt {
  const { ink: INK, paper: PAPER, paper2: PAPER2, accent: VERMILION, muted: MUTED, line: LINE, ink2: INK2, inkline: INKLINE } = look.colors; void LINE
  const { width: W, height: H } = FORMATS[format]; const land = W > H; const mX = Math.round(W * (land ? 0.1 : 0.09)); const innerW = W - 2 * mX; const end = ts(d)
  const ev: string[] = []; const boxes: Box[] = []; const box = (x0: number, y0: number, x1: number, y1: number) => boxes.push({ x0: x0 / W, y0: y0 / H, x1: x1 / W, y1: y1 / H })
  const rect = (x0: number, y0: number, x1: number, y1: number, color: string, a = 0, layer = 0, extra = '') => ev.push(`Dialogue: ${layer},0:00:00.00,${end},B,,0,0,0,,{\\an7\\pos(0,0)\\p1\\bord0\\shad0\\1c${bgr(color)}\\1a&H${a.toString(16).padStart(2, '0').toUpperCase()}&${extra}}m ${Math.round(x0)} ${Math.round(y0)} l ${Math.round(x1)} ${Math.round(y0)} l ${Math.round(x1)} ${Math.round(y1)} l ${Math.round(x0)} ${Math.round(y1)}`)
  const frame = (x0: number, y0: number, x1: number, y1: number, t: number, color: string) => { rect(x0, y0, x1, y0 + t, color); rect(x0, y1 - t, x1, y1, color); rect(x0, y0, x0 + t, y1, color); rect(x1 - t, y0, x1, y1, color) }
  const items: Item[] = []
  const text = (s: string, style: 'D' | 'B' | 'M', size: number, x: number, y: number, color: string, o: { an?: number; fad?: number; layer?: number; extra?: string; start?: number; stop?: number } = {}) =>
    { if (!(o.layer === 1 || o.start != null || o.extra?.includes('\\move'))) items.push(textItem(s, style, size, x, y, o.an ?? 7)); ev.push(`Dialogue: ${o.layer ?? 2},${ts(o.start ?? 0)},${o.stop != null ? ts(o.stop) : end},${style},,0,0,0,,{\\an${o.an ?? 7}\\pos(${Math.round(x)},${Math.round(y)})\\fs${Math.round(size)}\\1c${bgr(color)}\\bord0\\shad0${o.fad === 0 ? '' : `\\fad(${o.fad ?? 280},0)`}${o.extra ?? ''}}${s.split('\n').map(esc).join('\\N')}`) }
  const lead = (size: number) => size * 1.14
  const textItem = (s: string, style: string, size: number, x: number, y: number, an: number): Item => { const ls = s.split('\n'); const w = Math.max(...ls.map((l) => l.length)) * size * (style === 'M' ? 0.6 : 0.56); const h = ls.length * lead(size); const x0 = an % 3 === 1 ? x : an % 3 === 2 ? x - w / 2 : x - w; const y0 = an >= 7 ? y : an >= 4 ? y - h / 2 : y - h; return { kind: 'text', box: { x0: x0 / W, y0: y0 / H, x1: (x0 + w) / W, y1: (y0 + h) / H } } }
  const su = (f: number) => (land ? W * f * 0.58 : W * f)
  const limitY = (captionBox(format, captions).y0 - 0.035) * H
  /** biggest size (down to 60% of `base`) at which the wrapped text fits between y and the caption zone; excess lines are dropped */
  const fit = (t: string, base: number, widthPx: number, y: number, extraBelow: number, cw: number, maxLines: number) => { let s2 = base; for (; s2 > base * 0.6; s2 -= base * 0.04) { const ls = wrap(t, Math.floor(widthPx / (s2 * cw))); if (ls.length <= maxLines && y + lead(s2) * ls.length + extraBelow <= limitY) return { s: s2, lines: ls } } const ls = wrap(t, Math.floor(widthPx / (s2 * cw))); const n = Math.max(1, Math.min(maxLines, Math.floor((limitY - y - extraBelow) / lead(s2)))); return { s: s2, lines: ls.slice(0, n) } }
  const k = (spec.kicker ?? '').toUpperCase(); const sz = (f: number) => W * f
  let bg: 'paper' | 'ink' = 'paper'; let grain = look.grain.paper
  switch (spec.card) {
    case 'title': {
      bg = 'ink'; grain = look.grain.ink; const y0 = H * 0.18; const ks = sz(0.032); const kh = k ? ks * 1.5 : 0; const ty = y0 + H * 0.035 + kh; const { s, lines } = fit(spec.text, sz(land ? 0.07 : 0.118), innerW, ty, H * 0.07, 0.56, 4)
      rect(mX, y0, mX + sz(0.14), y0 + H * 0.011, VERMILION); items.push({ kind: 'rule', box: { x0: mX / W, y0: y0 / H, x1: (mX + sz(0.14)) / W, y1: (y0 + H * 0.011) / H } })
      if (k) text(k, 'M', ks, mX, y0 + H * 0.035, INKLINE)
      text(lines.join('\n'), 'D', s, mX, ty, PAPER); const bottom = ty + lead(s) * lines.length
      rect(mX, bottom + H * 0.03, W - mX, bottom + H * 0.03 + 3, INKLINE); box(mX, y0, W - mX, bottom + H * 0.035); break
    }
    case 'document': {
      bg = 'paper'; const fx0 = mX * 0.6, fx1 = W - mX * 0.6, fy0 = H * 0.06; const hh = su(0.075)
      rect(fx0, fy0, fx1, fy0 + hh, INK); text(`${(k || 'DOCUMENT')}  ·  NO. ${String(spec.no ?? 1).padStart(2, '0')}`, 'M', su(0.03), mX, fy0 + hh / 2, PAPER, { an: 4, fad: 0 })
      const y = fy0 + hh + H * 0.035; const { s, lines } = fit(spec.text || 'Untitled record', sz(land ? 0.05 : 0.082), innerW - mX * 0.4, y, H * 0.3, 0.56, 3)
      text(lines.join('\n'), 'D', s, mX, y, INK); const yb = y + lead(s) * lines.length + H * 0.012; rect(mX, yb, W - mX, yb + 3, INK)
      const bh = H * 0.014, bp = H * 0.028; const widths = [0.92, 0.78, 0.86, 0.55]; widths.forEach((w, i) => { const by = yb + H * 0.03 + i * bp; rect(mX, by, mX + innerW * w, by + bh, INK); items.push({ kind: 'bar', box: { x0: mX / W, y0: by / H, x1: (mX + innerW * w) / W, y1: (by + bh) / H } }) })
      const sy = yb + H * 0.03 + 4 * bp + H * 0.012; const stampW = su(0.4), stampH = su(0.085); const fy1 = sy + stampH + H * 0.03
      frame(fx0, fy0, fx1, fy1, 4, INK); frame(W - mX - stampW, sy, W - mX, sy + stampH, 4, VERMILION)
      text('FROM THE RECORD', 'M', su(0.03), W - mX - stampW / 2, sy + stampH / 2, VERMILION, { an: 5, fad: 0 })
      if (spec.source) text(spec.source, 'M', su(0.027), mX, sy + stampH / 2, MUTED, { an: 4, fad: 0 })
      box(fx0, fy0, fx1, fy1); items.push({ kind: 'bar', tag: 'frame', box: { x0: fx0 / W, y0: fy0 / H, x1: fx1 / W, y1: fy1 / H } }); break
    }
    case 'quote': {
      bg = 'ink'; grain = look.grain.ink; const y = H * 0.2; const { s, lines } = fit(spec.text, sz(land ? 0.048 : 0.08), innerW, y, H * 0.1, 0.54, 6)
      text('“', 'D', sz(0.5), mX - sz(0.02), H * 0.02, INK2, { fad: 0, layer: 1 })
      text(lines.join('\n'), 'D', s, mX, y, PAPER); const bottom = y + lead(s) * lines.length
      rect(mX, bottom + H * 0.025, mX + sz(0.12), bottom + H * 0.025 + H * 0.01, VERMILION)
      if (spec.source) text(spec.source, 'M', sz(0.03), mX, bottom + H * 0.055, INKLINE); box(mX, y, W - mX, bottom + H * 0.09); break
    }
    case 'counter': {
      bg = 'paper'; if (k) text(k, 'M', sz(0.032), mX, H * 0.12, MUTED, { fad: 0 })
      const m = /^([^\d]*)([\d][\d,]*(?:\.\d+)?)(.*)$/.exec(spec.text.trim()); const target = m ? parseFloat(m[2].replace(/,/g, '')) : NaN; const dec = m && m[2].includes('.') ? m[2].split('.')[1].length : 0
      const fmt = (v: number) => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-US')); const full = m ? `${m[1]}${fmt(target)}${m[3]}` : spec.text
      const s = Math.min(sz(0.2), (innerW * 0.96) / (Math.max(3, full.length) * 0.58)); const cy = H * 0.3
      if (m && target > 0) { const steps = 9, up = Math.min(0.9, d * 0.4); for (let i = 0; i < steps; i++) { const a = (i / steps) * up, b = ((i + 1) / steps) * up; const v = target * (1 - Math.pow(1 - (i + 1) / steps, 3)); text(`${m[1]}${fmt(i === steps - 1 ? target : v)}${m[3]}`, 'D', s, W / 2, cy, INK, { an: 5, fad: 0, start: a, stop: b }) } text(full, 'D', s, W / 2, cy, INK, { an: 5, fad: 0, start: up }) }
      else text(full, 'D', s, W / 2, cy, INK, { an: 5 })
      rect(W / 2 - sz(0.09), cy + s * 0.62, W / 2 + sz(0.09), cy + s * 0.62 + H * 0.01, VERMILION)
      const lab = wrap(spec.label ?? '', Math.floor(innerW / (sz(0.045) * 0.52))).slice(0, 2); if (lab.length) text(lab.join('\n'), 'B', sz(0.045), W / 2, cy + s * 0.62 + H * 0.04, INK, { an: 8 })
      box(mX, H * 0.1, W - mX, cy + s * 0.62 + H * 0.04 + lab.length * sz(0.055)); break
    }
    case 'timeline': {
      bg = 'paper'; if (k) text(k, 'M', sz(0.032), mX, H * 0.1, MUTED, { fad: 0 }); const ys = [...new Set(spec.years ?? [])].sort(); const ay = H * 0.33; const yfs = su(0.075)
      rect(mX, ay, W - mX, ay + 6, INK); for (let i = 0; i <= 8; i++) rect(mX + (innerW * i) / 8 - 1.5, ay - H * 0.012, mX + (innerW * i) / 8 + 1.5, ay + H * 0.012 + 6, INK)
      const lo = Number(ys[0] ?? 0), hi = Number(ys[ys.length - 1] ?? 0); let lowest = ay
      ys.forEach((yr, i) => { const x = ys.length === 1 ? W / 2 : mX + (innerW * (Number(yr) - lo)) / Math.max(1, hi - lo); const last = i === ys.length - 1; const r = last ? su(0.028) : su(0.018)
        rect(x - r, ay + 3 - r, x + r, ay + 3 + r, last ? VERMILION : INK); const up = i % 2 === 0; const cx = Math.min(Math.max(x, mX + yfs * 1.2), W - mX - yfs * 1.2)
        if (up) text(yr, 'D', yfs, cx, ay - H * 0.035, INK, { an: 2 }); else { text(yr, 'D', yfs, cx, ay + H * 0.05, INK, { an: 8 }); lowest = Math.max(lowest, ay + H * 0.05 + lead(yfs)) } })
      const bs = su(0.045); const by = Math.max(H * 0.47, lowest + H * 0.04); const lines = wrap(spec.text, Math.floor(innerW / (bs * 0.52))).slice(0, 3); text(lines.join('\n'), 'B', bs, mX, by, INK); box(mX, H * 0.1, W - mX, by + lines.length * lead(bs)); break
    }
    case 'place': {
      bg = 'paper'; if (k) text(k, 'M', sz(0.032), mX, H * 0.12, MUTED, { fad: 0 })
      const gx = Math.round(innerW / 8); for (let i = 0; i <= 8; i++) rect(mX + i * gx - 1, H * 0.17, mX + i * gx + 1, H * 0.46, LINE); for (let j = 0; j <= 5; j++) rect(mX, H * 0.17 + j * H * 0.058 - 1, W - mX, H * 0.17 + j * H * 0.058 + 1, LINE)
      const px = W * 0.5, py = H * 0.3; for (const r of [sz(0.06), sz(0.12), sz(0.19)]) { const pts = Array.from({ length: 36 }, (_, i) => `${Math.round(px + r * Math.cos((i / 36) * 2 * Math.PI))} ${Math.round(py + r * 0.62 * Math.sin((i / 36) * 2 * Math.PI))}`); ev.push(`Dialogue: 0,0:00:00.00,${end},B,,0,0,0,,{\\an7\\pos(0,0)\\p1\\1a&HFF&\\3c${bgr(INKLINE)}\\bord3\\shad0}m ${pts[0]} l ${pts.slice(1).join(' ')}`) }
      rect(px - 3, py, px + 3, py + sz(0.05), INK); const pr = sz(0.026); const circ = Array.from({ length: 24 }, (_, i) => `${Math.round(px + pr * Math.cos((i / 24) * 2 * Math.PI))} ${Math.round(py - pr + pr * Math.sin((i / 24) * 2 * Math.PI))}`); ev.push(`Dialogue: 1,0:00:00.00,${end},B,,0,0,0,,{\\an7\\pos(0,0)\\p1\\bord0\\shad0\\1c${bgr(VERMILION)}}m ${circ[0]} l ${circ.slice(1).join(' ')}`)
      const ns = sz(land ? 0.05 : 0.08); const nm = wrap(spec.text || spec.label || 'Location', Math.floor(innerW / (ns * 0.56))).slice(0, land ? 1 : 2); text(nm.join('\n'), 'D', ns, mX, H * 0.485, INK); text('SCHEMATIC  ·  NOT TO SCALE', 'M', sz(0.026), mX, H * 0.485 + lead(ns) * nm.length + H * 0.01, MUTED, { fad: 0 })
      box(mX, H * 0.12, W - mX, H * 0.485 + lead(ns) * nm.length + H * 0.04); break
    }
    case 'clip_slot': case 'photo_slot': {
      bg = 'paper'; grain = look.grain.paperSoft; const what = spec.card === 'clip_slot' ? 'CLIP' : 'PHOTO'; const x0 = mX, x1 = W - mX, y0 = H * 0.12, y1 = H * 0.55
      const dash = Math.round(sz(0.04)); for (let x = x0; x < x1; x += dash * 2) { rect(x, y0, Math.min(x + dash, x1), y0 + 4, INK); rect(x, y1 - 4, Math.min(x + dash, x1), y1, INK) } for (let y = y0; y < y1; y += dash * 2) { rect(x0, y, x0 + 4, Math.min(y + dash, y1), INK); rect(x1 - 4, y, x1, Math.min(y + dash, y1), INK) }
      rect(W / 2 - sz(0.07), H * 0.2, W / 2 + sz(0.07), H * 0.2 + H * 0.009, VERMILION)
      text(`PLACEHOLDER  ·  ${what} SLOT`, 'M', su(0.034), W / 2, H * 0.245, INK, { an: 8, fad: 0 }); text('Nothing uploaded', 'D', su(0.085), W / 2, H * 0.305, INK, { an: 8 })
      text('Upload a file for this shot,\nor choose a drawn card in the shot review.', 'B', su(0.04), W / 2, H * 0.43, MUTED, { an: 8 }); box(x0, y0, x1, y1); break
    }
    default: { // drawn scene: three typographic compositions, chosen by sentence so neighbours differ
      const v = (spec.variant ?? 0) % 3; const word = (spec.text || spec.label || '').toUpperCase().split(/\s+/)[0] || 'SCENE'
      bg = v === 1 ? 'paper' : 'ink'; grain = look.grain.inkSoft; const fg = bg === 'ink' ? PAPER : INK; const soft = bg === 'ink' ? INK2 : PAPER2; const s = Math.min(sz(0.5), (W * 1.25) / Math.max(3, word.length) / 0.62)
      if (v === 0) { text(word, 'D', s, W * 0.04, H * 0.06, soft, { fad: 0, layer: 1, extra: `\\move(${Math.round(W * 0.04)},${Math.round(H * 0.06)},${Math.round(-W * 0.06)},${Math.round(H * 0.06)},0,${Math.round(d * 1000)})` }); for (let i = 0; i < 4; i++) rect(mX, H * 0.34 + i * H * 0.03, mX + innerW * (0.9 - i * 0.18), H * 0.34 + i * H * 0.03 + 3, bg === 'ink' ? INKLINE : INK); rect(mX, H * 0.3, mX + sz(0.06), H * 0.3 + sz(0.06), VERMILION); text((spec.label ?? '').toUpperCase(), 'M', sz(0.03), mX, H * 0.48, fg, { fad: 0 }) }
      else if (v === 1) { for (let i = 0; i < 5; i++) { const w = innerW * (0.3 + 0.14 * ((i * 3) % 5)); rect(mX, H * 0.12 + i * H * 0.085, mX + w, H * 0.12 + i * H * 0.085 + H * 0.06, i === 3 ? VERMILION : INK, 0, 1, `\\t(0,${Math.round(Math.min(d, 1.2) * 1000)},\\1a&H00&)`) } text(word.slice(0, 14), 'M', sz(0.034), mX, H * 0.56, MUTED, { fad: 0 }) }
      else { const cx = W * 0.5, cy = H * 0.3; for (let r = 1; r <= 5; r++) { const rr = sz(0.06) * r; const pts = Array.from({ length: 40 }, (_, i) => `${Math.round(cx + rr * Math.cos((i / 40) * 2 * Math.PI))} ${Math.round(cy + rr * Math.sin((i / 40) * 2 * Math.PI))}`); ev.push(`Dialogue: 0,0:00:00.00,${end},B,,0,0,0,,{\\an7\\pos(0,0)\\p1\\1a&HFF&\\3c${bgr(INKLINE)}\\bord3\\shad0\\t(0,${Math.round(d * 1000)},\\fscx112\\fscy112)}m ${pts[0]} l ${pts.slice(1).join(' ')}`) } rect(cx - 8, cy - 8, cx + 8, cy + 8, VERMILION); text(word, 'D', sz(0.09), W / 2, H * 0.545, fg, { an: 5 }) }
      box(0, 0, W, H * 0.58); break
    }
  }
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 2\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n` +
    `Style: D,${look.fonts.display},${look.cardBase.display},${assColor(look.colors.paper)},&H000000FF,${assColor(look.colors.ink)},${assColor(look.colors.ink)},0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\nStyle: B,${look.fonts.body},${look.cardBase.body},${assColor(look.colors.paper)},&H000000FF,${assColor(look.colors.ink)},${assColor(look.colors.ink)},0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\nStyle: M,${look.fonts.mono},${look.cardBase.mono},${assColor(look.colors.paper)},&H000000FF,${assColor(look.colors.ink)},${assColor(look.colors.ink)},0,0,0,0,100,100,${look.cardBase.monoSpacing},0,1,0,0,7,0,0,0,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`
  return { ass: head + ev.join('\n') + '\n', bg, grain, boxes, items }
}
