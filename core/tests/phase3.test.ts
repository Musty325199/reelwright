import { describe, expect, it } from 'vitest'
import { makeWorld, CHAINS } from './world'
import { BUSINESS, TRUE_CRIME, SENTENCES, ctx, fixtureChains, type FixtureNiche } from '../fixtures/phase3'
import {
  MemoryStore, ManualInputRequired, Router, buildManualRequest, checkScript, makeAsk, newCache, parseModelJson, runResearch, submitManualReply,
  PresetStore, STARTER_PRESETS, acceptLicense, parseCommons, commonsImage, commonsVideo, PersonQueryBlocked, requireVidiqApproval, VidiqNotApproved, type FactsTable, type ScriptSentence, type SchemaName,
} from '../src'

const setup = (n: FixtureNiche, o: Parameters<typeof fixtureChains>[1] = {}, manual = false) => {
  const log = { search: 0, fetch: 0, llm: 0 }; const router = new Router(fixtureChains(n, { ...o, log }), { store: new MemoryStore(), ctx: ctx() }); const cache = newCache()
  return { router, cache, log, run: () => runResearch(router, makeAsk(router, cache, { manual }), cache, { topic: n.topic, fixture: true, publishers: n.publishers }) }
}
const byAnchor = (t: FactsTable, a: string) => t.facts.find((f) => f.anchors.includes(a))!

describe('manual LLM mode', () => {
  const input = { system: 'sys', prompt: 'Extract claims from X' }
  it('shows the exact prompt and the schema', () => {
    const r = buildManualRequest('claims:u', input, 'claims', 1000)
    expect(r.promptText).toContain('Extract claims from X'); expect(r.promptText).toContain('SYSTEM INSTRUCTIONS'); expect(r.promptText).toContain('"claims"'); expect(r.promptText).toContain('Do not invent')
  })
  it('accepts a valid reply, including fenced JSON and surrounding prose', () => {
    const r = buildManualRequest('c', input, 'claims', 1)
    const body = JSON.stringify({ claims: [{ claim: 'A claim here', anchors: ['5'], quote: 'five is the number', sourceId: 'S1' }] })
    expect(submitManualReply(r, body).ok).toBe(true)
    expect(submitManualReply(r, 'Here you go:\n```json\n' + body + '\n```\nHope that helps').ok).toBe(true)
  })
  it.each([['not json at all'], ['{"claims": "nope"}'], ['{"claims":[{"claim":"x"}]}'], ['{"claims":[],"extra":1}']])('rejects an invalid reply %#', (reply) => {
    const res = submitManualReply(buildManualRequest('c', input, 'claims', 1), reply)
    expect(res.ok).toBe(false); if (!res.ok) { expect(res.errors.length).toBeGreaterThan(0); expect(res.hint).toMatch(/Nothing was saved/) }
  })
  it('every schema rejects empty objects and wrong enums', () => {
    for (const s of ['nicheProfile', 'claims', 'script'] as SchemaName[]) expect(parseModelJson('{}', s).ok).toBe(false)
    expect(parseModelJson('{"sentences":[{"text":"hello there","factIds":[],"kind":"opinion"}]}', 'script').ok).toBe(false)
  })
  it('round trip: all providers exhausted -> ManualInputRequired -> paste -> resume without repeating work', async () => {
    const s = setup(BUSINESS, { llmDown: true })
    const err = await s.run().then(() => null, (e) => e)
    expect(err).toBeInstanceOf(ManualInputRequired); const first = err as ManualInputRequired
    expect(first.request.promptText).toContain(BUSINESS.pages[0].url)
    const searchesBefore = s.log.search, fetchesBefore = s.log.fetch
    // user pastes a reply for every page, one pause at a time
    for (let guard = 0; guard < 20; guard++) {
      let e: ManualInputRequired | null = null
      try { await s.run(); break } catch (x) { if (!(x instanceof ManualInputRequired)) throw x; e = x }
      const url = /URL: (\S+)/.exec(e.request.input.prompt)![1]
      const m = BUSINESS.model[url] ?? { claims: [] }
      const reply = submitManualReply(e.request, JSON.stringify({ ...m, claims: m.claims.map((c) => ({ ...c, sourceId: 'S1' })) }))
      expect(reply.ok).toBe(true); if (reply.ok) s.cache.answers[e.key] = reply.value
    }
    const table = await s.run()
    expect(byAnchor(table, '$480,000').status).toBe('disputed'); expect(byAnchor(table, '310').status).toBe('confirmed')
    expect(s.log.search).toBe(searchesBefore); expect(s.log.fetch).toBe(fetchesBefore) // resume never re-searched or re-fetched
  })
  it('one automatic repair attempt, then manual', async () => {
    const ok = setup(BUSINESS, { garbageReplies: 1 }); await expect(ok.run()).resolves.toBeTruthy()
    const bad = setup(BUSINESS, { garbageReplies: 99 }); await expect(bad.run()).rejects.toBeInstanceOf(ManualInputRequired)
  })
  it('manual mode on goes straight to the paste step without calling a model', async () => {
    const s = setup(BUSINESS, {}, true); await expect(s.run()).rejects.toBeInstanceOf(ManualInputRequired); expect(s.log.llm).toBe(0)
  })
})

describe('research verification (business fixture)', () => {
  it('never fetches YouTube pages (found by the live run)', async () => {
    const s = setup(BUSINESS); const fetched: string[] = []
    s.cache.hits = [{ title: 'video', url: 'https://www.youtube.com/watch?v=abc', snippet: 'x'.repeat(80) }, { title: 'short link', url: 'https://youtu.be/abc', snippet: 'y'.repeat(80) }, ...BUSINESS.pages.slice(0, 2).map((p) => ({ title: p.title ?? 't', url: p.url, snippet: '' }))]
    const t = await s.run(); for (const x of t.sources) fetched.push(x.url)
    expect(fetched.some((u) => /youtu/.test(u))).toBe(false); expect(t.sources.length).toBe(2)
  })
  it('labels everything as fixture', async () => {
    const t = await setup(BUSINESS).run(); expect(t.fixture).toBe(true); expect(t.risks[0].kind).toBe('fixture'); expect(t.facts.every((f) => f.fixture)).toBe(true)
  })
  it('confirms only when two INDEPENDENT sources state it; a syndicated copy is not a second source', async () => {
    const t = await setup(BUSINESS).run(); const sale = byAnchor(t, '$480,000')
    expect(sale.status).toBe('disputed') // still two independent origins, but a rival figure exists
    const groups = new Set(sale.support.map((s) => s.group)); expect(groups.size).toBe(2); expect(sale.support.length).toBe(3)
    const founded = byAnchor(t, '2014'); expect(founded.status).toBe('single_source') // newswire + its syndicated copy only
    expect(t.risks.some((r) => r.kind === 'syndicated')).toBe(true)
  })
  it('rejects a model-invented quote and records why', async () => {
    const t = await setup(BUSINESS).run()
    expect(t.facts.some((f) => f.claim.includes('CEO said'))).toBe(false)
    expect(t.rejected).toEqual([expect.objectContaining({ reason: expect.stringContaining('quote does not appear') })]); expect(t.risks.some((r) => r.kind === 'rejected_claims')).toBe(true)
  })
  it('flags the $480,000 vs $500,000 disagreement instead of picking one', async () => {
    const t = await setup(BUSINESS).run(); expect(t.disputes).toHaveLength(1); expect(t.disputes[0].topic).toContain('sale price')
    expect(t.risks.some((r) => r.kind === 'disputed' && r.message.includes('$500,000'))).toBe(true); expect(byAnchor(t, '$500,000').status).toBe('disputed'); expect(byAnchor(t, '$480,000').status).toBe('disputed')
  })
  it('a bare year on a thin page is not confirmed by pages that merely mention that year', async () => {
    const t = await setup(BUSINESS).run(); const f = byAnchor(t, '2021') ; expect(f.status).not.toBe('confirmed'); expect(f.issues.join(' ')).toMatch(/very short/)
  })
  it('records an unfetchable page as a failure, never as a source', async () => {
    const t = await setup(BUSINESS).run(); expect(t.fetchFailures.map((f) => f.url)).toContain('https://down.example/streamnest')
    expect(t.risks.some((r) => r.kind === 'missing_source')).toBe(true); expect(t.sources.some((s) => s.url.includes('down.example') && s.kind === 'page')).toBe(false)
  })
  it('snippet-only sources can never confirm anything', async () => {
    const t = await setup(BUSINESS).run(); const snip = t.sources.find((s) => s.url.includes('down.example'))
    if (snip) expect(snip.kind).toBe('snippet')
    for (const f of t.facts) expect(f.support.every((s) => t.sources.find((x) => x.id === s.sourceId)!.kind === 'page')).toBe(true)
  })
  it('every fact quote and anchor literally appears in its fetched page text', async () => {
    const t = await setup(BUSINESS).run()
    for (const f of t.facts) { const page = t.sources.find((s) => s.id === f.sourceId)!.text.toLowerCase(); expect(page).toContain(f.quote.toLowerCase()); for (const a of f.anchors) expect(f.quote.toLowerCase()).toContain(a.toLowerCase()) }
  })
})

describe('script check (business fixture)', () => {
  const claim = (text: string, factIds: string[]): ScriptSentence => ({ text, factIds, kind: 'claim' })
  const framing = (text: string): ScriptSentence => ({ text, factIds: [], kind: 'framing' })
  const rule = (r: ReturnType<typeof checkScript>, name: string) => r.errors.filter((e) => e.rule === name)
  it('passes a clean script and lists nothing', async () => {
    const t = await setup(BUSINESS).run(); const sale = byAnchor(t, '$480,000'); const rival = byAnchor(t, '$500,000'); const staff = byAnchor(t, '310')
    const r = checkScript([framing('So what actually happened next?'), claim('Sources differ on the price: Newswire Example says $480,000 and Cloud Ledger Example says $500,000.', [sale.id, rival.id]), claim(`The company laid off 310 employees, as reported by ${staff.reportedBy}.`, [staff.id])], t)
    expect(r.errors).toEqual([]); expect(r.ok).toBe(true)
  })
  it('blocks a number that is not in the cited facts, and says which', async () => {
    const t = await setup(BUSINESS).run(); const sale = byAnchor(t, '$480,000')
    const r = checkScript([claim('Lantern Holdings bought StreamNest for $520,000 on March 3, 2021.', [sale.id])], t)
    expect(r.ok).toBe(false); expect(rule(r, 'number_not_in_facts')[0].message).toContain('$520,000')
  })
  it('blocks unknown fact ids, missing fact ids, unverified facts, numbers in framing', async () => {
    const t = await setup(BUSINESS).run(); const sale = byAnchor(t, '$480,000')
    const r = checkScript([claim('Something happened.', ['F99']), claim('Another thing happened.', []), framing('In just 3 days everything changed.'), claim('Lantern Holdings bought StreamNest.', [sale.id])], t)
    expect(rule(r, 'unknown_fact')).toHaveLength(1); expect(rule(r, 'no_fact_ids')).toHaveLength(1); expect(rule(r, 'framing_has_number')).toHaveLength(1)
    const unv = { ...t, facts: t.facts.map((f) => (f.id === sale.id ? { ...f, status: 'unverified' as const } : f)) }
    expect(rule(checkScript([claim('Lantern Holdings bought StreamNest.', [sale.id])], unv), 'unverified_fact')).toHaveLength(1)
  })
  it('requires "reported by <publisher>" for single-source facts', async () => {
    const t = await setup(BUSINESS).run(); const users = byAnchor(t, '2.4 million'); expect(users.status).toBe('single_source')
    expect(rule(checkScript([claim('At its peak it had 2.4 million registered users.', [users.id])], t), 'single_source_wording')).toHaveLength(1)
    expect(rule(checkScript([claim(`At its peak it had 2.4 million registered users, reported by ${users.reportedBy}.`, [users.id])], t), 'single_source_wording')).toHaveLength(0)
  })
  it('blocks an invented name and an invented quote', async () => {
    const t = await setup(BUSINESS).run(); const sale = byAnchor(t, '$480,000')
    const r = checkScript([claim('Marcus Fenwick signed the $480,000 deal.', [sale.id]), claim('The founders said "we never saw it coming at all".', [sale.id])], t)
    expect(rule(r, 'name_not_in_facts').some((e) => e.message.includes('Marcus Fenwick'))).toBe(true); expect(rule(r, 'quote_not_in_facts')).toHaveLength(1)
  })
  it('accepts a verbatim quote from a cited fact', async () => {
    const t = await setup(BUSINESS).run(); const sale = byAnchor(t, '$480,000')
    expect(checkScript([claim(`The report said "${SENTENCES.bq.sale}"`, [sale.id])], t).errors.filter((e) => e.rule === 'quote_not_in_facts')).toEqual([])
  })
})

describe('true crime fixture', () => {
  it('confirms the theft across the court docket and the local paper; the repost is not a third source', async () => {
    const t = await setup(TRUE_CRIME).run(); const theft = byAnchor(t, 'October 14, 2021'); expect(theft.status).toBe('confirmed'); expect(new Set(theft.support.map((s) => s.group)).size).toBe(2)
    expect(byAnchor(t, 'twenty minutes').status).toBe('single_source') // courier + its repost
  })
  it('does not let the model call an accused person "convicted"', async () => {
    const t = await setup(TRUE_CRIME).run()
    expect(t.people.find((p) => p.name === 'Odalys Pemberton')!.legalStatus).toBe('convicted')
    expect(t.people.find((p) => p.name === 'Tobias Wrenfield')!.legalStatus).toBe('charged') // charged and pleaded not guilty: never "convicted"
  })
  const mk = async () => { const t = await setup(TRUE_CRIME).run(); return { t, theft: byAnchor(t, 'October 14, 2021'), charge: byAnchor(t, 'July 1, 2022'), conv: byAnchor(t, 'June 9, 2022'), guard: byAnchor(t, 'twenty minutes') } }
  const c = (text: string, ids: string[]): ScriptSentence => ({ text, factIds: ids, kind: 'claim' })
  it('blocks unhedged wording about the unconvicted person and flags them for review', async () => {
    const { t, charge } = await mk()
    const bad = checkScript([c('Tobias Wrenfield planned the whole thing on July 1, 2022.', [charge.id])], t, { safety: 'true_crime' })
    expect(bad.errors.some((e) => e.rule === 'unconvicted_wording')).toBe(true); expect(bad.reviewFlags[0]).toMatchObject({ name: 'Tobias Wrenfield', sentences: [1] })
    const good = checkScript([c('Tobias Wrenfield was charged with conspiracy on July 1, 2022 and pleaded not guilty.', [charge.id])], t, { safety: 'true_crime' })
    expect(good.errors.filter((e) => e.rule === 'unconvicted_wording')).toEqual([]); expect(good.reviewFlags).toHaveLength(1) // still flagged for human review
  })
  it('a named witness needs no hedge and no review flag', async () => {
    const { t, guard } = await mk(); const r = checkScript([c('Night guard Priya Anselm left her post for twenty minutes, according to Harlow Courier Example.', [guard.id])], t, { safety: 'true_crime' })
    expect(r.errors).toEqual([]); expect(r.reviewFlags).toEqual([])
  })
  it('allows plain wording for the convicted person, with no review flag', async () => {
    const { t, conv } = await mk(); const r = checkScript([c('According to County Court Docket Example, Odalys Pemberton was convicted of grand theft on June 9, 2022 and sentenced to 4 years.', [conv.id])], t, { safety: 'true_crime' })
    expect(r.errors).toEqual([]); expect(r.reviewFlags).toEqual([])
  })
  it('blocks imagined scenes, graphic wording and dialogue with no source', async () => {
    const { t, theft } = await mk()
    const r = checkScript([c('Picture this: the thief slips in at night.', [theft.id]), c('The scene was gory and graphic.', [theft.id]), c('She whispered that it was done.', [])], t, { safety: 'true_crime' })
    for (const name of ['imagined_scene', 'graphic', 'dialogue_without_fact']) expect(r.errors.some((e) => e.rule === name), name).toBe(true)
  })
  it('the same script is not blocked by crime-specific rules under the standard profile', async () => {
    const { t, charge } = await mk(); const r = checkScript([c('Tobias Wrenfield planned the whole thing on July 1, 2022.', [charge.id])], t)
    expect(r.errors.some((e) => e.rule === 'unconvicted_wording')).toBe(false)
  })
})

describe('niche presets and demand gate', () => {
  it('starter presets are data and editable; saving overrides without mutating the starter', async () => {
    const ps = new PresetStore(new MemoryStore()); const list = await ps.list(); expect(list.map((p) => p.id)).toEqual(STARTER_PRESETS.map((p) => p.id))
    const edited = await ps.save({ ...STARTER_PRESETS[0], tone: 'Edited tone' }); expect(edited.origin).toBe('user')
    const after = await ps.list(); expect(after.find((p) => p.id === STARTER_PRESETS[0].id)!.tone).toBe('Edited tone'); expect(STARTER_PRESETS[0].tone).not.toBe('Edited tone')
    await ps.remove(STARTER_PRESETS[0].id); expect((await ps.list()).find((p) => p.id === STARTER_PRESETS[0].id)!.tone).toBe(STARTER_PRESETS[0].tone)
  })
  it('true crime preset uses the true_crime safety profile; no preset stores raw colours', () => {
    expect(STARTER_PRESETS.find((p) => p.id.includes('true-crime'))!.safetyProfile).toBe('true_crime'); expect(JSON.stringify(STARTER_PRESETS)).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })
  it('vidIQ cannot be used without an approval for that topic with a quoted cost', () => {
    expect(() => requireVidiqApproval(undefined, 't')).toThrow(VidiqNotApproved)
    expect(() => requireVidiqApproval({ quotedCredits: 5, approvedAt: 1, approvedFor: 'other' }, 't')).toThrow(VidiqNotApproved)
    expect(requireVidiqApproval({ quotedCredits: 5, approvedAt: 1, approvedFor: 't' }, 't').quotedCredits).toBe(5)
  })
})

describe('stock sources: Commons, person guard, Openverse', () => {
  const page = (id: number, over: Record<string, unknown> = {}, md: Record<string, string> = {}, mediatype = 'BITMAP') => ({ pageid: id, index: id, title: `File:Thing ${id}.jpg`, imageinfo: [{ url: `https://u.test/${id}.jpg`, descriptionurl: `https://c.test/${id}`, mediatype, width: 4000, height: 3000, extmetadata: Object.fromEntries(Object.entries({ LicenseShortName: 'CC BY 4.0', Artist: 'A. Author', ...md }).map(([k, v]) => [k, { value: v }])), ...over }] })
  const j = (...p: unknown[]) => ({ query: { pages: Object.fromEntries(p.map((x: any) => [x.pageid, x])) } })
  it('accepts only CC BY, CC BY-SA, CC0 and public domain', () => {
    for (const ok of ['CC BY 4.0', 'CC BY-SA 3.0', 'cc-by-sa-4.0', 'CC0', 'CC0 1.0 Universal', 'Public domain', 'PD-old-70']) expect(acceptLicense(ok), ok).toBeTruthy()
    for (const no of ['CC BY-NC 4.0', 'CC BY-ND 2.0', 'Fair use', 'All rights reserved', '', undefined]) expect(acceptLicense(no as string), String(no)).toBeNull()
  })
  it('keeps licence + author as a short label and drops unaccepted, personality-rights and people-category files', () => {
    const out = parseCommons(j(page(1), page(2, {}, { LicenseShortName: 'CC BY-NC 4.0' }), page(3, {}, { Restrictions: 'trademarked|personality' }), page(4, {}, { Categories: 'Buildings|Portrait photographs' }), page(5, {}, { LicenseShortName: 'CC BY-SA 4.0', Artist: '<a href="u">Jane &amp; Co</a>' }), page(6, {}, {}, 'VIDEO')), 'image', 10)
    expect(out.map((a) => a.id)).toEqual(['commons:1', 'commons:5']); expect(out[1].label).toBe('Wikimedia Commons · CC BY-SA 4.0 (share-alike) · Jane & Co'); expect(out[1].attribution).toContain('via Wikimedia Commons')
  })
  it('sends a compliant User-Agent, searches the File namespace and filters by type', async () => {
    const w = makeWorld(); await w.router({}, { stock_image: [commonsImage] }).run('stock_image', { query: 'old brass lock', max: 3 })
    const req = w.requests.find((x) => x.id === 'commons_image')!; const u = decodeURIComponent(req.url).replace(/\+/g, ' ')
    expect(u).toContain('generator=search'); expect(u).toContain('gsrnamespace=6'); expect(u).toContain('old brass lock filetype:bitmap'); expect(u).toContain('iiextmetadatafilter=LicenseShortName')
    const h = req.init!.headers as Record<string, string>; expect(h['user-agent']).toMatch(/Reelwright\/.*\(https:\/\//); expect(h['api-user-agent']).toBeTruthy()
    const v = makeWorld(); await v.router({}, { stock_video: [commonsVideo] }).run('stock_video', { query: 'rain window' }); expect(decodeURIComponent(v.requests[0].url)).toContain('filetype:video')
  })
  it('blocks person queries before any provider is called', async () => {
    const w = makeWorld(); const r = w.router()
    for (const q of ['portrait of the suspect', 'a woman walking', 'crowd at the courthouse', 'CEO speech']) await expect(r.run('stock_image', { query: q })).rejects.toBeInstanceOf(PersonQueryBlocked)
    expect(w.requests.length).toBe(0)
    for (const q of ['old brass lock', 'courthouse exterior at night', 'museum gallery', 'rain on window']) await expect(r.run('stock_image', { query: q })).resolves.toBeTruthy()
  })
  it('chains: Pixabay is first, Commons next, Openverse is third and treated as 10 per day', () => {
    expect(CHAINS.stock_image.map((a) => a.id)).toEqual(['pixabay_image', 'commons_image', 'openverse', 'engine_graphics_image']); expect(CHAINS.stock_video.map((a) => a.id)).toEqual(['pixabay_video', 'commons_video', 'engine_graphics_video'])
    expect(CHAINS.stock_image.find((a) => a.id === 'openverse')!.limitHint).toMatchObject({ limit: 10, period: 'day' })
  })
})
