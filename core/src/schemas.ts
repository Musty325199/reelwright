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
} as const
export type SchemaName = keyof typeof SCHEMAS

const ajv = new Ajv({ allErrors: true, strict: false })
const validators = Object.fromEntries(Object.entries(SCHEMAS).map(([k, v]) => [k, ajv.compile(v)])) as Record<SchemaName, ReturnType<typeof ajv.compile>>

export interface ParseResult<T> { ok: boolean; value?: T; errors: string[] }
/** Extracts JSON from a model reply (plain, fenced ```json, or surrounded by prose) and validates it. */
export function parseModelJson<T = unknown>(text: string, schema: SchemaName): ParseResult<T> {
  const candidates: string[] = []
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i); if (fence) candidates.push(fence[1])
  candidates.push(text.trim())
  const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a >= 0 && b > a) candidates.push(text.slice(a, b + 1))
  let lastErr = 'No JSON object found in the reply.'
  for (const c of candidates) {
    let v: unknown
    try { v = JSON.parse(c) } catch (e) { lastErr = `Not valid JSON: ${(e as Error).message}`; continue }
    const fn = validators[schema]
    if (fn(v)) return { ok: true, value: v as T, errors: [] }
    return { ok: false, errors: (fn.errors ?? []).map((e) => `${e.instancePath || '(root)'} ${e.message}`) }
  }
  return { ok: false, errors: [lastErr] }
}
