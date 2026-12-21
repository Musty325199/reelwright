import { AllProvidersExhausted, NoProviderConfigured, type Router } from './router'
import type { Capability } from './types'

export interface PipelineStep { id: string; cap: Capability; input: unknown }
export interface StepResult {
  id: string; state: 'done' | 'failed' | 'paused'; provider?: string; label?: string
  fellBackFrom?: string[]; messages: string[]; error?: string; resumeAt?: number; cached?: boolean
}
export interface PipelineState { jobId: string; status: 'done' | 'paused' | 'failed'; next: number; steps: StepResult[]; outputs: Record<string, unknown>; resumeAt?: number }

/** Runs steps in order through the router. Pauses (does not fail) when every provider of a step is cooling until a known reset, so the job can resume there. */
export async function runPipeline(router: Router, steps: PipelineStep[], jobId: string, prev?: PipelineState): Promise<PipelineState> {
  const st: PipelineState = prev ? { ...prev, steps: prev.steps.filter((s) => s.state === 'done'), status: 'done', resumeAt: undefined } : { jobId, status: 'done', next: 0, steps: [], outputs: {} }
  for (let i = st.next; i < steps.length; i++) {
    const s = steps[i]
    try {
      const r = await router.run(s.cap, s.input, { jobId })
      st.steps.push({ id: s.id, state: 'done', provider: r.provider, label: r.label, fellBackFrom: r.fellBackFrom, messages: r.messages, cached: r.cached })
      st.outputs[s.id] = r.output; st.next = i + 1
    } catch (e) {
      if (e instanceof AllProvidersExhausted && e.resumeAt != null) {
        st.steps.push({ id: s.id, state: 'paused', messages: [], error: e.attempts.map((a) => `${a.provider}: ${a.reason}`).join(' | '), resumeAt: e.resumeAt })
        st.status = 'paused'; st.resumeAt = e.resumeAt; st.next = i; return st
      }
      const msg = e instanceof NoProviderConfigured ? e.message : e instanceof AllProvidersExhausted ? `${e.message}: ${e.attempts.map((a) => `${a.provider} ${a.reason}`).join(' | ')}` : (e as Error).message
      st.steps.push({ id: s.id, state: 'failed', messages: [], error: msg }); st.status = 'failed'; st.next = i; return st
    }
  }
  st.next = steps.length; return st
}
