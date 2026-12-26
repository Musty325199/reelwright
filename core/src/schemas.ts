import Ajv from 'ajv'

/** JSON Schemas for every structured LLM output. Same objects are (a) sent to providers that support structured output, (b) used to validate pasted manual replies and normal replies. */
export const SCHEMAS = {
  nicheProfile: {
    type: 'object', additionalProperties: false,
    required: ['name', 'audience', 'tone', 'visualLanguage', 'pacing', 'formats', 'thumbnailStyle'],
    properties: {
      name: { type: 'string', minLength: 2 }, audience: { type: 'string', minLength: 3 }, tone: { type: 'string', minLength: 3 },
      visualLanguage: { type: 'string', minLength: 3 }, pacing: { enum: ['calm', 'steady', 'fast', 'kinetic'] },
      formats: { type: 'array', minItems: 1, items: { enum: ['short', 'long'] } }, thumbnailStyle: { type: 'string', minLength: 3 },
      safetyProfile: { enum: ['standard', 'true_crime'] },
    },
  },
  claims: {
    type: 'object', additionalProperties: false, required: ['claims'],
    properties: {
      people: { type: 'array', maxItems: 30, items: { type: 'object', additionalProperties: false, required: ['name', 'role', 'legalStatus', 'quote'], properties: { name: { type: 'string' }, role: { type: 'string' }, legalStatus: { enum: ['convicted', 'acquitted', 'charged', 'unconvicted', 'unknown'] }, quote: { type: 'string' } } } },
      claims: { type: 'array', maxItems: 40, items: {
      type: 'object', additionalProperties: false, required: ['claim', 'anchors', 'quote', 'sourceId'],
      properties: {
        claim: { type: 'string', minLength: 5 }, topic: { type: 'string' },
        /** exact strings (numbers, dates, names) that must literally appear in the page text */
        anchors: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 } },
        /** verbatim sentence copied from the page */
        quote: { type: 'string', minLength: 8 }, sourceId: { type: 'string' },
      } } },
    },
  },
  topicIdeas: {
    type: 'object', required: ['topics'],
    properties: { topics: { type: 'array', minItems: 3, maxItems: 10, items: { type: 'object', required: ['title', 'story', 'whyFits'], properties: { title: { type: 'string', minLength: 6, maxLength: 120 }, story: { type: 'string', minLength: 12, maxLength: 260 }, whyFits: { type: 'string', minLength: 8, maxLength: 220 } } } } },
  },
  packaging: {
    type: 'object', required: ['hooks', 'titles'],
    properties: {
      hooks: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'object', required: ['text', 'factIds'], properties: { text: { type: 'string', minLength: 8 }, factIds: { type: 'array', minItems: 1, items: { type: 'string' } } } } },
      titles: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'object', required: ['text', 'factIds', 'promise'], properties: { text: { type: 'string', minLength: 8 }, factIds: { type: 'array', minItems: 1, items: { type: 'string' } }, promise: { type: 'string', minLength: 8 } } } },
    },
  },
  outline: {
    type: 'object', required: ['promise', 'chapters', 'payoff'],
    properties: {
      promise: { type: 'string', minLength: 8 }, payoff: { type: 'string', minLength: 8 },
      chapters: { type: 'array', minItems: 1, maxItems: 8, items: { type: 'object', required: ['title', 'factIds', 'rehook'], properties: { title: { type: 'string', minLength: 3 }, factIds: { type: 'array', items: { type: 'string' } }, rehook: { type: 'string' } } } },
    },
  },
  script: {
    type: 'object', additionalProperties: false, required: ['sentences'],
    properties: { sentences: { type: 'array', minItems: 1, items: {
      type: 'object', additionalProperties: false, required: ['text', 'factIds', 'kind'],
      properties: {
        text: { type: 'string', minLength: 2 }, factIds: { type: 'array', items: { type: 'string' } },
        /** claim = states facts; framing = transition/hook/cta with no factual claim */
        kind: { enum: ['claim', 'framing'] },
        beat: { type: 'string' }, intent: { enum: ['reveal_number', 'timeline', 'map', 'document', 'quote', 'comparison', 'list', 'location', 'stock_mood', 'text_only'] },
      } } } },
  },
  /** Film studio (src/film.ts). Loose on purpose: normaliseStory / normaliseScenes check every value and repair what a free model gets wrong. */
  filmPick: { type: 'object', required: ['truth', 'style', 'voice', 'captions', 'music'], properties: { truth: { type: 'string' }, style: { type: 'string' }, drawn: { type: 'string' }, voice: { type: 'string' }, captions: { type: 'string' }, color: { type: 'string' }, music: { type: 'string' }, why: { type: 'string' } } },
  topicQueries: { type: 'object', required: ['queries'], properties: { queries: { type: 'array', minItems: 1, items: { type: 'string' } } } },
  topicCases: { type: 'object', required: ['topics'], properties: { topics: { type: 'array', minItems: 1, items: { type: 'object', required: ['about', 'from'], properties: { about: { type: 'string' }, from: { type: 'array', items: { type: 'integer' } } } } } } },
  topicFit: { type: 'object', required: ['videos'], properties: { videos: { type: 'array', minItems: 1, items: { type: 'object', required: ['i', 'fits'], properties: { i: { type: 'integer' }, fits: { type: 'boolean' }, about: { type: 'string' } } } } } },
  nicheTopics: { type: 'object', required: ['topics'], properties: { topics: { type: 'array', minItems: 1, items: { type: 'object', required: ['idea', 'title', 'from'], properties: { idea: { type: 'string' }, title: { type: 'string' }, why: { type: 'string' }, truth: { type: 'string' }, about: { type: 'string' }, match: { type: 'number' }, from: { type: 'array', items: { type: 'integer' } } } } } } },
  filmStory: { type: 'object', required: ['cast', 'lines'], properties: { titles: { type: 'array', items: { type: 'string' } }, hooks: { type: 'array', items: { type: 'string' } }, cast: { type: 'array', items: { type: 'object', required: ['id', 'role'], properties: { id: { type: 'string' }, gender: { type: 'string' }, role: { type: 'string' }, skin: { type: 'string' }, hair: { type: 'string' } } } }, lines: { type: 'array', minItems: 3, items: { type: 'object', required: ['who', 'text'], properties: { who: { type: 'string' }, text: { type: 'string' } } } } } },
  filmOutline: { type: 'object', required: ['cast', 'parts'], properties: { titles: { type: 'array', items: { type: 'string' } }, hooks: { type: 'array', items: { type: 'string' } }, cast: { type: 'array', items: { type: 'object', required: ['id', 'role'], properties: { id: { type: 'string' }, gender: { type: 'string' }, role: { type: 'string' }, skin: { type: 'string' }, hair: { type: 'string' } } } }, parts: { type: 'array', minItems: 2, items: { type: 'object', required: ['title', 'covers'], properties: { title: { type: 'string' }, covers: { type: 'string' }, ends_on: { type: 'string' }, facts: { type: 'array', items: { type: 'integer' } } } } } } },
  filmLines: { type: 'object', required: ['lines'], properties: { lines: { type: 'array', minItems: 1, items: { type: 'object', required: ['who', 'text'], properties: { who: { type: 'string' }, text: { type: 'string' } } } } } },
  filmJudge: { type: 'object', required: ['retell', 'hook', 'clear', 'logic', 'ending', 'problems'], properties: { retell: { type: 'string' }, hook: { type: 'number' }, clear: { type: 'number' }, logic: { type: 'number' }, ending: { type: 'number' }, problems: { type: 'array', items: { type: 'object', required: ['line', 'why'], properties: { line: { type: 'integer' }, why: { type: 'string' }, fix: { type: 'string' } } } } } },
  filmCheck: { type: 'object', required: ['bad'], properties: { bad: { type: 'array', items: { type: 'object', required: ['line'], properties: { line: { type: 'integer' }, why: { type: 'string' } } } } } },
  filmScenes: { type: 'object', required: ['scenes'], properties: { scenes: { type: 'array', minItems: 1, items: { type: 'object', required: ['line'], properties: { line: { type: 'integer' }, see: { type: 'array', items: { type: 'string' } }, word: { type: 'string' }, place: { type: 'string' }, time: { type: 'string' }, light: { type: 'string' }, screen: { type: 'string' }, camera: { type: 'string' }, move: { type: 'string' }, acts: { type: 'array', items: { type: 'object', properties: { do: { type: 'string' }, word: { type: 'string' }, now: { type: 'boolean' } } } }, focus: { type: 'string' }, cut: { type: 'string' }, people: { type: 'array', items: { type: 'object', properties: { who: { type: 'string' }, at: { type: 'string' }, pose: { type: 'string' }, feel: { type: 'string' }, hold: { type: 'string' }, enter: { type: 'string' }, then: { type: 'object', properties: { word: { type: 'string' }, pose: { type: 'string' }, feel: { type: 'string' } } } } } }, show: { type: 'array', items: { type: 'object', properties: { type: { type: 'string' }, text: { type: 'string' }, name: { type: 'string' }, icon: { type: 'string' }, who: { type: 'string' }, word: { type: 'string' } } } }, sound: { type: 'array', items: { type: 'object', properties: { word: { type: 'string' }, sound: { type: 'string' } } } }, card: { type: 'object', properties: { type: { type: 'string' }, name: { type: 'string' }, value: { type: 'string' }, label: { type: 'string' }, minutes: { type: 'number' }, places: { type: 'array', items: { type: 'string' } }, items: { type: 'array', items: { type: 'string' } }, left: { type: 'object', properties: { big: { type: 'string' }, label: { type: 'string' } } }, right: { type: 'object', properties: { big: { type: 'string' }, label: { type: 'string' } } } } }, image: { type: 'object', properties: { search: { type: 'string' }, alt: { type: 'array', items: { type: 'string' } }, kind: { type: 'string' }, effect: { type: 'string' }, look: { type: 'string' } } } } } } , music: { type: 'array', items: { type: 'object', properties: { line: { type: 'integer' }, mood: { type: 'string' } } } } } },
  filmPack: { type: 'object', required: ['titles', 'description'], properties: { titles: { type: 'array', minItems: 1, items: { type: 'string' } }, description: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } }, hashtags: { type: 'array', items: { type: 'string' } }, pinned: { type: 'string' }, thumbs: { type: 'array', items: { type: 'object', properties: { style: { type: 'string' }, words: { type: 'string' }, text: { type: 'string' }, hot: { type: 'string' }, scene: { type: 'integer' }, who: { type: 'string' }, who2: { type: 'string' }, feel: { type: 'string' }, feel2: { type: 'string' }, object: { type: 'string' }, objects: { type: 'array', items: { type: 'string' } }, labels: { type: 'array', items: { type: 'string' } }, photo: { type: 'string' }, stamp: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, first: { type: 'string' }, second: { type: 'string' }, label: { type: 'string' }, result: { type: 'string' } } } }, title_card: { type: 'object', properties: { top: { type: 'string' }, main: { type: 'string' } } } } },
} as const
export type SchemaName = keyof typeof SCHEMAS

const ajv = new Ajv({ allErrors: true, strict: false })
const validators = Object.fromEntries(Object.entries(SCHEMAS).map(([k, v]) => [k, ajv.compile(v)])) as Record<SchemaName, ReturnType<typeof ajv.compile>>

export interface ParseResult<T> { ok: boolean; value?: T; errors: string[] }
const LEGAL_WORDS: Record<string, string> = { convicted: 'convicted', guilty: 'convicted', sentenced: 'convicted', acquitted: 'acquitted', cleared: 'acquitted', charged: 'charged', accused: 'charged', indicted: 'charged', arrested: 'charged', unconvicted: 'unconvicted', suspect: 'unconvicted', suspected: 'unconvicted', alleged: 'unconvicted', unknown: 'unknown', none: 'unknown' }
/** Models word the same thing many ways. Fix the SHAPE only (field names, legal-status synonyms, stray fields); every quote, anchor and number is still verified against the page afterwards, and "convicted" still needs the quote to say so. */
function coerceClaims(v: any): any {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !Array.isArray(v.claims)) return v // wrong overall shape: stays invalid
  const str = (x: unknown) => (typeof x === 'string' ? x : x == null ? '' : String(x))
  const obj = (x: any) => x && typeof x === 'object' && !Array.isArray(x)
  return {
    ...v,
    claims: v.claims.filter(obj).map((c: any) => ({ claim: str(c.claim), ...(c.topic != null ? { topic: str(c.topic) } : {}), anchors: (Array.isArray(c.anchors) ? c.anchors : c.anchors != null ? [c.anchors] : []).map(str).filter(Boolean), quote: str(c.quote), sourceId: str(c.sourceId) || '?' })),
    ...(Array.isArray(v.people) ? { people: v.people.filter(obj).map((p: any) => ({ name: str(p.name), role: str(p.role) || 'unknown', legalStatus: LEGAL_WORDS[str(p.legalStatus).toLowerCase().trim()] ?? 'unknown', quote: str(p.quote) })) } : {}),
  }
}
/** Mends the slips models make: a quote mark left bare inside a sentence, a missing or an extra comma, a line break inside a text. Good JSON comes out unchanged. */
export function mendJson(t: string): string {
  let o = '', inside = false; const next = (i: number) => { let j = i; while (j < t.length && /\s/.test(t[j])) j++; return j }
  for (let i = 0; i < t.length; i++) { const c = t[i]
    if (inside) {
      if (c === '\\') { o += c + (t[++i] ?? ''); continue } if (c === '\n' || c === '\r' || c === '\t') { o += ' '; continue } if (c !== '"') { o += c; continue }
      const j = next(i + 1), n = t[j]; let ends = j >= t.length || n === '}' || n === ']' || n === ':' || (n === '"' && /[\r\n]/.test(t.slice(i + 1, j)))
      if (n === ',') { const m = t[next(j + 1)]; ends = m === '"' || m === '{' || m === '[' || m === '}' || m === ']' || /^(-?\d+[.\d]*\s*[,}\]]|(true|false|null)\s*[,}\]])/.test(t.slice(next(j + 1), next(j + 1) + 24)) }
      if (ends) { inside = false; o += c; if (n === '"') o += ',' } else o += '\\"'
      continue
    }
    if (c === '"') { inside = true; o += c; continue }
    const n = t[next(i + 1)]; if (c === ',' && (n === '}' || n === ']')) continue
    o += c; if ((c === '}' || c === ']') && (n === '{' || n === '[' || n === '"')) o += ','
  }
  return o
}
/** Extracts JSON from a model reply (plain, fenced ```json, or surrounded by prose) and validates it. */
/** Topic lists come back with the right content in the wrong wrapper: a bare list, another name for it, "3" for 3. The content is judged afterwards either way. */
const LISTS: Partial<Record<SchemaName, string>> = { topicQueries: 'queries', topicFit: 'videos', nicheTopics: 'topics', topicCases: 'topics' }
function reshape(v: any, key: string): any {
  let L = Array.isArray(v) ? v : v?.[key]; if (!Array.isArray(L) && v && typeof v === 'object') { const A = Object.values(v).filter(Array.isArray); if (A.length === 1) L = A[0] } if (!Array.isArray(L)) return v
  const int = (x: any) => (typeof x === 'string' && /^\s*#?\d+\s*$/.test(x) ? Number(x.replace(/\D/g, '')) : x)
  return { [key]: L.map((x: any) => (key === 'queries' ? (typeof x === 'string' ? x : x?.query ?? x?.search ?? '') : { ...x, ...('i' in (x ?? {}) ? { i: int(x.i) } : {}), ...(typeof x?.fits === 'string' ? { fits: /^true|yes$/i.test(x.fits) } : {}), ...('from' in (x ?? {}) ? { ...(typeof x.match === 'string' ? { match: Number.parseFloat(x.match) || 0 } : {}), from: (Array.isArray(x.from) ? x.from : String(x.from).split(/[,\s]+/)).map(int).filter(Number.isInteger) } : {}) })) }
}
export function parseModelJson<T = unknown>(text: string, schema: SchemaName): ParseResult<T> {
  const candidates: string[] = []
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i); if (fence) candidates.push(fence[1])
  candidates.push(text.trim())
  const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a >= 0 && b > a) candidates.push(text.slice(a, b + 1))
  if (LISTS[schema]) { const p = text.indexOf('['), q = text.lastIndexOf(']'); if (p >= 0 && q > p && (a < 0 || p < a)) candidates.push(text.slice(p, q + 1)) }
  let lastErr = 'No JSON object found in the reply.'
  for (const c of candidates) {
    let v: unknown
    try { v = JSON.parse(c) } catch (e) { try { v = JSON.parse(mendJson(c)) } catch { lastErr = `Not valid JSON: ${(e as Error).message}`; continue } }
    if (schema === 'claims') v = coerceClaims(v); if (LISTS[schema]) v = reshape(v, LISTS[schema]!)
    const fn = validators[schema]
    if (fn(v)) return { ok: true, value: v as T, errors: [] }
    return { ok: false, errors: (fn.errors ?? []).map((e) => `${e.instancePath || '(root)'} ${e.message}`) }
  }
  return { ok: false, errors: [lastErr] }
}
