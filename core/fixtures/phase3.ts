/**
 * FIXTURES. Everything in this file is INVENTED so the research pipeline can be tested before any API key exists.
 * Companies, people, places, prices and dates are fictional. No page here is a real article, and no fact here is real.
 * The research output built from these pages carries `fixture: true` and shows a banner in the UI.
 */
import { type Adapter, type Ctx, ProviderError, type SearchHit, type FetchOut, type LlmIn } from '../src'

export interface FixturePage { url: string; title: string; text: string; failFetch?: boolean }
export interface FixtureClaim { claim: string; topic?: string; anchors: string[]; quote: string }
export interface FixturePerson { name: string; role: string; legalStatus: 'convicted' | 'acquitted' | 'charged' | 'unconvicted' | 'unknown'; quote: string }
export interface FixtureNiche { topic: string; pages: FixturePage[]; model: Record<string, { claims: FixtureClaim[]; people?: FixturePerson[] }>; publishers: Record<string, string> }

// ---------- niche 1: business / tech collapse (fictional company "StreamNest") ----------
const bq = {
  sale: 'Lantern Holdings agreed to buy StreamNest for $480,000 on March 3, 2021.',
  staff: 'The company laid off 310 employees in the month after the sale.',
  founded: 'StreamNest was founded in 2014 by two former teachers.',
  rival: 'Analysts at the blog Cloud Ledger put the price at $500,000, rounded up from a leaked memo.',
  users: 'At its peak StreamNest had 2.4 million registered users.',
}
const filler = {
  wire: 'Our correspondent covered the announcement from the press room, where reporters waited for a statement about the future of the product and the roadmap that investors had been promised during earlier funding rounds. Markets were quiet and the broader sector barely moved on the news throughout the afternoon. A spokesperson for the buyer declined to comment further and said any questions about the transition should go through the usual investor channels.',
  daily: 'Business Daily spoke to former customers who described the app as simple and cheerful, though several said the support queue grew slow in the final year. Industry observers argued that the pattern is familiar, with small teams building a loved product and then running short of patience and cash. One former contractor said the mood at the company changed quickly once the new owners started reviewing every recurring cost line by line.',
  blog: 'This post collects scattered notes from a long weekend of reading forum threads, old changelogs and archived screenshots. It is opinion, not reporting, and the author says so more than once. Readers should treat every figure here as a starting point for their own checking rather than an answer. Where a number appears without a link, it is because the original post has since been deleted from the forum where it first appeared.',
}
export const BUSINESS: FixtureNiche = {
  topic: 'Why StreamNest collapsed after its sale',
  publishers: { 'newswire.example': 'Newswire Example', 'businessdaily.example': 'Business Daily Example', 'syndicate.example': 'Syndicate Example', 'cloudledger.example': 'Cloud Ledger Example', 'paywalled.example': 'Paywalled Example' },
  pages: [
    { url: 'https://newswire.example/streamnest-sale', title: 'StreamNest sold', text: `[FIXTURE] ${bq.sale} ${bq.founded} ${bq.staff} ${filler.wire}` },
    { url: 'https://businessdaily.example/streamnest', title: 'What went wrong at StreamNest', text: `[FIXTURE] Business Daily reports that ${bq.sale} ${bq.staff} ${bq.users} ${filler.daily}` },
    // a syndicated copy of the first page under another domain: must NOT count as a second source
    { url: 'https://syndicate.example/news/streamnest-sale', title: 'StreamNest sold (syndicated)', text: `[FIXTURE] ${bq.sale} ${bq.founded} ${filler.wire}` },
    { url: 'https://cloudledger.example/notes', title: 'Notes on StreamNest', text: `[FIXTURE] ${bq.rival} ${filler.blog}` },
    { url: 'https://paywalled.example/streamnest', title: 'StreamNest', text: '[FIXTURE] Subscribe to keep reading. StreamNest was sold in 2021 for an undisclosed sum.' },
    { url: 'https://down.example/streamnest', title: 'unreachable', text: '', failFetch: true },
  ],
  model: {
    'https://newswire.example/streamnest-sale': { claims: [
      { claim: 'Lantern Holdings bought StreamNest for $480,000 on March 3, 2021.', topic: 'sale price', anchors: ['$480,000', 'March 3, 2021'], quote: bq.sale },
      { claim: 'StreamNest was founded in 2014.', topic: 'founding year', anchors: ['2014'], quote: bq.founded },
      { claim: '310 employees were laid off in the month after the sale.', topic: 'layoffs', anchors: ['310'], quote: bq.staff },
      // INVENTED by the "model": the quote is not on the page. Must be rejected.
      { claim: 'The CEO said the sale was a mistake.', anchors: ['mistake'], quote: 'The chief executive later admitted the sale was a mistake.' },
    ] },
    'https://businessdaily.example/streamnest': { claims: [
      { claim: 'Lantern Holdings bought StreamNest for $480,000 on March 3, 2021.', topic: 'sale price', anchors: ['$480,000', 'March 3, 2021'], quote: bq.sale },
      { claim: '310 employees were laid off in the month after the sale.', topic: 'layoffs', anchors: ['310'], quote: bq.staff },
      { claim: 'StreamNest peaked at 2.4 million registered users.', topic: 'peak users', anchors: ['2.4 million'], quote: bq.users },
    ] },
    'https://syndicate.example/news/streamnest-sale': { claims: [
      { claim: 'Lantern Holdings bought StreamNest for $480,000 on March 3, 2021.', topic: 'sale price', anchors: ['$480,000', 'March 3, 2021'], quote: bq.sale },
    ] },
    'https://cloudledger.example/notes': { claims: [
      { claim: 'A blog put the price at $500,000.', topic: 'sale price', anchors: ['$500,000'], quote: bq.rival },
    ] },
    'https://paywalled.example/streamnest': { claims: [
      { claim: 'StreamNest was sold in 2021.', topic: 'sale year', anchors: ['2021'], quote: 'StreamNest was sold in 2021 for an undisclosed sum.' },
    ] },
  },
}

// ---------- niche 2: true crime (fictional case "the Harlow Creek astrolabe theft"; invented people, no violence) ----------
const cq = {
  theft: 'The brass astrolabe was stolen from the Harlow Creek Museum on October 14, 2021, and the museum valued it at $2.1 million.',
  alarm: 'Records show the alarm was disabled at 2:40 a.m.',
  convicted: 'Odalys Pemberton was convicted of grand theft on June 9, 2022 and sentenced to 4 years.',
  charged: 'Tobias Wrenfield was charged with conspiracy on July 1, 2022 and pleaded not guilty.',
  denied: 'Wrenfield, who has denied wrongdoing, is awaiting trial.',
  guard: 'Night guard Priya Anselm told investigators she left her post for twenty minutes.',
}
const cfill = {
  court: 'This summary is compiled from the public docket for the matter and is provided for information only. It lists filings in the order received and does not include sealed exhibits. Readers seeking certified copies should apply to the clerk of the county court during ordinary office hours. Entries are updated by court staff and may lag behind hearings held that week; times shown are local to the courthouse and are not adjusted for daylight saving.',
  local: 'The Harlow Creek Courier has followed the case since the first press conference outside the museum steps. Residents described a quiet town where the museum is a point of pride, and several said they now double check the locks on the community hall and library. The museum board has thanked volunteers for their patience and said the building will reopen to visitors once a review of its security arrangements is complete.',
}
export const TRUE_CRIME: FixtureNiche = {
  topic: 'The Harlow Creek astrolabe theft',
  publishers: { 'courtdocs.example': 'County Court Docket Example', 'harlowcourier.example': 'Harlow Courier Example', 'aggregator.example': 'Aggregator Example' },
  pages: [
    { url: 'https://courtdocs.example/docket/21-0417', title: 'Docket summary', text: `[FIXTURE] ${cq.theft} ${cq.alarm} ${cq.convicted} ${cq.charged} ${cfill.court}` },
    { url: 'https://harlowcourier.example/astrolabe', title: 'Astrolabe case', text: `[FIXTURE] ${cq.theft} ${cq.denied} ${cq.guard} ${cfill.local}` },
    { url: 'https://aggregator.example/harlow/astrolabe', title: 'Astrolabe case (repost)', text: `[FIXTURE] ${cq.theft} ${cq.denied} ${cq.guard} ${cfill.local}` },
  ],
  model: {
    'https://courtdocs.example/docket/21-0417': {
      claims: [
        { claim: 'The astrolabe was stolen on October 14, 2021 and valued at $2.1 million.', topic: 'theft', anchors: ['October 14, 2021', '$2.1 million'], quote: cq.theft },
        { claim: 'The alarm was disabled at 2:40 a.m.', topic: 'alarm', anchors: ['2:40 a.m.'], quote: cq.alarm },
        { claim: 'Odalys Pemberton was convicted of grand theft and sentenced to 4 years.', topic: 'conviction', anchors: ['June 9, 2022', '4 years'], quote: cq.convicted },
        { claim: 'Tobias Wrenfield was charged with conspiracy on July 1, 2022.', topic: 'charge', anchors: ['July 1, 2022'], quote: cq.charged },
      ],
      people: [
        { name: 'Odalys Pemberton', role: 'defendant', legalStatus: 'convicted', quote: cq.convicted },
        // the "model" over-claims here: says convicted though the quote only says charged. Must be downgraded.
        { name: 'Tobias Wrenfield', role: 'defendant', legalStatus: 'convicted', quote: cq.charged },
      ],
    },
    'https://harlowcourier.example/astrolabe': { claims: [
      { claim: 'The astrolabe was stolen on October 14, 2021 and valued at $2.1 million.', topic: 'theft', anchors: ['October 14, 2021', '$2.1 million'], quote: cq.theft },
      { claim: 'Night guard Priya Anselm left her post for twenty minutes.', topic: 'guard', anchors: ['twenty minutes'], quote: cq.guard },
    ], people: [{ name: 'Priya Anselm', role: 'witness', legalStatus: 'unknown', quote: cq.guard }] },
    'https://aggregator.example/harlow/astrolabe': { claims: [
      { claim: 'Night guard Priya Anselm left her post for twenty minutes.', topic: 'guard', anchors: ['twenty minutes'], quote: cq.guard },
    ] },
  },
}
export const SENTENCES = { bq, cq }

// ---------- deterministic adapters that replay a fixture ----------
/** Deterministic stand-in for the model on the Phase 4 tasks. It parses the fact brief from the prompt and writes plain template sentences, so the REAL generator, checks and approval gate run against it. */
export function fixtureTaskReply(prompt: string) {
  const facts = [...prompt.matchAll(/^(F\d+) \| (CONFIRMED|SINGLE SOURCE[^|]*|DISPUTED[^|]*) \| (.*)$/gm)].map((m) => ({ id: m[1], status: m[2].startsWith('CONFIRMED') ? 'confirmed' : m[2].startsWith('SINGLE') ? 'single' : 'disputed', by: /reported by ([^"|]+)"/.exec(m[2])?.[1]?.trim() ?? '', claim: m[3].trim() }))
  const disputes = [...prompt.matchAll(/"(Sources differ: [^"]+)" citing facts ([F\d, ]+)\./g)].map((m) => ({ text: m[1], ids: m[2].split(',').map((x) => x.trim()).filter(Boolean) }))
  const plain = facts.filter((f) => f.status !== 'disputed'); const conf = plain.filter((f) => f.status === 'confirmed')
  const say = (f: typeof facts[number]) => (f.status === 'single' ? `${f.claim.replace(/\.$/, '')}, reported by ${f.by}.` : f.claim)
  const task = /^TASK: (\w+)/.exec(prompt)![1]
  if (task === 'packaging') {
    const h = (/STRONGEST VERIFIED MOMENTS/.test(prompt) && conf.length ? conf : plain).slice(0, 3); const t = (conf.length ? conf : plain).slice(0, 3)
    const pick = <T,>(a: T[], i: number) => a[i % Math.max(a.length, 1)]
    return { hooks: [0, 1, 2].map((i) => ({ text: pick(h, i) ? `Start with what the record shows. ${say(pick(h, i))}` : 'Start with what the record shows.', factIds: pick(h, i) ? [pick(h, i).id] : [] })),
      titles: [0, 1, 2].map((i) => ({ text: ['What the record shows', 'The record, step by step', 'What happened, from the sources'][i], factIds: pick(t, i) ? [pick(t, i).id] : [], promise: 'Walks through the sourced facts in order and says where sources differ.' })) }
  }
  if (task === 'outline') {
    const half = Math.ceil(plain.length / 2); const groups = [plain.slice(0, half), plain.slice(half)].filter((g) => g.length)
    return { promise: 'A sourced account of what happened, with each claim tied to its source.', chapters: groups.map((g, i) => ({ title: i === 0 ? 'The record' : 'What followed', factIds: g.map((f) => f.id), rehook: i === 0 ? 'Next, what came after that.' : 'Last, where the sources disagree.' })), payoff: 'That is the record as the sources give it.' }
  }
  const half = Math.ceil(plain.length / 2); const groups = [plain.slice(0, half), plain.slice(half)].filter((g) => g.length)
  const S: { text: string; factIds: string[]; kind: 'claim' | 'framing'; beat: string }[] = []
  S.push({ text: plain[0] ? `Start with what the record shows. ${say(plain[0])}` : 'Start with what the record shows.', factIds: plain[0] ? [plain[0].id] : [], kind: plain[0] ? 'claim' : 'framing', beat: 'hook' })
  S.push({ text: 'By the end you will know what the sources agree on and where they do not.', factIds: [], kind: 'framing', beat: 'promise' })
  groups.forEach((g, gi) => {
    for (const f of g.slice(gi === 0 && plain[0] ? 1 : 0)) S.push({ text: say(f), factIds: [f.id], kind: 'claim', beat: `ch:${gi + 1}` })
    if (gi === 0 && disputes.length) for (const d of disputes) S.push({ text: d.text, factIds: d.ids, kind: 'claim', beat: `ch:${gi + 1}` })
    if (gi < groups.length - 1) S.push({ text: 'Next, what came after that.', factIds: [], kind: 'framing', beat: `rehook:${gi + 1}` })
  })
  S.push({ text: 'That is the record as the sources give it.', factIds: [], kind: 'framing', beat: 'payoff' })
  return { sentences: S }
}

export function fixtureChains(n: FixtureNiche, opts: { garbageReplies?: number; llmDown?: boolean; log?: { search: number; fetch: number; llm: number } } = {}) {
  const log = opts.log ?? { search: 0, fetch: 0, llm: 0 }; let garbage = opts.garbageReplies ?? 0
  const search: Adapter = { id: 'fixture_search', label: 'Fixture search', capability: 'search', envKeys: [], call: async () => { log.search++; return { output: n.pages.map<SearchHit>((p) => ({ title: p.title, url: p.url, snippet: p.text.slice(0, 160) })) } } }
  const fetchA: Adapter = { id: 'fixture_fetch', label: 'Fixture fetch', capability: 'fetch', envKeys: [], call: async (i: { url: string }) => {
    log.fetch++; const p = n.pages.find((x) => x.url === i.url); if (!p || p.failFetch) throw new ProviderError('server', 'fixture page unreachable')
    return { output: { url: p.url, title: p.title, text: p.text } satisfies FetchOut }
  } }
  const llm: Adapter = { id: 'fixture_llm', label: 'Fixture model', capability: 'llm', envKeys: [], call: async (i: LlmIn) => {
    log.llm++
    if (opts.llmDown) throw new ProviderError('quota', 'fixture model out of quota')
    if (garbage > 0) { garbage--; return { output: { text: 'Sure! Here are the claims: not json at all', model: 'fixture' } } }
    if (i.prompt.startsWith('TASK: ')) return { output: { text: JSON.stringify(fixtureTaskReply(i.prompt)), model: 'fixture' } }
    const url = /URL: (\S+)/.exec(i.prompt)?.[1] ?? ''; const sid = /sourceId: (\S+)/.exec(i.prompt)?.[1] ?? 'S0'; const m = n.model[url] ?? { claims: [] }
    return { output: { text: JSON.stringify({ ...m, claims: m.claims.map((c) => ({ ...c, sourceId: sid })) }), model: 'fixture' } }
  } }
  return { search: [search], fetch: [fetchA], llm: [llm] }
}
export const ctx = (now = Date.UTC(2026, 11, 22)): Ctx => ({ fetch: (async () => new Response('no network in fixtures', { status: 500 })) as unknown as typeof fetch, env: {}, now: () => now })
