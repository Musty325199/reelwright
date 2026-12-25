/**
 * What stays true from one picture to the next. Every scene is planned on its own, so without this a lunch box vanishes after it is given, a stranger pops up
 * between two people, and somebody who sat on a bench is suddenly on his feet. This pass reads the scenes in order and remembers three things:
 *   people   nobody appears out of nowhere (he walks in) and nobody who was there is missing from a wide picture
 *   seats    who sat down stays seated until the script says he got up; he can still talk, cry and point
 *   badges   the number over a head stays until it changes
 *   things   what somebody holds stays with him; when it is given, it is seen changing hands, and then the other one has it
 * Only for the drawn looks. Safe to run twice.
 */
import type { CastMember, FilmPerson, FilmScene, StoryLine } from './film'

/** one name for one thing: the lunch cannot be a cardboard box in one picture and a sandwich in the next */
const FAMILY: { id: string; words: RegExp; names: string[]; draw?: string }[] = [
  { id: 'lunch', words: /\b(lunch(es|box|boxes)?|meals?|packed food)\b/i, names: ['lunchbox', 'bento-box', 'takeout-box', 'box', 'package', 'sandwich', 'pot-of-food'], draw: 'lunchbox' },
  { id: 'money', words: /\b(money|cash|dollars?|naira|coins?|bills?|notes?|savings|wallet)\b/i, names: ['money', 'money-bag', 'dollar-banknote', 'euro-banknote', 'pound-banknote', 'coin'] },
  { id: 'letter', words: /\b(letters?|envelopes?|invitation|mail)\b/i, names: ['letter', 'envelope', 'incoming-envelope', 'love-letter'], draw: 'letter' },
  { id: 'paper', words: /\b(papers?|documents?|contracts?|notes?|lists?|forms?|tests?|exams?|map)\b/i, names: ['paper', 'page-facing-up', 'page-with-curl', 'memo', 'scroll', 'clipboard'] },
  { id: 'gift', words: /\b(gifts?|presents?)\b/i, names: ['wrapped-gift', 'box', 'package'], draw: 'wrapped-gift' },
  { id: 'box', words: /\b(box(es)?|packages?|parcels?|crates?)\b/i, names: ['box', 'package'], draw: 'box' },
  { id: 'phone', words: /\b(phones?|smartphone|texts?|messages?)\b/i, names: ['phone', 'mobile-phone'], draw: 'phone' },
  { id: 'key', words: /\bkeys?\b/i, names: ['key', 'old-key'], draw: 'key' },
  { id: 'torch', words: /\b(torch|flashlight)\b/i, names: ['torch', 'flashlight'], draw: 'torch' },
  { id: 'drink', words: /\b(coffee|tea|mug|cup)\b/i, names: ['mug', 'hot-beverage'], draw: 'mug' },
]
interface Item { fam: string; name: string }
const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean)
const bare = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '')
/** the real thing behind a drawing: only things the script names are remembered. A money bag shown for "the richest man" is a picture, not a possession. */
function itemOf(name: string, script: string): Item | undefined {
  const f = FAMILY.find((x) => x.names.includes(name) && x.words.test(script)); if (f) return { fam: f.id, name: f.draw ?? name }
  const parts = name.split('-').filter((w) => w.length > 2), W = new Set(words(script).map((w) => w.replace(/s$/, ''))); return parts.some((w) => W.has(w.replace(/s$/, ''))) ? { fam: name, name } : undefined
}
const GIVE = /\b(gave|gives?|giving|given|hand(?:ed|s|ing)|pass(?:ed|es)|held out|holds out|offer(?:ed|s)|shared?|lent|returned)\b/i, NOW = /\b(gave|gives?|handed|hands|passed|passes|lent|returned)\b/i, NOT_GIVE = /\b(gave up|gives? up|giving up|gave (him|her|them|me|us) (a |an |the )?(look|smile|chance|idea|warning|rule|name|hug|call|job|advice|answer|time)|hands on|given (up|name))\b/i
const TAKE = /\b(took|takes?|grabb?(?:ed|s)|snatch(?:ed|es)|stole|accept(?:ed|s)|receiv(?:ed|es)|got)\b/i, DROP = /\b(dropp?(?:ed|s)|threw|throws?|put (?:it|the [a-z]+) down|ate|eats|eaten|burn(?:ed|t)|sold|hid|lost|destroyed|finished)\b/i
const JUMP = /\b(later|next (day|morning|night|week|month|year|time)|that (night|evening|afternoon|morning)|tomorrow|the following|years? ago|months? ago|meanwhile|one (day|morning|night|evening)|(days|weeks|months|years) (passed|went by)|back (home|at)|by (morning|night|sunset))\b/i
const UP = /\b(stood|stands?( up)?|got up|gets? up|rose|jump(s|ed)?|ran|runs?|walk(s|ed)?|danc(ed|es)|left|leaves|climb(s|ed)?|chas(ed|es)|escap(ed|es))\b/i, GONE = /\b(left|leaves|walk(s|ed)? (away|out|off)|ran (away|off|out)|runs (away|off)|disappear(s|ed)|vanish(es|ed)|drove (away|off)|went (home|away|back))\b/i
const OTHERS = /\b(some(body|one)|any(body|one)|every(body|one)|people|children|kids|strangers?|crowd|men|women|they|them|friends?|neighbou?rs?|customers?|others|away|poor|hungry|town|village|class|team|family|a (man|woman|boy|girl|child|stranger|customer|worker))\b/i
const ALONE = /\b(alone|by (him|her)self|nobody (to|around|else|came|was)|no one (to|around|else|came|was)|empty)\b/i, COUNT = /\b(two|both|2)\b(?: \w+){0,1}? (?:men|women|people|friends|brothers|sisters|boys|girls|of them|strangers|neighbou?rs)\b/i
/** gestures that leave the right hand free for something; the others put it down first */
const CAN_HOLD = new Set(['stand', 'think', 'stare', 'arms_crossed', 'hands_on_hips', 'explain', 'present', 'hands_in_pockets', 'point', 'thumbs_up', 'shrug', 'wave', 'hold', 'reach', 'cheer', 'walk', 'run', 'step_back', 'stop'])
const SITS = new Set(['sit', 'sit_worried']), MUST_STAND = new Set(['walk', 'run', 'lie', 'collapse']), SEATED: Record<string, string> = { stand: 'sit', stare: 'sit', hold: 'sit', hands_on_hips: 'sit', hands_in_pockets: 'sit', step_back: 'stop', shock: 'cover_mouth' }
const LISTEN: Record<string, string> = { angry: 'worried', laughing: 'sad', crying: 'worried', sad: 'worried' }, OPP = { left: 'right', right: 'left' } as const
type Side = 'left' | 'center' | 'right'

export function keepContinuity(raw: FilmScene[], lines: StoryLine[], cast: CastMember[]): FilmScene[] {
  const S = raw.map((s) => ({ ...s, people: s.people.map((p) => ({ ...p })), ...(s.things ? { things: [] as { name: string; by: string }[] } : {}) })), script = lines.map((l) => l.text).join('\n')
  const said = (c: string, t: string) => new RegExp(`\\b${c.replace(/[^a-z0-9]/gi, '')}\\b`, 'i').test(t.replace(/[^a-z0-9\s]/gi, ' ')), roleSaid = (c: CastMember, t: string) => !['man', 'woman'].includes(c.role) && new RegExp(`\\b${c.role.replace('_', ' ')}\\b`, 'i').test(t)
  const inStory = new Set(cast.filter((c) => said(c.id, script) || lines.some((l) => l.who === c.id)).map((c) => c.id)), extra = (id: string) => inStory.size > 0 && !inStory.has(id), textOf = (s: FilmScene) => lines[s.line]?.text ?? '',
    /** what happens, without what is said: "ten years ago I was rich" is not a jump in time */
    deeds = (s: FilmScene) => (lines[s.line]?.who === 'N' ? textOf(s).replace(/"[^"]*"/g, ' ') : '')
  const range = (i: number) => { const s = S[i], W = words(textOf(s)), at = (x?: FilmScene) => (x?.word ? Math.max(0, W.findIndex((w) => w.startsWith(bare(x.word!)))) : 0), nx = S.slice(i + 1).find((x) => x.line === s.line); return W.slice(at(s), nx ? Math.max(at(nx), at(s) + 1) : W.length) }

  // who may be in the picture at all
  for (const s of S) {
    if (s.card || s.people.length < 2) continue; const t = textOf(s); let P = s.people
    const strangers = P.filter((p) => extra(p.who)); if (strangers.length && !OTHERS.test(t) && !roleOrGive(t) && !strangers.every((p) => { const c = cast.find((x) => x.id === p.who); return !!c && roleSaid(c, t) })) P = P.filter((p) => !extra(p.who))
    if (COUNT.test(t) && P.length > 2) P = [...P.filter((p) => !extra(p.who)), ...P.filter((p) => extra(p.who))].slice(0, 2)
    if (ALONE.test(t) && lines[s.line].who === 'N' && P.length > 1 && !P.slice(1).some((p) => said(p.who, t))) P = [P.find((p) => said(p.who, t)) ?? P.find((p) => p.who === s.focus) ?? P[0]]
    if (P.length && P.length < s.people.length) { s.people = P; if (s.focus && !P.some((p) => p.who === s.focus)) delete s.focus; if (P.length === 1) P[0].at = 'center'; else if (P.length === 2) { P[0].at = P[0].at === 'right' ? 'right' : 'left'; P[1].at = OPP[P[0].at as 'left' | 'right'] } }
  }

  // the walk through the story
  let place = '', here = new Map<string, { side: Side; seen: number; feel: string }>(), seated = new Set<string>(), has = new Map<string, Item>(), due: { from: string; to?: string; item: Item } | null = null, n = 0, lastLine = -1; const drawn = new Map<string, string>()
  S.forEach((s, i) => {
    if (s.card || !s.people.length) return; const t = textOf(s), d = deeds(s), W = range(i), fresh = s.line !== lastLine, start = s.place !== place || (fresh && JUMP.test(d)); lastLine = s.line; n++
    if (start) { place = s.place; here = new Map(); seated = new Set(); due = null; const keep = new Map([...has].filter(([who, it]) => s.people.some((p) => p.who === who) && famSaid(it, `${t} ${lines[s.line + 1]?.text ?? ''}`))); has = keep }

    // people: everyone who is still there is in the wide picture
    if (!start && s.camera === 'wide' && s.people.length < 3 && !ALONE.test(t) && !COUNT.test(t)) for (const [who, h] of here) if (s.people.length < 3 && !s.people.some((p) => p.who === who) && n - h.seen <= 4 && !extra(who) && !MUST_STAND.has(s.people[0].pose)) {
      const f = s.people[0].feel; s.people.push({ who, at: h.side, pose: seated.has(who) ? 'sit' : 'stare', feel: LISTEN[f] ?? (h.feel === 'crying' ? 'sad' : h.feel) }) }
    // everybody keeps his own side
    if (s.people.length === 2) { const [a, b] = s.people, k = here.get(a.who)?.side ?? (here.get(b.who) && here.get(b.who)!.side !== 'center' ? OPP[here.get(b.who)!.side as 'left' | 'right'] : a.at), A = k === 'center' || !k ? 'left' : k; a.at = A as Side; b.at = OPP[A as 'left' | 'right'] }
    else if (s.people.length === 3) { const free: Side[] = ['left', 'right', 'center']; for (const p of [...s.people].sort((a, b) => +here.has(b.who) - +here.has(a.who))) { const w = here.get(p.who)?.side ?? p.at, x = free.includes(w as Side) ? (w as Side) : free[0]; p.at = x; free.splice(free.indexOf(x), 1) } }
    for (const p of s.people) {
      const known = here.has(p.who), sits = SITS.has(p.pose)
      // a new face walks in, and is not cut into a close-up
      if (!known && !start && here.size) { if (s.camera === 'close') s.camera = 'medium'; if (s.people.length > 1 || !fresh) { p.enter ??= p.at === 'left' ? 'from_left' : 'from_right'; if (sits) { p.pose = 'stand'; seated.delete(p.who) } delete p.seat } }
      else if (known && !(MUST_STAND.has(p.pose))) delete p.enter
      // seats
      if (p.enter || MUST_STAND.has(p.pose)) { seated.delete(p.who); delete p.seat } else if (SITS.has(p.pose)) seated.add(p.who)
      else if (seated.has(p.who)) { const mine = new RegExp(`\\b(${p.who}|he|she|they|both|everyone)\\b`, 'i').test(t); if (fresh && UP.test(d) && mine && !/\bsat\b/i.test(d)) { seated.delete(p.who); delete p.seat } else { p.seat = true; p.pose = SEATED[p.pose] ?? p.pose; if (p.then?.pose) p.then.pose = SEATED[p.then.pose] ?? p.then.pose } }
    }

    // things
    const now = s.people, own = (p: FilmPerson, it: Item) => { const d = drawn.get(it.fam) ?? it.name; drawn.set(it.fam, d); has.set(p.who, { ...it, name: d }) }
    const giving = GIVE.test(d) && !NOT_GIVE.test(d), taking = TAKE.test(d), verb = W.find((w) => NOW.test(w))
    for (const p of now) { delete p.give; const it = p.hold ? itemOf(p.hold, `${t}\n${lines[s.line - 1]?.text ?? ''}\n${lines[s.line + 1]?.text ?? ''}`) : undefined
      if (p.hold && !it && !(drawn.has(p.hold) || itemOf(p.hold, script))) { const name = p.hold; delete p.hold; if (p.pose === 'hold') p.pose = 'hands_on_hips'; if (name.includes('-') && s.show.length < 2 && fresh) s.show.push({ type: 'object', name }); continue } // a picture of an idea floats; it is not something he owns
      if (!it) continue
      const from = now.find((q) => q !== p && has.get(q.who)?.fam === it.fam); if (from && !has.has(p.who) && !COUNT.test(t) && (giving || taking || due)) { due = { from: from.who, to: p.who, item: has.get(from.who)! }; delete p.hold } else if (!has.has(p.who) || has.get(p.who)!.fam !== it.fam) own(p, it) }
    if (due) { const a = now.find((p) => p.who === due!.from), b = due.to ? now.find((p) => p.who === due!.to) : now.find((p) => p.who !== due!.from); if (a && b && !a.enter && !b.enter) { hand(a, b, due.item); due = null } else if (b && !a) { has.delete(due.from); own(b, due.item); due = null } }
    else if (giving && now.length > 1 && !COUNT.test(t)) { const a = now.find((p) => has.has(p.who) && famSaid(has.get(p.who)!, `${t} ${lines[s.line - 1]?.text ?? ''}`)), b = a && now.find((p) => p !== a && !has.has(p.who)); if (a && b) { const item = has.get(a.who)!; const nx = S[i + 1]; if (verb && !a.enter && W.indexOf(verb) > 0) hand(a, b, item, verb); else if (!a.enter && nx?.line === s.line && !nx.card && nx.people.some((p) => p.who === b.who) && !nx.people.some((p) => p.who === a.who)) hand(a, b, item, W[W.length - 1]); else due = { from: a.who, to: b.who, item } } }
    if (COUNT.test(t) && s.camera === 'close') s.camera = 'medium'
    if (COUNT.test(t) && giving) { const g = now.find((p) => has.has(p.who)); if (g) for (const p of now) { own(p, has.get(g.who)!); p.pose = 'reach'; p.faces = 'front' } }
    if (d && DROP.test(W.join(' '))) for (const p of now) { const it = has.get(p.who); if (it && famSaid(it, t) && !p.give) { has.delete(p.who); if (!/\b(ate|eats|eaten|burn|sold|lost|hid|finished)/i.test(W.join(' '))) (s.things ??= []).push({ name: it.name, by: p.who }); delete p.hold } }
    for (const p of now) { const it = has.get(p.who); if (p.give || p.get) continue; if (!it) continue
      if (p.hold && itemOf(p.hold, script)?.fam !== it.fam && p.hold !== it.name) continue // he shows something else right now
      const sits = p.seat || SITS.has(p.pose); if (sits || CAN_HOLD.has(p.pose)) { p.hold = it.name; if (!sits && !['reach', 'walk', 'run', 'cheer', 'hold'].includes(p.pose)) p.pose = 'hold' } else { delete p.hold; (s.things ??= []).push({ name: it.name, by: p.who }) } }
    const held = new Set(now.flatMap((p) => { const it = p.hold && itemOf(p.hold, script); return it ? [it.fam] : [] })); if (held.size) s.show = s.show.filter((f) => f.type !== 'object' || !f.name || !held.has(itemOf(f.name, script)?.fam ?? ''))
    if (s.things && !s.things.length) delete s.things
    for (const p of now) { here.set(p.who, { side: s.people.length === 1 ? here.get(p.who)?.side ?? 'left' : (p.at as Side), seen: n, feel: p.then?.feel ?? p.feel }) }
    const last = S.slice(i + 1).every((x) => x.line !== s.line); if (last && GONE.test(d)) for (const p of now) if (said(p.who, t)) { here.delete(p.who); seated.delete(p.who) }

    function hand(a: FilmPerson, b: FilmPerson, item: Item, word?: string) { a.hold = item.name; a.give = { to: b.who, ...(word ? { word } : {}) }; if (!a.seat && !SITS.has(a.pose)) a.pose = 'reach'; b.get = true; delete b.hold; has.delete(a.who); own(b, item) }
  })
  for (const s of S) for (const p of s.people) delete p.get
  // the number over a head stays there until it changes
  { const badge = new Map<string, string>(); for (const s of S) for (const p of s.people) if (p.badge) badge.set(p.who, p.badge); else if (badge.has(p.who)) p.badge = badge.get(p.who)! }
  return S
  function roleOrGive(t: string) { return GIVE.test(t) && !NOT_GIVE.test(t) }
  function famSaid(it: Item, t: string) { const f = FAMILY.find((x) => x.id === it.fam); return f ? f.words.test(t) : !!itemOf(it.name, t) }
}
