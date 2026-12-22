/**
 * Phone-run job records. A job is a few small JSON files in the PRIVATE jobs repo (jobs/<id>/...), written only by workflows:
 *   request.json   what was asked (kind + input)
 *   status.json    where it is: queued | running | waiting | done | failed, plus what it is waiting for
 *   result.json    what it produced (topic batch, facts table summary, script)
 *   table.json     the full facts table (research jobs)
 *   approval.json  the user's approvals: facts (research job) and script hash (script job)
 * Everything here is pure: the file store and the model/search calls are injected, so it is tested with mocks and runs unchanged in the workflow.
 * Gates (also enforced here, not only in the app): no script before the facts are approved; no render unless the stored script's hash equals the approved hash.
 */
import { scriptHash } from './approval'
import { checkScript, type ScriptSentence, type SafetyProfile } from './scriptcheck'
import type { FactsTable } from './research'

export type JobKind = 'topics' | 'research' | 'script' | 'render'
export type JobState = 'queued' | 'running' | 'waiting' | 'done' | 'failed'
export type Waiting = 'facts_approval' | 'script_approval'
export interface JobStatus { id: string; kind: JobKind; state: JobState; step?: string; message?: string; waitingFor?: Waiting; updatedAt: string; runUrl?: string; release?: { tag: string; assetId: number; name: string; bytes?: number } }
export interface JobFs { read(path: string): Promise<string | null>; write(path: string, text: string): Promise<void> }
export const P = { dir: (id: string) => `jobs/${id}`, request: (id: string) => `jobs/${id}/request.json`, status: (id: string) => `jobs/${id}/status.json`, result: (id: string) => `jobs/${id}/result.json`, table: (id: string) => `jobs/${id}/table.json`, approval: (id: string) => `jobs/${id}/approval.json`, job: (id: string) => `jobs/${id}/job.json` }
export const ID_RE = /^[a-z0-9][a-z0-9-]{5,39}$/

export interface ApprovalFile { facts?: { approvedAt: string }; script?: { scriptHash: string; approvedAt: string; reviewed: string[] } }
const rd = async <T>(fs: JobFs, p: string): Promise<T | null> => { const t = await fs.read(p); if (t == null) return null; try { return JSON.parse(t) as T } catch { return null } }
const wr = (fs: JobFs, p: string, v: unknown) => fs.write(p, JSON.stringify(v, null, 1) + '\n')

export interface RunDeps {
  fs: JobFs; now: () => string; mask?: (s: string) => string
  topics: (input: Record<string, unknown>) => Promise<unknown>
  research: (input: Record<string, unknown>) => Promise<FactsTable>
  script: (table: FactsTable, input: Record<string, unknown>) => Promise<{ sentences: ScriptSentence[]; [k: string]: unknown }>
  /** summary numbers for the research result shown on the phone */ summarise?: (t: FactsTable) => Record<string, unknown>
}
export async function setStatus(fs: JobFs, now: () => string, id: string, kind: JobKind, patch: Partial<JobStatus>): Promise<JobStatus> {
  const prev = await rd<JobStatus>(fs, P.status(id)); const next: JobStatus = { ...(prev ?? { id, kind, state: 'queued' as JobState }), ...patch, id, kind, updatedAt: now() }
  if (patch.state && patch.state !== 'waiting' && !('waitingFor' in patch)) delete next.waitingFor
  await wr(fs, P.status(id), next); return next
}
const countBy = (t: FactsTable) => { const c: Record<string, number> = {}; for (const f of t.facts) { const k = f.metadata ? 'metadata' : f.status; c[k] = (c[k] ?? 0) + 1 } return c }

/** Runs topics, research or script. Never throws: a failure becomes status "failed" with a plain message (and keys masked). */
export async function runJob(d: RunDeps, id: string, kind: JobKind, input: Record<string, unknown>): Promise<JobStatus> {
  const { fs, now } = d; const mask = d.mask ?? ((s: string) => s)
  await wr(fs, P.request(id), { id, kind, input, createdAt: now() })
  const fail = (message: string) => setStatus(fs, now, id, kind, { state: 'failed', message: mask(message).slice(0, 400), step: undefined })
  try {
    if (kind === 'topics') {
      await setStatus(fs, now, id, kind, { state: 'running', step: 'searching and ranking topics' })
      await wr(fs, P.result(id), await d.topics(input)); return setStatus(fs, now, id, kind, { state: 'done', step: undefined, message: 'Topic batch ready.' })
    }
    if (kind === 'research') {
      await setStatus(fs, now, id, kind, { state: 'running', step: 'searching, reading sources and checking facts' })
      const table = await d.research(input); await wr(fs, P.table(id), table)
      await wr(fs, P.result(id), { topic: input.topic, counts: countBy(table), facts: table.facts.length, ...(d.summarise?.(table) ?? {}) })
      return setStatus(fs, now, id, kind, { state: 'waiting', waitingFor: 'facts_approval', step: undefined, message: 'Research is done. Read the facts table and approve it (or not) before a script is written.' })
    }
    if (kind === 'script') {
      const from = String(input.from ?? ''); if (!ID_RE.test(from)) return fail('This script job does not say which research job it continues.')
      const src = await rd<JobStatus>(fs, P.status(from)); const ap = await rd<ApprovalFile>(fs, P.approval(from)); const table = await rd<FactsTable>(fs, P.table(from))
      if (!src || src.kind !== 'research' || !table) return fail('The research job it continues was not found.')
      if (!ap?.facts) return fail('Refused: the facts for this topic have not been approved. Approve the facts table first; no script is written before that.')
      await setStatus(fs, now, id, kind, { state: 'running', step: 'writing and checking the script' })
      const draft = await d.script(table, input); const hash = await scriptHash(draft.sentences)
      await wr(fs, P.result(id), { ...draft, scriptHash: hash, from, format: input.format ?? 'long' })
      return setStatus(fs, now, id, kind, { state: 'waiting', waitingFor: 'script_approval', step: undefined, message: 'The script is ready. Read it all and approve it before any voice or video is made.' })
    }
    return fail('Render jobs are started by the render workflow, not here.')
  } catch (e) { return fail(`${(e as Error).message}`) }
}

export interface ApproveInput { id: string; what: 'facts' | 'script'; scriptHash?: string; reviewed?: string[]; safety?: SafetyProfile }
/** Records an approval in the job's own folder. A script approval is accepted only for exactly the script on file (hash must match) and only if it passes every check. */
export async function approveJob(fs: JobFs, now: () => string, a: ApproveInput): Promise<{ ok: true; status: JobStatus } | { ok: false; message: string }> {
  const st = await rd<JobStatus>(fs, P.status(a.id)); if (!st) return { ok: false, message: 'No such job.' }
  const ap: ApprovalFile = (await rd<ApprovalFile>(fs, P.approval(a.id))) ?? {}
  if (a.what === 'facts') {
    if (st.kind !== 'research' || st.state !== 'waiting') return { ok: false, message: 'Only a finished research job that is waiting can have its facts approved.' }
    ap.facts = { approvedAt: now() }; await wr(fs, P.approval(a.id), ap)
    return { ok: true, status: await setStatus(fs, now, a.id, 'research', { state: 'done', message: 'Facts approved. You can now ask for a script.' }) }
  }
  if (st.kind !== 'script' || st.state !== 'waiting') return { ok: false, message: 'Only a script that is waiting for approval can be approved.' }
  const res = await rd<{ sentences: ScriptSentence[]; from: string }>(fs, P.result(a.id)); if (!res) return { ok: false, message: 'The script is missing.' }
  const hash = await scriptHash(res.sentences)
  if (!a.scriptHash || a.scriptHash !== hash) return { ok: false, message: 'The script changed since you read it, or the hash does not match. Reload it and read it again.' }
  const table = await rd<FactsTable>(fs, P.table(res.from)); if (!table) return { ok: false, message: 'The facts table for this script is missing.' }
  const chk = checkScript(res.sentences, table, { safety: a.safety }); const reviewed = new Set((a.reviewed ?? []).map((x) => x.toLowerCase()))
  if (!chk.ok) return { ok: false, message: `The script has ${chk.errors.length} problem(s) that block approval.` }
  const missing = chk.reviewFlags.filter((f) => !reviewed.has(f.name.toLowerCase())); if (missing.length) return { ok: false, message: `Review how ${missing.map((m) => m.name).join(', ')} ${missing.length === 1 ? 'is' : 'are'} described before approving.` }
  ap.script = { scriptHash: hash, approvedAt: now(), reviewed: a.reviewed ?? [] }; await wr(fs, P.approval(a.id), ap)
  return { ok: true, status: await setStatus(fs, now, a.id, 'script', { state: 'done', message: 'Script approved. You can now ask for the video.' }) }
}

export interface RenderJobFile { id: string; format: 'short' | 'long'; topic: string; title: string; voice: { engine: string; name: string }; approval: { scriptHash: string; approvedAt: string }; sentences: { text: string; kind: 'claim' | 'framing'; factIds: string[] }[]; style?: { look?: string; captions?: string }; avoidNames?: string[] }
/** The render gate. Builds the job file the render script reads, or says why not. Re-checks everything from the stored files; trusts nothing the caller says. */
export async function buildRenderJob(fs: JobFs, id: string, from: string, o: { voice?: string; captions?: string } = {}): Promise<{ ok: true; job: RenderJobFile } | { ok: false; message: string }> {
  if (!ID_RE.test(from)) return { ok: false, message: 'Bad script job id.' }
  const st = await rd<JobStatus>(fs, P.status(from)); const ap = await rd<ApprovalFile>(fs, P.approval(from)); const res = await rd<{ sentences: ScriptSentence[]; from: string; format?: 'short' | 'long'; packaging?: { titles?: { text: string; ok: boolean }[] } }>(fs, P.result(from))
  if (!st || st.kind !== 'script' || !res) return { ok: false, message: 'That script was not found.' }
  if (!ap?.script) return { ok: false, message: 'Refused: this script has not been approved.' }
  if (ap.script.scriptHash !== (await scriptHash(res.sentences))) return { ok: false, message: 'Refused: the script on file is not the one that was approved.' }
  const factsOk = await rd<ApprovalFile>(fs, P.approval(res.from)); if (!factsOk?.facts) return { ok: false, message: 'Refused: the facts behind this script were never approved.' }
  const req = await rd<{ input?: { topic?: string } }>(fs, P.request(res.from))
  const title = res.packaging?.titles?.find((t) => t.ok)?.text ?? req?.input?.topic ?? 'Video'
  return { ok: true, job: { id, format: res.format ?? 'long', topic: req?.input?.topic ?? title, title, voice: { engine: 'kokoro', name: o.voice ?? 'af_heart' }, approval: { scriptHash: ap.script.scriptHash, approvedAt: ap.script.approvedAt }, sentences: res.sentences.map((s) => ({ text: s.text, kind: s.kind, factIds: s.factIds })), style: o.captions ? { captions: o.captions } : undefined } }
}
