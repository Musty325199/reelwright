import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { buildCard, captionBox, overlaps, toAss, planScenes, captionChunks, resolveStyle, PAPER_AND_INK, CAPTION_STYLES, FORMATS, SAFE, captionGeom, type CardSpec, type Look } from '../src'

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
describe('the render reads the preset; nothing is hard-coded', () => {
  for (const f of ['../scripts/render.ts', '../src/cards.ts', '../src/render.ts']) it(`H1 ${f}: no hex colour, no ASS colour literal, no font name, no grain number`, () => {
    const src = read(f).split('\n').filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join('\n')
    expect(src.match(/#[0-9A-Fa-f]{6}\b/g) ?? []).toEqual([])
    expect(src.match(/0x[0-9A-Fa-f]{6}\b/g) ?? []).toEqual([])
    expect((src.match(/&H[0-9A-Fa-f]{8}/g) ?? []).filter((x) => x !== '&H000000FF')).toEqual([]) // &H000000FF is ASS's unused secondary colour
    expect(src.match(/'RW [A-Za-z ]+'|RW (Display|Body|Mono|Caption)/g) ?? []).toEqual([])
    expect(src.match(/noise=alls=\d/g) ?? []).toEqual([])
  })
  it('H2 a different look changes the card fonts and colours (the render follows the data)', () => {
    const other: Look = { ...PAPER_AND_INK, id: 'x', fonts: { display: 'Other Display', body: 'Other Body', mono: 'Other Mono' }, colors: { ...PAPER_AND_INK.colors, accent: '#112233' }, grain: { paper: 1, paperSoft: 2, ink: 3, inkSoft: 4 } }
    const spec: CardSpec = { card: 'title', text: 'A title', kicker: 'Kicker' }
    const a = buildCard(spec, 'short', 3, other); expect(a.ass).toContain('Other Display'); expect(a.ass).toContain('Other Mono'); expect(a.ass).not.toContain('RW Display'); expect(a.ass).toContain('&H332211&'); expect(a.grain).toBe(3)
    expect(buildCard(spec, 'short', 3).ass).toContain('RW Display')
  })
  it('H3 a different caption style changes the subtitle file', () => {
    const sc = planScenes([{ text: 'The company lost money every month.' }], { format: 'short', topic: 't', durations: [3] })
    const plain = toAss(sc, 'short', CAPTION_STYLES.plain), ed = toAss(sc, 'short', CAPTION_STYLES.editorial)
    expect(plain).toContain('Style: Cap,RW Body,'); expect(ed).toContain('Style: Cap,RW Caption Serif,')
    expect(plain).toMatch(/,0,1,6,0,2,/); expect(ed).toMatch(/,0,3,14,0,2,/) // BorderStyle 1 outline 9 / BorderStyle 3 plate
  })
  it('H4 the two caption styles use two different bundled fonts, and the files exist', () => {
    expect(new Set(Object.values(CAPTION_STYLES).map((c) => c.font)).size).toBe(Object.keys(CAPTION_STYLES).length)
    for (const f of ['InstrumentSans-Bold.ttf', 'SourceSerif4-Bold.ttf', 'OFL-SourceSerif4.txt']) expect(() => readFileSync(new URL(`../../render/fonts/${f}`, import.meta.url))).not.toThrow()
  })
  it('H5 job file choice resolves; unknown names are refused with the known list', () => {
    expect(resolveStyle(undefined).captions.id).toBe('plain'); expect(resolveStyle({ captions: 'editorial' }).captions.id).toBe('editorial')
    expect(() => resolveStyle({ captions: 'nope' })).toThrow(/Known: plain, editorial/); expect(() => resolveStyle({ look: 'nope' })).toThrow(/Unknown look/)
  })
})

describe('caption safe areas, every style', () => {
  for (const st of Object.values(CAPTION_STYLES)) {
    it(`C1 ${st.id}: Shorts captions sit between 52% and 76% of the height and keep the right rail clear, even at three lines`, () => {
      const { width: W, height: H } = FORMATS.short; const b = captionBox('short', st, 3); const g = captionGeom('short', st, H, W)
      expect(b.y1).toBeLessThanOrEqual(SAFE.short.bottom + (st.plate ? st.outline.short / H : 0) + 1e-9); expect(b.y0).toBeGreaterThanOrEqual(SAFE.short.top)
      expect(b.x1).toBeLessThanOrEqual(1 - SAFE.short.rightRail + 2e-3); expect(g.marginR / W).toBeGreaterThanOrEqual(0.17)
    })
    it(`C2 ${st.id}: long-form captions (at most 2 lines) stay in the lower third`, () => { const b = captionBox('long', st, 2); expect(b.y0).toBeGreaterThanOrEqual(2 / 3); expect(b.y1).toBeLessThanOrEqual(1) })
    for (const fmt of ['short', 'long'] as const) it(`C3 ${st.id} ${fmt}: the longest caption chunk fits in at most ${fmt === 'long' ? 2 : 3} lines (estimated)`, () => {
      const { width: W, height: H } = FORMATS[fmt]; const g = captionGeom(fmt, st, H, W); const avail = W - g.marginL - g.marginR; const per = Math.floor(avail / (g.size * st.charWidth))
      const longest = Math.max(...captionChunks('Revenues for the year ended December 31 were approximately two hundred million dollars and more', 0, 10, FORMATS[fmt].captionChars).map((c) => c.text.length))
      expect(Math.ceil(longest / per)).toBeLessThanOrEqual(fmt === 'long' ? 2 : 3)
    })
    it(`C4 ${st.id}: no designed card art enters the caption zone`, () => {
      const specs: CardSpec[] = [{ card: 'title', text: 'A long title about the collapse of a streaming company', kicker: 'Episode' }, { card: 'document', text: 'Order entered by the commission', source: 'Source: FTC' }, { card: 'quote', text: 'A short quote for the card', source: 'Source: SEC' }, { card: 'counter', text: '2,100,000', label: 'subscribers' }, { card: 'timeline', text: 'Timeline', years: ['2011', '2017', '2019'] }]
      for (const fmt of ['short', 'long'] as const) { const cap = captionBox(fmt, st); for (const s of specs) for (const bx of buildCard(s, fmt, 3, PAPER_AND_INK, st).boxes) expect(overlaps(bx, cap), `${st.id} ${fmt} ${s.card}`).toBe(false) }
    })
  }
})

describe('round 10: word gaps, long-form size, encoder cap', () => {
  it('W1 plain captions put a hard space at every word gap; editorial does not', () => {
    const sc = planScenes([{ text: 'Revenue fell by half in one quarter.' }], { format: 'short', topic: 't', durations: [3] })
    const plain = toAss(sc, 'short', CAPTION_STYLES.plain); expect(plain).toMatch(/Revenue \\hfell \\hby/)
    expect(toAss(sc, 'short', CAPTION_STYLES.editorial)).not.toContain('\\h')
  })
  for (const st of Object.values(CAPTION_STYLES)) it(`W2 ${st.id}: two long-form lines fit inside the lower third (${'top 2/3, bottom 0.9'})`, () => {
    const { width: W, height: H } = FORMATS.long; const g = captionGeom('long', st, H, W); const pad = st.plate ? g.outline : 0
    expect(2 * g.lineH + 2 * pad).toBeLessThanOrEqual(H * (SAFE.long.bottom - SAFE.long.top))
    expect(g.size).toBeGreaterThanOrEqual(74) // about 7% of the frame height or more: the old 58 to 62 px looked small
  })
  it('E1 the final encode is video-capped at 7.5 Mbps (VBV, about 8 Mbps for the whole file) and the manifest records the measured rate', () => {
    const src = read('../scripts/render.ts'); expect(src).toMatch(/FINAL_ENC = \[[^\]]*'-maxrate', '7500k', '-bufsize', '15M'/); expect(src).toContain('video_mbps')
  })
})
