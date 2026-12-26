/** Clips for a ranking title, found by the studio (film/py/find.py searches, watches and cuts them). Here is only what goes in and what comes out. */
export interface FindInput { title: string; /** clips he has already been shown or used */ skip?: string[]; /** how often he asked for more */ page?: number }
export interface FoundClip { /** file c<n>.mp4, picture s<n>.jpg */ n: number; key: string; what: string; funny: number; text?: string; seconds: number; moment: number; from: number; to: number; w: number; h: number; /** where the action is */ wx?: number; wy?: number; source: string; page: string; site?: string; views?: number }
/** judge: who watched them. none = every AI was busy, so they are only sorted by how suddenly something happens */
export interface FoundSet { judge: 'ai' | 'own' | 'none'; clips: FoundClip[]; looked?: number; calls?: number; seconds?: number }
export function checkFind(o: unknown): { ok: true; input: FindInput } | { ok: false; message: string } {
  const r = (o ?? {}) as Record<string, unknown>, title = String(r.title ?? '').replace(/[*_`#<>{}[\]"\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60)
  if (title.split(' ').filter(Boolean).length < 2) return { ok: false, message: 'Type the title first, like "Ranking FUNNIEST Cat Fails".' }
  const skip = (Array.isArray(r.skip) ? r.skip : []).filter((x): x is string => typeof x === 'string' && /^[\w-]{3,60}@[\d.]{1,8}$/.test(x)).slice(-400), page = Math.min(9, Math.max(0, Math.round(Number(r.page) || 0)))
  return { ok: true, input: { title, ...(skip.length ? { skip } : {}), ...(page ? { page } : {}) } }
}
