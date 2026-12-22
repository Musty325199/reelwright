/** Shot intents and the relevance check for stock results. Deterministic and offline: no model call, so it costs nothing and gives the same answer every time.
 *  Every sentence gets an intent (subject, setting, mood, three queries from specific to general, a fallback card type). A stock result is used only when its own
 *  title/tags match the intent on at least two distinct ideas, one of them the subject or setting. Otherwise the fallback card is used and the reason is recorded. */
import type { Asset } from './types'

export type FallbackType = 'title' | 'document' | 'quote' | 'counter' | 'timeline' | 'place' | 'drawn' | 'clip_slot'
export type ShotMode = 'stock' | 'card' | 'clip_slot'
export interface ShotIntent {
  sentence: number; mode: ShotMode; text: string
  subject: string[]; setting: string[]; mood: string[]; proper: string[]
  queries: string[]; fallback: FallbackType
  /** why this mode was chosen, in plain words (shown on the contact sheet) */ why: string
  /** stock is only accepted if the file's own title/tags name these (places, events) */ mustName: string[]
}
export interface Verdict { ok: boolean; matched: string[]; reason: string }

const SETTINGS = 'harbour harbor port pier dock marina street alley road city town village skyline office courtroom court forest woods mountain hillside hill valley beach shore coast sea ocean river lake desert farm field factory warehouse airport station bridge house home school hospital vault bank market museum library kitchen island garden park church castle tunnel highway'.split(' ')
const MOODS = 'quiet calm peaceful still dark tense bright golden misty foggy stormy lonely busy sunrise sunset morning evening night dawn dusk winter summer autumn spring rainy snowy empty crowded'.split(' ')
const ABSTRACT = 'money cash profit loss losses debt collapse collapsed decision decisions fear trust failure success risk growth value price prices cost costs deal deals scheme plan plans idea ideas problem problems reason reasons truth lie lies power control'.split(' ')
const SYN: string[][] = [
  ['harbour', 'harbor', 'port', 'pier', 'dock', 'marina', 'boat', 'boats', 'ship', 'ships', 'quay', 'jetty', 'wharf'],
  ['wave', 'waves', 'surf', 'swell', 'breakers'], ['sea', 'ocean', 'seascape', 'seaside'], ['water', 'lake', 'river'],
  ['sunrise', 'dawn', 'sunup', 'daybreak', 'morning'], ['sunset', 'dusk', 'evening'],
  ['city', 'town', 'skyline', 'urban', 'cityscape'], ['street', 'road', 'alley', 'avenue'],
  ['forest', 'woods', 'trees', 'woodland'], ['mountain', 'mountains', 'hill', 'hillside', 'peak', 'summit'],
  ['court', 'courtroom', 'judge', 'trial'], ['money', 'cash', 'coins', 'banknotes', 'currency'], ['gull', 'gulls', 'seagull', 'seagulls', 'bird', 'birds'],
]
const STOPWORDS = new Set('this that with from have been were what when where which while their there these those would could should about after before again also because being between during every first just later more most other over since some still than then them they very will your into onto upon across along around through under until within without while next comes come goes going makes made make takes took take gets got give gave says said saying tells told says like such much many only even ever never always often really quite rather slow slowly fast quickly roll rolls rolled rest rests rested circle circles grow grows grew changes changed change again end ends above below beside near among behind toward towards beyond within inside outside against while stone'.split(' '))
const ADJ = /^(?:wooden|golden|silver|rusty|ancient|modern|small|large|tall|empty|heavy|rough|smooth|green|yellow|brown|white|black|blue|grey|gray|giant|little|great|dark|bright|distant|narrow|broken|crowded|tiny|huge)$/i
const VERBISH = /(?:ing|ed|ly)$/i
const META = /\b(?:this is a test|test of|render pipeline|the pipeline|this video|in this video|next comes|clip supplied|supplied by|channel owner|end of the test|captions? burned|subscribe|welcome back|let'?s begin|before we start)\b/i
const norm = (w: string) => { const x = w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return x.length > 3 && x.endsWith('s') && !x.endsWith('ss') ? x.slice(0, -1) : x }
const group = (w: string) => { const n = norm(w); const g = SYN.findIndex((s) => s.some((x) => norm(x) === n)); return g >= 0 ? `g${g}` : n }
const words = (t: string) => t.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean)

export function properNouns(text: string): string[] {
  const ws = words(text); const out: string[] = []
  ws.forEach((w, i) => { if (i > 0 && /^\p{Lu}/u.test(w) && w.length > 1 && !/^(I|The|A|An)$/.test(w)) out.push(w) })
  for (const y of text.match(/\b(?:1[5-9]|20)\d{2}\b/g) ?? []) out.push(y)
  return [...new Set(out)]
}

export interface IntentOptions { topic?: string; avoidNames?: string[]; clipSlot?: boolean }
export function intentFor(text: string, sentence: number, o: IntentOptions = {}): ShotIntent {
  const base = { sentence, text, subject: [] as string[], setting: [] as string[], mood: [] as string[], proper: [] as string[], queries: [] as string[], mustName: [] as string[] }
  if (o.clipSlot) return { ...base, mode: 'clip_slot', fallback: 'clip_slot', why: 'This sentence is the slot for the clip you upload. It never gets stock footage.' }
  if (META.test(text)) return { ...base, mode: 'card', fallback: 'title', why: 'The sentence is about the video or pipeline itself, so there is nothing real to show: title card.' }
  const avoid = new Set((o.avoidNames ?? []).flatMap((n) => n.toLowerCase().split(/\s+/)))
  const proper = properNouns(text); const people = proper.filter((p) => avoid.has(p.toLowerCase()))
  const quoted = /["“”]/.test(text); const num = /\$\s?\d|\b\d[\d,.]*\s?(?:million|billion|percent|%|people|boxes|years|days)\b/i.test(text)
  const yrs = proper.filter((x) => /^\d{4}$/.test(x)); const placey = /\b(?:in|at|near|from|outside|inside|across|to)\s+(?:the\s+)?\p{Lu}/u.test(text)
  const fallbackFor = (): FallbackType => quoted ? 'quote' : num ? 'counter' : yrs.length ? 'timeline' : proper.length ? (placey ? 'place' : 'document') : 'drawn'
  const ws = words(text).filter((w, i) => !(i > 0 && /^\p{Lu}/u.test(w)) && !(avoid.has(w.toLowerCase())))
  const low = ws.map((w) => w.toLowerCase())
  const setting = [...new Set(low.filter((w) => SETTINGS.includes(w)))]; const mood = [...new Set(low.filter((w) => MOODS.includes(w)))]
  const abstract = low.filter((w) => ABSTRACT.includes(w))
  const subject = [...new Set(low.filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !SETTINGS.includes(w) && !MOODS.includes(w) && !ABSTRACT.includes(w) && !VERBISH.test(w) && !ADJ.test(w)))].slice(0, 3)
  const filled = { ...base, subject, setting, mood, proper }
  if (people.length) return { ...filled, mode: 'card', fallback: fallbackFor(), why: `Names a real person (${people.join(', ')}). The studio never fetches stock for a named person: ${fallbackFor()} card, or upload a photo yourself.` }
  if (abstract.length >= 1 && subject.length + setting.length < 2) return { ...filled, mode: 'card', fallback: num ? 'counter' : 'drawn', why: `Abstract idea (${abstract.join(', ')}): shown as a drawn scene or card, not literal stock.` }
  if (subject.length + setting.length === 0) return { ...filled, mode: 'card', fallback: fallbackFor(), why: 'No concrete thing to show in this sentence.' }
  const places = proper.filter((p) => !/^\d{4}$/.test(p)); const years = proper.filter((p) => /^\d{4}$/.test(p))
  const mustName = [...places, ...years.length && places.length === 0 ? years : []].slice(0, 3)
  const core = [...subject.slice(0, 2), ...setting.slice(0, 1)]; const mdy = mood.slice(0, 1)
  const q = [[...core, ...mdy].join(' '), core.join(' '), (setting[0] ?? subject[0])]
  const queries = [...new Set(q.map((s) => s.trim()).filter(Boolean))]
  return { ...filled, mode: 'stock', queries, fallback: fallbackFor(), mustName, why: mustName.length ? `Names a specific place or event (${mustName.join(', ')}): stock only if the file's own title names it.` : 'Concrete scene: stock, checked against its title and tags.' }
}

/** Does this result really show what the shot needs? The subject (or, with no subject word, the setting) must be in the file's title or its first five tags,
 *  so a castle photo that lists "pier" as its ninth tag does not pass for a pier shot. At least two distinct ideas must match overall. */
export function judgeAsset(a: Pick<Asset, 'title' | 'tags'>, it: ShotIntent): Verdict {
  const tags = a.tags ?? []; const hay = [a.title ?? '', ...tags].join(' ')
  const hw = words(hay).map((w) => ({ w: norm(w), g: group(w) })); const have = new Set(hw.map((x) => x.g)); const hayLow = hay.toLowerCase()
  const strength = (c: string) => Math.min(2, new Set(hw.filter((x) => x.g === c).map((x) => x.w)).size)
  const head = new Set(words([a.title ?? '', ...tags.slice(0, 5)].join(' ')).map(group))
  if (!hay.trim()) return { ok: false, matched: [], reason: 'the file has no title or tags to check' }
  if (it.mustName.length) {
    const named = it.mustName.filter((n) => hayLow.includes(n.toLowerCase()))
    if (!named.length) return { ok: false, matched: [], reason: `title does not name ${it.mustName.join(' / ')}` }
  }
  const concepts = [...new Set([...it.subject, ...it.setting, ...it.mood].map(group))]
  const core = new Set([...it.subject, ...it.setting].map(group)); const sett = new Set(it.setting.map(group))
  const matched = concepts.filter((c) => have.has(c)); const coreHit = matched.filter((c) => core.has(c))
  const label = (c: string) => [...it.subject, ...it.setting, ...it.mood].find((w) => group(w) === c) ?? c
  const need = Math.min(2, concepts.length); const power = matched.reduce((n, c) => n + strength(c), 0)
  if (coreHit.length === 0) return { ok: false, matched: matched.map(label), reason: matched.length ? 'matches only a mood word' : 'no subject or setting word in its title or tags' }
  if (power < need) return { ok: false, matched: matched.map(label), reason: `matches only "${label(matched[0])}", the shot needs at least ${need} ideas` }
  const must = it.subject.length ? [group(it.subject[0])] : [...sett]
  if (!must.some((c) => head.has(c))) return { ok: false, matched: matched.map(label), reason: `"${must.map(label).join(' / ')}" is only a minor tag, not what the file is about` }
  return { ok: true, matched: matched.map(label), reason: `title/tags match: ${matched.map(label).join(', ')}` }
}

export interface Candidate { /** small preview saved at plan time (providers forbid permanent hotlinking) */ thumbFile?: string; id: string; kind: 'video' | 'image'; url: string; thumb?: string; title?: string; tags?: string[]; license: string; creator?: string; page?: string; query: string; matched: string[]; score: number }
export type Choice = { type: 'candidate'; id: string } | { type: 'card' } | { type: 'upload' }
export interface ShotEntry { sentence: number; text: string; mode: ShotMode; fallback: FallbackType; why: string; intent: ShotIntent; candidates: Candidate[]; rejected: { title: string; reason: string }[]; choice: Choice; locked: boolean; /** sentence is in the user's own slot */ slot?: boolean }
export interface ShotPlan { jobId: string; createdAt: string; entries: ShotEntry[] }
export type SearchFn = (kind: 'stock_video' | 'stock_image', query: string) => Promise<Asset[]>

/** Plan the shots for a whole script. Pure given `search`: same search results, same plan, on any machine. Candidates are ranked by how many ideas match, then by query specificity, then by id;
 *  an asset is chosen for at most one sentence. */
export async function planShots(sentences: { text: string }[], o: { jobId: string; topic: string; avoidNames?: string[]; clipSentence?: number; keep?: number; now?: string }, search: SearchFn): Promise<ShotPlan> {
  const entries: ShotEntry[] = []; const taken = new Set<string>()
  for (let i = 0; i < sentences.length; i++) {
    const it = intentFor(sentences[i].text, i, { topic: o.topic, avoidNames: o.avoidNames, clipSlot: i === o.clipSentence })
    const e: ShotEntry = { sentence: i, text: sentences[i].text, mode: it.mode, fallback: it.fallback, why: it.why, intent: it, candidates: [], rejected: [], choice: it.mode === 'clip_slot' ? { type: 'upload' } : { type: 'card' }, locked: false, slot: it.mode === 'clip_slot' }
    if (it.mode === 'stock') {
      const seen = new Set<string>()
      for (let qi = 0; qi < it.queries.length; qi++) { if (e.candidates.length >= (o.keep ?? 8) / 2) break; for (const kind of ['stock_video', 'stock_image'] as const) {
        for (const a of await search(kind, it.queries[qi])) {
          if (seen.has(a.id)) continue; seen.add(a.id)
          const v = judgeAsset(a, it)
          if (!v.ok) { e.rejected.push({ title: `${a.title ?? a.id}`.slice(0, 70), reason: v.reason }); continue }
          e.candidates.push({ id: a.id, kind: a.kind === 'video' ? 'video' : 'image', url: a.url, thumb: a.thumb, title: a.title, tags: a.tags?.slice(0, 8), license: a.license, creator: a.creator, page: a.pageUrl, query: it.queries[qi], matched: v.matched, score: v.matched.length * 10 - qi })
        }
      } }
      e.candidates.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)); e.candidates = e.candidates.slice(0, o.keep ?? 8); e.rejected.sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0)); e.rejected = e.rejected.slice(0, 8)
      const pick = e.candidates.find((c) => !taken.has(c.id))
      if (pick) { e.choice = { type: 'candidate', id: pick.id }; taken.add(pick.id) } else e.why = `No stock result passed the relevance check for ${it.queries.map((q) => `"${q}"`).join(', ')}; a ${it.fallback} card is used instead.`
    }
    entries.push(e)
  }
  return { jobId: o.jobId, createdAt: o.now ?? new Date().toISOString(), entries }
}
