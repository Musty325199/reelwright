import type { FactsTable } from './research'
import { checkScript, type CheckResult, type SafetyProfile, type ScriptSentence } from './scriptcheck'
import type { StateStore } from './types'

/**
 * The approval gate. Voiceover and rendering are refused by the ROUTER itself unless an approval record exists for the job
 * (see Router.run, capabilities tts and render). Editing the script after approval changes its hash, which revokes the approval.
 */
export interface Approval { jobId: string; scriptHash: string; approvedAt: number; title?: string; hook?: string; reviewed: string[]; sentences: number }
export class ApprovalRequired extends Error { constructor(public cap: string, public jobId?: string) { super(`Not approved: ${cap} will not start until you approve the script${jobId ? ` for job ${jobId}` : ' (no job id was given)'}.`); this.name = 'ApprovalRequired' } }
export class ApprovalBlocked extends Error { constructor(message: string, public result?: CheckResult) { super(message); this.name = 'ApprovalBlocked' } }
export const approvalKey = (jobId: string) => `approval:${jobId}`

async function sha256(s: string): Promise<string> {
  const d = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
/** Hash of exactly what will be spoken and shown: text, kind and cited facts of every sentence, in order. */
export const scriptHash = (sentences: ScriptSentence[]) => sha256(JSON.stringify(sentences.map((s) => [s.text, s.kind, [...s.factIds].sort()])))

export async function getApproval(store: StateStore, jobId: string) { return store.get<Approval>(approvalKey(jobId)) }
export async function revokeApproval(store: StateStore, jobId: string) { await store.set(approvalKey(jobId), undefined as unknown as Approval) }

/** Approves only a script that passes every check and whose flagged people the user has reviewed. Throws ApprovalBlocked otherwise. */
export async function approveScript(store: StateStore, jobId: string, sentences: ScriptSentence[], table: FactsTable, o: { safety?: SafetyProfile; reviewed?: string[]; title?: string; hook?: string; now?: number } = {}): Promise<Approval> {
  const res = checkScript(sentences, table, { safety: o.safety })
  if (!res.ok) throw new ApprovalBlocked(`The script has ${res.errors.length} problem(s) that block approval.`, res)
  const reviewed = new Set((o.reviewed ?? []).map((x) => x.toLowerCase())); const missing = res.reviewFlags.filter((f) => !reviewed.has(f.name.toLowerCase()))
  if (missing.length) throw new ApprovalBlocked(`Review how ${missing.map((m) => m.name).join(', ')} ${missing.length === 1 ? 'is' : 'are'} described before approving.`, res)
  const a: Approval = { jobId, scriptHash: await scriptHash(sentences), approvedAt: o.now ?? Date.now(), title: o.title, hook: o.hook, reviewed: [...(o.reviewed ?? [])], sentences: sentences.length }
  await store.set(approvalKey(jobId), a); return a
}

/** Call before building any voice or render input: true only when this exact script is the approved one. */
export async function isApproved(store: StateStore, jobId: string, sentences: ScriptSentence[]): Promise<boolean> {
  const a = await getApproval(store, jobId); return !!a && a.scriptHash === (await scriptHash(sentences))
}
