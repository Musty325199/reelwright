import { type SchemaName, SCHEMAS, parseModelJson } from './schemas'
import type { LlmIn } from './types'

/**
 * Manual LLM mode. When every provider is exhausted, or the user picks manual mode, the job moves to a
 * `waiting` step that exposes the EXACT prompt (system + user + schema instructions). The user pastes the
 * model's reply; it is validated against the same schema, and on success the job continues as if a provider had answered.
 */
export interface ManualRequest {
  id: string; stepId: string; createdAt: number; schema: SchemaName
  /** exactly what to paste into any chat model */
  promptText: string
  input: LlmIn
}
export type ManualReplyResult<T = unknown> =
  | { ok: true; value: T; provider: 'manual' }
  | { ok: false; errors: string[]; hint: string }

export function buildManualRequest(stepId: string, input: LlmIn, schema: SchemaName, now: number, ctxNote?: string): ManualRequest {
  const schemaText = JSON.stringify(SCHEMAS[schema], null, 2)
  const promptText = [
    input.system ? `SYSTEM INSTRUCTIONS\n${input.system}\n` : '',
    `TASK\n${input.prompt}\n`,
    ctxNote ? `${ctxNote}\n` : '',
    `OUTPUT FORMAT\nReply with ONE JSON object only (no commentary). It must validate against this JSON Schema:\n${schemaText}\n`,
    `RULES\n- Do not invent sources, quotes, numbers or dates. Use only the material given above.\n- Copy quotes exactly as they appear.`,
  ].filter(Boolean).join('\n')
  return { id: `${stepId}:${now}`, stepId, createdAt: now, schema, promptText, input }
}

export function submitManualReply<T = unknown>(req: ManualRequest, reply: string): ManualReplyResult<T> {
  const r = parseModelJson<T>(reply, req.schema)
  if (r.ok) return { ok: true, value: r.value as T, provider: 'manual' }
  return { ok: false, errors: r.errors, hint: 'Fix the reply (or ask the model to reply with the JSON only) and paste it again. Nothing was saved.' }
}
