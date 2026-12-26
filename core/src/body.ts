/**
 * The "Inside the body" look: what it can show, how its scripts are written and how its scenes are planned.
 * The writer only gets places that exist in film/web/src/body/worlds.js (a test compares the two), so a script never asks for a picture the studio does not have.
 */
import type { Ask } from './research'
import type { FilmInput, FilmScene, FilmShow, FilmStory, StoryCtx, StoryLine } from './film'
import { SCHEMAS } from './schemas'
import { FILM_MOODS, FILM_SOUNDS, normaliseLines, normalisePlain, storyProblems, targetWords, unsourced, wantScenes, wordIn, wordsOf, linesText } from './film'

export const BODY_CAMS = ['wide', 'medium', 'close', 'side'] as const
export const BODY_MOVES = ['push_in', 'pull_out', 'pan_left', 'pan_right', 'still', 'rise', 'shake'] as const
export interface BodyPlace { id: string; /** for the planner */ shows: string; focus?: string[]; acts: string[]; /** words in a line that mean this place, most telling first */ say: RegExp }
const ORGAN = ['damaged', 'inflamed', 'heal']
export const BODY_PLACES: BodyPlace[] = [
  { id: 'artery', shows: 'an artery cut open, red blood cells flowing through it', acts: ['fat', 'crack', 'clot', 'open', 'fast', 'slow'], say: /\b(arter(y|ies)|plaque|cholesterol|fat|clot\w*|blood vessels?|stroke|clogg?\w*|blockage)\b/i },
  { id: 'heart', shows: 'the beating heart close up, with its own arteries', acts: ['show_artery', 'blocked', 'dying', 'scar', 'fast', 'slow', 'stop'], say: /\b(heart ?attack|heart muscle|heart|heartbeat|pulse|beats?)\b/i },
  { id: 'alveoli', shows: 'the tiny air sacs of the lung wrapped in blood vessels, oxygen moving into the blood', acts: ['fast', ...ORGAN], say: /\b(air sacs?|alveol\w*|oxygen|carbon dioxide)\b/i },
  { id: 'lungs', shows: 'see-through breathing lungs with air running down the windpipe', acts: ['fast', 'slow', ...ORGAN], say: /\b(lungs?|breath\w*|inhal\w*|windpipe|smok\w*|cough\w*|asthma)\b/i },
  { id: 'neuron', shows: 'nerve cells with electric signals racing along them', acts: ['fast', 'slow', 'stop'], say: /\b(neurons?|nerve cells?|electric\w*|signals?|dopamine|serotonin|brain cells?)\b/i },
  { id: 'brain', shows: 'the brain; with a focus only that part glows inside a glass brain', focus: ['front', 'fear', 'memory', 'sight', 'balance', 'stem', 'reward', 'all'], acts: ['active', 'calm', 'damaged', 'inflamed'], say: /\b(brain|mind|memor\w*|thoughts?|dream\w*|fear|panic|decisions?|cortex|amygdala|hippocampus)\b/i },
  { id: 'stomach', shows: 'the stomach cut open, green acid bubbling, food falling in', acts: ['more_acid', ...ORGAN], say: /\b(stomach|acid|digest\w*|swallow\w*|food|meal|eat\w*|hungry|hunger|heartburn|ulcer)\b/i },
  { id: 'gut', shows: 'the small and large intestine squeezing food along', acts: ['fast', 'slow', ...ORGAN], say: /\b(intestin\w*|gut|bowel|colon|poop|bloat\w*|diarrh\w*)\b/i },
  { id: 'liver', shows: 'the liver with the gallbladder and pancreas', acts: ['fatty', ...ORGAN], say: /\b(liver|alcohol|drink\w*|toxins?|gallbladder|pancreas|insulin|sugar|fatty)\b/i },
  { id: 'kidney', shows: 'a kidney cut open, blood going in and yellow urine coming out', acts: ['fast', 'slow', ...ORGAN], say: /\b(kidneys?|urine|pee|dehydrat\w*|water|salt|thirst\w*)\b/i },
  { id: 'spine', shows: 'the backbone inside a see-through back; the lower back can turn hot red', acts: ['pain'], say: /\b(spine|spinal|backbone|vertebra\w*|slipped disc|lower back)\b/i },
  { id: 'knee', shows: 'the bones and cartilage of the knee', acts: ['damaged', 'inflamed'], say: /\b(knees?|joints?|cartilage|arthritis|bones?)\b/i },
  { id: 'eye', shows: 'the eye cut open: lens, coloured ring and the light-sensing back wall', acts: ['damaged'], say: /\b(eyes?|retina|vision|blind\w*|pupils?|see(ing)?)\b/i },
  { id: 'virus', shows: 'spiky viruses drifting down to the surface of a cell', acts: ['attack', 'multiply'], say: /\b(virus(es)?|flu|covid|infect\w*|cold)\b/i },
  { id: 'germs', shows: 'a white blood cell among green bacteria', acts: ['attack', 'multiply'], say: /\b(bacteri\w*|germs?|white (blood )?cells?|immune|antibiotics?|infection|defen[cs]e)\b/i },
  { id: 'blood', shows: 'flying down a blood vessel among red and white cells', acts: ['fast', 'slow'], say: /\b(blood ?stream|red (blood )?cells?|blood|vessels?|hormones?|adrenaline|cortisol|caffeine)\b/i },
  { id: 'person', shows: 'a see-through person from head to hips. The focus is the part that lights up', focus: ['heart', 'brain', 'lungs', 'liver', 'stomach', 'gut', 'kidneys', 'spleen', 'bones', 'arm', 'chest', 'head', 'throat', 'belly', 'back', 'all'], acts: ['pain', 'pain_arm', 'signal_up', 'signal_down', 'fast', 'slow', 'stop', 'damaged', 'inflamed'], say: /\b(you|your|body|skin|chest|arm|throat|head|headache|belly|back|pain|hurts?)\b/i },
]
const PLACE = new Map(BODY_PLACES.map((p) => [p.id, p])), IDS = BODY_PLACES.map((p) => p.id)
/** what the actions look like, told to the planner in plain words */
export const BODY_ACTS: Record<string, string> = { fat: 'yellow fat builds up and narrows the artery', crack: 'the fat splits open', clot: 'blood cells rush in and seal it shut (needs fat first)', open: 'the clot clears and blood flows again', show_artery: 'the small artery that feeds the heart glows', blocked: 'that artery turns dark, no blood gets past', dying: 'heart muscle turns dark', scar: 'the dead muscle turns into a grey scar', fast: 'everything speeds up (heartbeat, breathing, flow, signals)', slow: 'everything slows down', stop: 'it stops', damaged: 'dark dead patches spread', inflamed: 'it swells and turns hot red', heal: 'the damage fades away', fatty: 'the liver turns yellow with fat', more_acid: 'the acid rises', active: 'the brain lights up with activity', calm: 'activity goes quiet', pain: 'red pain pulses there', pain_arm: 'the left arm glows with pain too', signal_up: 'a nerve signal runs from the focus up to the brain', signal_down: 'a signal runs from the brain down to the focus', attack: 'germs: the white cell grabs a bacterium. virus: the virus lands on the cell', multiply: 'more and more of them appear', healthy: 'wipes out everything done so far in this place, back to healthy' }

/** the approved script: the bar for every body video */
const EXAMPLE = `Your left arm hurts. Your chest feels tight.
But nothing is wrong with your arm.
It's your heart. And it's starving.
For years, fat has been building up inside one small artery that feeds it.
You never felt a thing.
Then today, that fat cracks open.
Your blood thinks it's a cut, so it rushes in to seal it.
But the clot blocks the whole artery.
Now part of your heart gets no blood at all.
It sends out pain. But nerves from your heart and your arm meet in your spine.
So your brain blames the wrong place.
Within minutes, heart muscle starts to die.
And it doesn't grow back. It turns into a scar that can't beat.
Every minute that artery stays shut, you lose more.
So if your chest feels tight for more than a few minutes, call an ambulance.
Even if you think it's only your arm.`
export const BODY_STORY = `You write voice-over scripts for 3D videos that fly inside the human body. ONE voice reads every word. People watch these to the end because each line is the next event in a chain. Reply with ONE JSON object only.
HOW A GOOD SCRIPT WORKS
- Talk to the viewer as "you". It is happening to them, right now.
- Line 1 is something the viewer feels or does, or a strange thing their body does, in under 12 words. Line 2 turns it around: what they think is happening is not what is happening.
- Then ONE chain of cause and effect, step by step, inside the body. Each line happens because of the line before it ("so", "but", "then", "now"). If two lines can swap places, rewrite them.
- One event per line, short enough to be one moving picture. Say what a thing DOES with a real verb: fat cracks, blood rushes in, the nerve fires. Never list facts.
- It gets worse, or stranger, until one line changes what the viewer thought at the start.
- Use a common word instead of a medical one. If you need the medical word, explain it in the same line in a few words.
- The last line is short, useful or chilling, and makes line 1 mean something new. If there is danger, say plainly when to get help.
- No questions at the start, no "imagine", no "did you know", no "in this video", no "subscribe", no lists, no jokes about illness, no labels, no emojis.
- Be exact. Say "can", "often" or "usually" when it is not always so. Never promise a cure, never tell the viewer to stop or change a medicine, never give a dose.
THE ONLY PICTURES THAT EXIST (every line must be something one of these can show):
${BODY_PLACES.map((p) => `- ${p.shows}`).join('\n')}
So never build a line on something else: no faces, rooms, doctors, food on a table, children, legs, skin close-ups, sperm, babies or teeth. A line may mention them in passing, but the picture is inside the body.

EXAMPLE OF THE RIGHT QUALITY. Learn the rhythm; never reuse its subject or lines:
${EXAMPLE}`
const FACTS = 'Every claim must come from the FACTS below. Do not add numbers, causes, names or studies that are not in them. Use at most 3 numbers.'
const PREFER = { tries: 4 }
type R = { titles?: string[]; hooks?: string[]; lines: unknown; parts?: { title: string; covers: string; ends_on?: string; facts?: number[] }[] }
/** Fewer, bigger questions than the story writer asks: each strong model gives only 20 free answers a day. */
export async function writeBody(ask: Ask, input: FilmInput, c: StoryCtx = {}): Promise<FilmStory> {
  const k = c.key ?? 'story', facts = c.facts ?? [], target = targetWords(input), head = `VIDEO IDEA: ${input.idea}\n${input.channel ? `CHANNEL: ${input.channel}\n` : ''}${input.tone ? `TONE: ${input.tone}\n` : ''}${facts.length ? `${FACTS}\nFACTS:\n${facts.slice(0, 40).map((f, i) => `${i + 1}. ${f}`).join('\n')}\n` : 'Say only what is well established in medicine. No numbers unless everybody agrees on them.\n'}`, change = c.note ? `\nThe owner read the last version and wants this changed: "${c.note.slice(0, 500)}"\nLAST VERSION:\n${linesText(c.previous ?? []).slice(0, 7000)}\n` : ''
  let titles: string[] = [], hooks: string[] = [], lines: StoryLine[] = []; const only = (raw: unknown) => normaliseLines(raw, []).map((l) => ({ ...l, who: 'N' })), count = (l: StoryLine[]) => l.reduce((a, x) => a + wordsOf(x.text).length, 0)
  if (input.format === 'short') {
    const size = `${Math.round(target * 0.8)} to ${Math.round(target * 1.05)} words in total, 12 to 17 lines`, shape = `Also 3 titles (under 50 characters, each a different angle) and 3 different first lines in "hooks"; the script starts with the strongest.\nJSON: {"titles":["","",""],"hooks":["","",""],"cast":[],"lines":[{"who":"N","text":""},{"who":"N","text":""}]}`
    const a = await ask<R>(k, 'filmStory', { system: BODY_STORY, prompt: `${head}${change}\nFirst find, for yourself, the one hidden chain of events behind this idea and the turn nobody expects. Then write the YouTube Short: ${size}.\n${shape}`, maxTokens: 4500, effort: 'medium', jsonSchema: SCHEMAS.filmStory }, PREFER); lines = only(a.lines); titles = a.titles ?? []; hooks = a.hooks ?? []
    for (let round = 0; round < 2; round++) { const bad = storyProblems(lines, input), un = facts.length ? unsourced(lines, facts) : []; if (round && !bad.length && !un.length) break
      const list = [...bad, ...un.map((u) => `Line ${u.line + 1} uses the number ${u.number}, which is not in the facts. Remove it.`)], r = await ask<R>(`${k}:edit${round}`, 'filmStory', { system: BODY_STORY, prompt: `${head}\nDRAFT:\n${linesText(lines)}\n\nYou are the editor who decides if this gets made. Read it as a stranger with a thumb ready to swipe. Find every line that is vague, a list, a repeat, medically loose, impossible to show inside the body, or that does not follow from the line before. Make the turn clearer and the last line hit harder.${list.length ? `\nYou must also fix:\n- ${list.join('\n- ')}` : ''}\nThen send the whole finished script: ${size}.\n${shape}`, maxTokens: 4500, effort: 'medium', jsonSchema: SCHEMAS.filmStory }, PREFER), l = only(r.lines)
      if (l.length > 5 && storyProblems(l, input).length + (facts.length ? unsourced(l, facts).length : 0) <= bad.length + un.length + (round ? 0 : 1)) { lines = l; titles = r.titles?.length ? r.titles : titles; hooks = r.hooks?.length ? r.hooks : hooks } }
  } else {
    const n = Math.max(3, Math.round(target / 260)), o = await ask<R>(`${k}:plan`, 'filmOutline', { system: BODY_STORY, prompt: `${head}${change}\nPlan a ${Math.round(target / 150)}-minute video in exactly ${n} parts: one connected journey through the body. Part 1 opens on what the viewer feels and makes a promise. Each part goes to a new place or a new stage, holds something NEW and ends on an open question the next part answers. The last part pays off the promise and says what the viewer can do.${facts.length ? ' Give each part the numbers of the facts it tells in "facts"; use every fact in one part only.' : ''}\nAlso 3 titles (under 60 characters) and 3 first lines in "hooks".\nJSON: {"titles":["..."],"hooks":["..."],"cast":[],"parts":[{"title":"2 to 5 words","covers":"the events, in order, with the places inside the body","ends_on":"the open question"${facts.length ? ',"facts":[1,2,3]' : ''}}]}`, maxTokens: 4500, effort: 'medium', jsonSchema: SCHEMAS.filmOutline }, PREFER)
    titles = o.titles ?? []; hooks = o.hooks ?? []; const P = (o.parts ?? []).slice(0, n + 1), per = Math.round(target / Math.max(1, P.length)), took = new Set<number>(), mine = P.map((p) => (p.facts ?? []).filter((q) => facts[q - 1] && !took.has(q) && took.add(q)))
    for (const [i, p] of P.entries()) { const own = mine[i], hd = own.length > 2 ? head.replace(/FACTS:\n[\s\S]*$/, `FACTS:\n${own.map((q) => `- ${facts[q - 1]}`).join('\n')}\n`) : head; let part: StoryLine[] = []
      for (let round = 0; round < 2; round++) { const r = await ask<R>(`${k}:p${i}r${round}`, 'filmLines', { system: BODY_STORY, prompt: `${hd}\nFULL PLAN:\n${P.map((x, j) => `${j + 1}. ${x.title}: ${x.covers}`).join('\n')}\n${lines.length ? `THE SCRIPT SO FAR ENDS WITH:\n${linesText(lines).slice(-1400)}\n` : `Start with this first line or a better one: ${hooks[0] ?? ''}\n`}\nWrite part ${i + 1} only ("${p.title}"), ${Math.round(per * 1.05)} to ${Math.round(per * 1.3)} words, 14 to 26 lines, one event per line. Never repeat what was said.${p.ends_on && i < P.length - 1 ? ` End on: ${p.ends_on}` : i === P.length - 1 ? ' This is the end: pay off the promise, then stop.' : ''}${round ? `\nYour last answer had only ${count(part)} words. Write at least ${Math.round(per * 1.05)}.` : ''}\nJSON: {"lines":[{"who":"N","text":"..."}]}`, maxTokens: 4000, effort: 'medium', jsonSchema: SCHEMAS.filmLines }, PREFER), l = only(r.lines); if (l.length >= part.length) part = l; if (count(part) >= per * 0.7) break }
      lines.push(...part) }
  }
  return { titles, hooks, cast: [], lines }
}

// ---------- scenes
const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const PLACE_SYN: Record<string, string> = { body: 'person', human: 'person', torso: 'person', arteries: 'artery', vessel: 'artery', blood_vessel: 'artery', lung: 'lungs', windpipe: 'lungs', airway: 'lungs', alveolus: 'alveoli', air_sacs: 'alveoli', nerve: 'neuron', neurons: 'neuron', nerves: 'neuron', acid: 'stomach', intestine: 'gut', intestines: 'gut', kidneys: 'kidney', backbone: 'spine', joint: 'knee', eyes: 'eye', viruses: 'virus', bacteria: 'germs', white_blood_cell: 'germs', bloodstream: 'blood', cell: 'blood' }
const FOCUS_SYN: Record<string, string> = { kidney: 'kidneys', lung: 'lungs', intestine: 'gut', intestines: 'gut', spine: 'bones', skeleton: 'bones', left_arm: 'arm', neck: 'throat', abdomen: 'belly', tummy: 'belly', skull: 'head', whole: 'all', amygdala: 'fear', hippocampus: 'memory', prefrontal: 'front', prefrontal_cortex: 'front', frontal: 'front', visual_cortex: 'sight', cerebellum: 'balance', brainstem: 'stem', brain_stem: 'stem' }
/** which part of the person or the brain a line is about */
const FOCUS_SAY: Record<string, [string, RegExp][]> = {
  person: [['heart', /\bnerves?\b.*\bheart\b/i], ['arm', /\barms?\b/i], ['throat', /\b(throat|neck|swallow\w*|tongue|mouth)\b/i], ['chest', /\bchest\b/i], ['head', /\b(head(ache)?s?|migraine|dizz\w*|face|speak|speech|fever)\b/i], ['back', /\b(back(ache)?|spine)\b/i], ['belly', /\b(belly|tummy|abdomen|cramps?|bloat\w*)\b/i], ['heart', /\bheart\w*\b/i], ['brain', /\b(brain|mind|sleep\w*|stress\w*)\b/i], ['lungs', /\b(lungs?|breath\w*)\b/i], ['liver', /\b(liver|alcohol)\b/i], ['stomach', /\b(stomach|food|eat\w*|meal|hungry)\b/i], ['gut', /\b(gut|intestin\w*|bowel)\b/i], ['kidneys', /\b(kidneys?|water|pee)\b/i], ['bones', /\b(bones?|skeleton|posture)\b/i], ['spleen', /\bspleen\b/i]],
  brain: [['fear', /\b(fear|panic|threat|danger|afraid|anxi\w*|amygdala|emotion\w*)\b/i], ['memory', /\b(memor\w*|remember\w*|forget\w*|learn\w*|hippocampus)\b/i], ['front', /\b(decid\w*|decision\w*|plan\w*|focus\w*|self.?control|judg\w*|think\w*)\b/i], ['sight', /\b(see(ing)?|sight|vision|visual)\b/i], ['balance', /\b(balance|coordinat\w*|cerebellum)\b/i], ['stem', /\b(brain ?stem|breath\w*|keeps? you alive)\b/i], ['reward', /\b(reward|dopamine|pleasure|crav\w*|addict\w*|habit)\b/i]],
}
const focusFor = (place: string, t: string) => FOCUS_SAY[place]?.find(([, r]) => r.test(t))?.[0]
/** what a line does to the place it is in, from its verbs */
const ACT_SAY: [string, RegExp][] = [['clot', /\b(clot\w*|seal\w*)\b/i], ['crack', /\b(crack\w*|ruptur\w*|burst\w*|splits?|tears? open|breaks? open)\b/i], ['fat', /\b(fat|plaque|cholesterol|builds? up|building up|narrow\w*|clogg?\w*)\b/i], ['open', /\b(opens? (up )?again|dissolv\w*|clears?|flows? again)\b/i], ['blocked', /\b(block\w*|no blood|cut off|starv\w*)\b/i], ['scar', /\bscar\w*\b/i], ['dying', /\b(die|dies|dying|dead)\b/i], ['stop', /\b(stops?|stopped|shuts? down|fails?)\b/i], ['fast', /\b(faster|rac(e|es|ing)|speeds? up|pounds?|pounding|rush\w*|firing|spikes?)\b/i], ['slow', /\b(slow\w*|calms?|relax\w*)\b/i], ['fatty', /\b(fat|fatty|stores?)\b/i], ['more_acid', /\b(acid|pours?|burn\w*)\b/i], ['damaged', /\b(damag\w*|destroy\w*|die|dies|dying|dead|kills?|scar\w*|tar|worn|breaks? down)\b/i], ['inflamed', /\b(inflam\w*|swell\w*|swollen|irritat\w*|infect\w*|burn\w*)\b/i], ['heal', /\b(heal\w*|recover\w*|repair\w*|grows? back|better)\b/i], ['signal_up', /\b(signals?|message|tells? your brain|nerves?|alarm)\b/i], ['signal_down', /\b(brain (tells|orders|sends|commands))\b/i], ['pain', /\b(pain\w*|hurts?|aches?|tight\w*|sore|burn\w*|cramps?)\b/i], ['active', /\b(lights? up|fires?|active|alert|awake|wakes?)\b/i], ['calm', /\b(calms?|quiet\w*|sleep\w*|rest\w*)\b/i], ['multiply', /\b(multipl\w*|copies|copy|spread\w*|more and more|thousands|millions)\b/i], ['attack', /\b(attack\w*|grab\w*|eats?|swallow\w*|lands?|enters?|locks?|kills?|hunt\w*|fight\w*)\b/i]]
/** "you feel no pain" must not show pain */
const NO_PAIN = /\b(no|not|never|without|nothing|isn'?t|don'?t|doesn'?t)\b[^.!?,]{0,16}\b(pain\w*|hurt\w*|burn\w*|ache\w*|sore|swell\w*|inflam\w*|wrong)\b/i
const actsFor = (place: string, t: string): NonNullable<FilmScene['acts']> => { const P = PLACE.get(place)!; if (NO_PAIN.test(t) && ['person', 'knee', 'spine', 'stomach', 'gut'].includes(place)) return []; if (place === 'neuron' && /\b(die|dies|dying|dead|no (oxygen|blood|signal)|go(es)? (dark|silent|quiet))\b/i.test(t)) return [{ do: 'stop', word: wordIn(/\b(die|dies|dying|dead|no|goe?s?)\b/i.exec(t)?.[0], t) }]; if (place === 'person' && TRAVELS.test(t)) return [...(/\bpain\b/i.test(t) ? [{ do: 'pain', word: 'pain' }] : []), { do: 'signal_up', word: wordIn(/\b(nerves?|signals?|message|tells?|warns?)\b/i.exec(t)?.[0], t) }, ...(/\barm\b/i.test(t) ? [{ do: 'pain_arm', word: 'arm' }] : [])]; const hit = ACT_SAY.filter(([a]) => P.acts.includes(a)).map(([a, r]) => ({ a, m: r.exec(t) })).filter((x) => x.m).sort((x, y) => x.m!.index - y.m!.index).slice(0, 2); return hit.map((x) => ({ do: x.a, word: wordIn(x.m![0], t) })).map((x) => (x.word ? x : { do: x.do })) }
/** pain that travels: nerves that meet, or a message on its way to the brain, is a picture of the whole person */
const TRAVELS = /\b(nerves?|signals?|message)\b.*\b(spine|brain|arm|meet|head)\b|\b(tells?|warns?) your brain\b/i
/** the part itself, said by name. It always beats a word that only hints at a part: "the alcohol is in your blood" is about blood, not the liver */
const NOUN: [string, RegExp][] = [['artery', /\b(arter(y|ies)|clots?|plaque)\b/i], ['heart', /\bheart\b/i], ['alveoli', /\b(air sacs?|alveol\w*)\b/i], ['lungs', /\b(lungs?|windpipe)\b/i], ['neuron', /\b(neurons?|nerve cells?|brain cells?)\b/i], ['brain', /\b(brain|amygdala|hippocampus)\b/i], ['stomach', /\bstomach\b/i], ['gut', /\b(gut|intestin\w*|bowels?|colon)\b/i], ['liver', /\b(liver|pancreas|gallbladder)\b/i], ['kidney', /\bkidneys?\b/i], ['spine', /\b(spine|backbone|vertebra\w*)\b/i], ['knee', /\b(knees?|cartilage)\b/i], ['eye', /\b(eyes?|retina)\b/i], ['virus', /\bvirus(es)?\b/i], ['germs', /\b(bacteria|germs|white (blood )?cells?|immune system)\b/i], ['blood', /\b(blood|red cells?)\b/i]]
const MIND = /\b(balance|memor(y|ies)|remember\w*|forget\w*|fear|panic|decisions?|self.?control|crav\w*|dopamine)\b/i
export const placeFor = (t: string): string | undefined => TRAVELS.test(t) ? 'person' : NOUN.find(([, r]) => r.test(t))?.[0] ?? BODY_PLACES.find((p) => p.id !== 'person' && p.say.test(t))?.id ?? (MIND.test(t) ? 'brain' : PLACE.get('person')!.say.test(t) ? 'person' : undefined)
/** some states only make sense after others */
const NEEDS: Record<string, string[]> = { crack: ['fat'], clot: ['fat'], open: ['fat', 'clot'], scar: ['blocked', 'dying'], dying: ['blocked'], heal: ['damaged'] }

/** a label may only name a thing that is really in that picture and that most people have never seen */
const NAMES: Record<string, RegExp> = { artery: /\b(platelets?|fibrin|plaque|red (blood )?cells?|coronary artery|artery wall|blood clot)\b/i, blood: /\b(platelets?|red (blood )?cells?|white (blood )?cells?)\b/i, heart: /\b(coronary|aorta|ventricle|atrium)\b/i, alveoli: /\b(alveol\w*|air sacs?)\b/i, lungs: /\b(windpipe|trachea|bronch\w*)\b/i, neuron: /\b(neurons?|axon|synapse|nerve cells?)\b/i, brain: /\b(amygdala|hippocampus|cortex|frontal lobe|cerebellum|brain ?stem)\b/i, stomach: /\b(stomach acid|esophagus|oesophagus)\b/i, gut: /\b(small intestine|large intestine|colon|villi)\b/i, liver: /\b(gallbladder|pancreas|bile)\b/i, kidney: /\b(nephrons?|ureter|filters?)\b/i, knee: /\b(cartilage|ligaments?|kneecap|meniscus)\b/i, spine: /\b(vertebra\w*|discs?|spinal cord)\b/i, eye: /\b(retina|cornea|lens|iris|optic nerve)\b/i, germs: /\b(bacteria|white (blood )?cells?)\b/i, virus: /\b(virus|spikes?)\b/i }
/** actions that need no word of their own in the line */
const FREE_ACTS = ['active', 'show_artery']
/** is the planner's place really in the words of the line? */
const grounded = (s: FilmScene, t: string, rule: string, before?: string): boolean => {
  if (!placeFor(t)) return s.place === 'person' || s.place === before // nothing in the line points anywhere: stay, or show the whole person
  const named = NOUN.filter(([, r]) => r.test(t)).map(([x]) => x); if (named.length) return s.place === rule || (s.place !== 'blood' && named.includes(s.place)) || (s.place === 'person' && FOCUS_SAY.person.some(([x, r]) => x === s.focus && r.test(t)))
  return s.place === rule || (s.place === 'person' ? FOCUS_SAY.person.some(([x, r]) => x === s.focus && r.test(t)) : PLACE.get(s.place)!.say.test(t) || (s.place === 'brain' && MIND.test(t))) }
const move = (s: FilmScene, f: Pick<FilmScene, 'place' | 'focus'>) => { s.place = f.place; if (f.focus) s.focus = f.focus; else delete s.focus; s.acts = []; s.show = s.show.filter((q) => q.type === 'big') }
/** speed changes the whole picture, so the line has to talk about speed */
const TEMPO = ['fast', 'slow', 'stop']
/** One model scene, checked against what exists. */
export function normaliseBody(raw: Record<string, any>, lines: StoryLine[], prev?: FilmScene): FilmScene | null {
  const line = Math.round(Number(raw.line)), L = lines[line]; if (!L) return null; const t = L.text, n = norm(raw.place), place = PLACE.has(n) ? n : PLACE_SYN[n] ?? IDS.find((x) => n.split('_').includes(x)) ?? placeFor(t) ?? prev?.place ?? 'person', P = PLACE.get(place)!
  const base = normalisePlain(raw, t); const f0 = norm(raw.focus), focus = P.focus ? (P.focus.includes(f0) ? f0 : P.focus.includes(FOCUS_SYN[f0] ?? '') ? FOCUS_SYN[f0] : focusFor(place, t) ?? (place === 'person' ? (prev?.place === 'person' ? prev.focus : undefined) ?? 'chest' : 'all')) : undefined
  const acts: NonNullable<FilmScene['acts']> = []; for (const a of (Array.isArray(raw.acts) ? raw.acts : []).slice(0, 4)) { const d = norm(typeof a === 'string' ? a : a?.do); if ((d === 'healthy' || P.acts.includes(d)) && !acts.some((x) => x.do === d)) { const w = wordIn(a?.word, t); acts.push({ do: d, ...(w ? { word: w } : {}), ...(a?.now === true ? { now: true } : {}) }) } }
  const cam = norm(raw.camera), mv = norm(raw.move); const out: FilmScene = { ...base, line, place, time: 'day', camera: (BODY_CAMS as readonly string[]).includes(cam) ? cam : 'wide', move: (BODY_MOVES as readonly string[]).includes(mv) ? mv : 'push_in', ...(focus ? { focus } : {}), people: [], acts }
  out.show = out.show.filter((q) => (q.type === 'big' && /\d/.test(q.text ?? '')) || (q.type === 'label' && !!NAMES[place]?.test(q.text ?? ''))); return out
}
/** A scene for a line with no model at all. */
export function fallbackBody(line: number, lines: StoryLine[], prev?: FilmScene): FilmScene[] {
  const t = lines[line].text, said = placeFor(t), stay = prev && !prev.card && prev.place !== 'person' && (!said || said === 'blood' || said === 'person') && actsFor(prev.place, t).length > 0, place = (stay ? prev.place : said) ?? prev?.place ?? 'person', want = wantScenes(lines[line]), W = wordsOf(t), big = /(\$?(?:\d[\d,.]*\d|\d)\s?(?:%|percent|million|billion|thousand|times|minutes|hours|years)?)/i.exec(t)?.[1]?.trim(), cams = ['wide', 'close', 'side']
  const focus = PLACE.get(place)!.focus ? focusFor(place, t) ?? (place === 'person' ? (prev?.place === 'person' ? prev.focus : 'chest') : 'all') : undefined, show: FilmShow[] = big && /\d{2,}/.test(big) ? [{ type: 'big', text: big.toUpperCase(), ...(wordIn(big, t) ? { word: wordIn(big, t) } : {}) }] : []
  const S: FilmScene[] = [{ line, place, time: 'day', camera: prev?.place === place ? 'close' : cams[line % 3], move: 'push_in', ...(focus ? { focus } : {}), people: [], acts: actsFor(place, t), show, cut: 'cut', sound: [] }]
  if (want > 1) { const w = W[Math.floor(W.length / 2)].toLowerCase().replace(/[^a-z0-9']/g, ''); if (w && W.findIndex((x) => x.toLowerCase().replace(/[^a-z0-9']/g, '').startsWith(w)) === Math.floor(W.length / 2)) S.push({ ...S[0], word: w, camera: OTHER[S[0].camera] ?? 'close', move: 'pull_out', acts: [], show: [], sound: [] }) }
  return S
}
const OTHER: Record<string, string> = { wide: 'close', close: 'side', medium: 'close', side: 'wide' }
const SORE = ['pain', 'pain_arm', 'signal_up', 'signal_down']
const SPICE: Record<string, string> = { crack: 'hit', clot: 'slam', dying: 'boom', scar: 'boom', stop: 'powerdown', fast: 'heartbeat', signal_up: 'whoosh', signal_down: 'whoosh', attack: 'hit', pain: 'heartbeat', blocked: 'slam', damaged: 'boom', multiply: 'riser' }
/** Fills holes, keeps what happened, and makes sure the picture changes. */
export function finishBody(got: FilmScene[], story: FilmStory): FilmScene[] {
  const hurts = /\b(pain|hurts?|hurting|aches?|aching|sore|tight\w*|burn\w*)\b/i.test(story.lines.map((l) => l.text).join(' ')), PART: Record<string, RegExp> = { arm: /\barms?\b/i, chest: /\bchest\b/i, head: /\bhead(ache)?\b/i, throat: /\bthroat\b/i, belly: /\b(belly|stomach|tummy)\b/i, back: /\bback\b/i }
  const { lines } = story, out: FilmScene[] = [], idx = (s: FilmScene) => { if (!s.word) return 0; const n = s.word.toLowerCase(); return Math.max(0, wordsOf(lines[s.line].text).findIndex((x) => x.toLowerCase().replace(/[^a-z0-9']/g, '').startsWith(n))) }
  lines.forEach((L, i) => {
    let S = got.filter((s) => s.line === i).sort((a, b) => idx(a) - idx(b)); if (!S.length) S = fallbackBody(i, lines, out[out.length - 1]); if (S[0]) delete S[0].word
    S = S.filter((s, k) => k === 0 || (idx(s) > 0 && idx(s) - idx(S[k - 1]) >= 2)).slice(0, 4); const W = wordsOf(L.text), want = Math.min(3, wantScenes(L))
    while (S.length < want) { const st = [...S.map(idx), W.length]; let k = 0; for (let q = 1; q < S.length; q++) if (st[q + 1] - st[q] > st[k + 1] - st[k]) k = q; const mid = Math.round((st[k] + st[k + 1]) / 2), w = W[mid]?.toLowerCase().replace(/[^a-z0-9']/g, ''); if (!w || mid <= st[k] || W.findIndex((x) => x.toLowerCase().replace(/[^a-z0-9']/g, '').startsWith(w)) !== mid) break
      const s = S[k].card ? fallbackBody(i, lines, out[out.length - 1])[0] : S[k], moved = (s.acts ?? []).filter((a) => { const at = a.word ? W.findIndex((x) => x.toLowerCase().replace(/[^a-z0-9']/g, '').startsWith(a.word!)) : -1; return at >= mid }); if (!S[k].card) s.acts = (s.acts ?? []).filter((a) => !moved.includes(a)); S.splice(k + 1, 0, { ...s, word: w, card: undefined, camera: OTHER[s.camera] ?? 'close', move: s.move === 'push_in' ? 'pull_out' : 'push_in', cut: 'cut', acts: moved, show: [], sound: [] }) }
    out.push(...S)
  })
  // The planner may choose the angle and the cuts, but the place, the part and the events must be in the words. Anything it made up is replaced by what the line really says.
  out.forEach((s, k) => { if (s.card) return; const t = lines[s.line].text, prev = out[k - 1], f = fallbackBody(s.line, lines, prev?.line === s.line ? out[out.findIndex((x) => x.line === s.line) - 1] : prev)[0], says = grounded(s, t, f.place, prev?.place)
    if (TRAVELS.test(t)) { if (s.place !== 'person' && !(s.place === 'neuron' || s.place === 'brain')) move(s, { ...f, place: 'person', focus: focusFor('person', t) ?? 'chest' }) } else if (!says && s.place !== f.place) move(s, f)
    const want = PLACE.get(s.place)!.focus ? focusFor(s.place, t) : undefined; if (want && s.focus !== want && !FOCUS_SAY[s.place].some(([x, r]) => x === s.focus && r.test(t))) s.focus = want
    s.acts = (s.acts ?? []).filter((a) => !(NO_PAIN.test(t) && ['pain', 'pain_arm', 'inflamed', 'damaged'].includes(a.do))).filter((a) => a.do === 'healthy' || FREE_ACTS.includes(a.do) || ACT_SAY.some(([x, r]) => x === a.do && r.test(t))) })
  // the event a line names is always shown, on the word that names it, even when the planner left it out
  lines.forEach((L, i) => { const S = out.filter((s) => s.line === i && !s.card), W = wordsOf(L.text), st = S.map(idx), clean = (x: string) => x.toLowerCase().replace(/[^a-z0-9']/g, ''), at = (w?: string) => (w ? W.findIndex((x) => clean(x).startsWith(w)) : 0), own = (n: number) => { let k = 0; st.forEach((v, q) => { if (v <= n) k = q }); return S[k] }
    if (!S.length) return; for (const s of S) s.acts = (s.acts ?? []).filter((a) => !TEMPO.includes(a.do) || actsFor(s.place, L.text).some((x) => x.do === a.do))
    const add = (s: FilmScene, a: { do: string; word?: string }) => { if (!s.acts!.some((x) => x.do === a.do) && !(a.do === 'pain' && s.acts!.some((x) => x.do === 'pain_arm')) && s.acts!.length < 4) s.acts!.push({ ...a }) }
    if (NO_PAIN.test(L.text) || /\b(never felt|painless|perfectly fine|feel fine)\b/i.test(L.text)) return
    for (const place of new Set(S.map((s) => s.place))) for (const a of actsFor(place, L.text)) { const s = own(at(a.word)); if (s.place === place && !S.some((x) => x.place === place && x.acts!.some((y) => y.do === a.do))) add(s, a) }
    S.forEach((s, k) => { for (const a of actsFor(s.place, W.slice(st[k], st[k + 1] ?? W.length).join(' '))) if (!TRAVELS.test(L.text) || a.do !== 'pain') add(s, a) })
    if (S.every((s) => !s.acts!.some((a) => a.do !== 'healthy'))) { const f = fallbackBody(i, lines, out[out.indexOf(S[0]) - 1])[0], a = f.acts?.[0]; if (a && f.place !== S[0].place) { const s = own(at(a.word)); s.place = f.place; if (f.focus) s.focus = f.focus; else delete s.focus; s.acts = f.acts!.filter((x) => own(at(x.word)) === s); s.show = [] } } })
  // what a place has been through: an action that needs an earlier one gets it, already done
  const been: Record<string, Set<string>> = {}; for (const s of out) { if (s.card) continue; const B = (been[s.place] ??= new Set()); s.acts ??= []; for (const a of [...s.acts]) { if (a.do === 'healthy') { B.clear(); continue } const add = (NEEDS[a.do] ?? []).filter((n) => PLACE.get(s.place)!.acts.includes(n) && !B.has(n) && !s.acts!.some((x) => x.do === n)); for (const n of add) { s.acts.push({ do: n, now: true }); B.add(n) } B.add(a.do) }
    // a person: every new part starts healthy, or the pain of the last one stays on
    if (s.place === 'person') { const p = [...out.slice(0, out.indexOf(s))].reverse().find((x) => x.place === 'person' && !x.card); if (p && p.focus !== s.focus && !s.acts.some((a) => a.do === 'healthy')) { s.acts.unshift({ do: 'healthy' }) } } }
  // a video about pain that comes back to the sore part at the end shows it sore, on the word that names it
  if (hurts) for (const s of out) { const t = lines[s.line].text, r = PART[s.focus ?? '']; if (s.card || s.place !== 'person' || !r || s.line < lines.length * 0.6 || /\b(never felt|painless|healthy|gone|better|no pain|feels? nothing)\b/i.test(t) || s.acts!.some((a) => SORE.includes(a.do)) || out.some((o) => o !== s && o.line === s.line && o.acts?.some((a) => SORE.includes(a.do)))) continue; const first = out.find((o) => o.line === s.line)!, w = r.exec(t)?.[0]; if (first === s && w) { const say = wordIn(w, t), at = wordsOf(t).findIndex((x) => r.test(x)), own = [...out].reverse().find((o) => o.line === s.line && idx(o) <= at) ?? s; (own.acts ??= []).push({ do: 'pain', ...(say ? { word: say } : {}) }) } }
  out.forEach((s, i) => { const p = out[i - 1]; if (p && !p.card && !s.card && p.place === s.place && p.camera === s.camera && p.focus === s.focus) s.camera = OTHER[s.camera] ?? 'close'; if (p && !p.card && !s.card && p.place !== s.place && s.cut === 'cut' && i % 2) s.cut = 'zoom'; if (!s.card && !s.sound.length) { const a = s.acts?.find((x) => SPICE[x.do] && !x.now); if (a) s.sound = [{ sound: SPICE[a.do], ...(a.word ? { word: a.word } : {}) }] } })
  let w = 0; for (const s of out) { if (!s.show.length) { w++; continue } if (w < 1 && out.indexOf(s) > 0) s.show = []; else w = 0 }
  let c = 9; for (const s of out) { c++; if (!s.card) continue; if (c < 6 || out.indexOf(s) === 0) { const f = fallbackBody(s.line, lines, out[out.indexOf(s) - 1])[0]; Object.assign(s, f, { word: s.word }); delete s.card } else c = 0 }
  if (out[0] && !out[0].sound.length) out[0].sound = [{ sound: 'boom' }]; return out
}
export const BODY_DIRECTOR = 'You are the director of a 3D video that flies inside the human body. You turn each script line into moving pictures. Reply with ONE JSON object only. Show the exact event of the line in the place where it happens, and start its action on the word that names it. Go close for an event, wide for a new place, side for a change. Go back to the see-through person when the line is about what the viewer feels. The picture changes every 5 to 8 words. Things stay as they are: fat stays, a clot stays, a scar stays, until you use "healthy". Copy values exactly from the lists.'
export const bodyHelp = () => `Each scene: {"line":<line number>,"word":"<the exact word in that line where this picture starts; leave out for the line's first scene>","place":"<one place>","focus":"<only for person and brain>","camera":"${BODY_CAMS.join('|')}","move":"${BODY_MOVES.join('|')}","acts":[{"do":"<action>","word":"<the word it happens on>","now":true (only when it already happened before this picture)}],"show":[{"type":"label (the name of the part, 1 or 2 words)|big (a number the line says)","text":"...","word":"..."}],"cut":"cut|whip|flash|zoom","sound":[{"word":"...","sound":"${FILM_SOUNDS.join('|')}"}]}
PLACES (id: what it shows. focus. actions):
${BODY_PLACES.map((p) => `- ${p.id}: ${p.shows}.${p.focus ? ` focus: ${p.focus.join(', ')}.` : ''} actions: ${p.acts.join(', ')}`).join('\n')}
WHAT THE ACTIONS DO:
${Object.entries(BODY_ACTS).map(([a, w]) => `- ${a}: ${w}`).join('\n')}
Every line that names an event (hurts, builds up, cracks, seals, blocks, dies, swells, attacks) must have the matching action, on that word. Labels: at most 1 scene in 6, only the real name of a thing in the picture that most people have never seen, like PLATELETS or AMYGDALA. Never a comment, a feeling or a repeat of the spoken words.`
export const bodyMoods = (a: number) => `Also "music": where the mood changes in these lines, [{"line":${a},"mood":"${FILM_MOODS.join('|')}"}] (0 to 2 entries).`
/** what a scene shows, for the list on the phone */
export const bodyWords = (s: FilmScene) => { const P = PLACE.get(s.place), f = s.focus && s.focus !== 'all' ? s.focus : ''; const act = s.acts?.filter((a) => !a.now && a.do !== 'healthy').map((a) => a.do.replace(/_/g, ' ')).join(', '); return `${s.place === 'person' ? `see-through person${f ? `, ${f}` : ''}` : `${s.place}${f ? ` (${f})` : ''}`}${act ? `: ${act}` : ''}`.slice(0, 120) || P?.shows || s.place }
/** which ideas this look is made for */
export const isBodyIdea = (t: string) => /\b(inside (your|the|a) (body|brain|heart|lungs?|stomach|gut|kidneys?|liver|blood)|what happens (to|in|inside) your (body|brain|heart|lungs?|stomach|gut|kidneys?|liver|blood|eyes?|spine)|your (body|brain|heart|lungs?|stomach|liver|kidneys?|gut) (does|do|when|if|after)|heart attack|stroke|blood clot|immune system|white blood cells?|virus(es)? (enter|attack|infect)|nerves?|organs?)\b/i.test(t)

const PHRASE: [RegExp, string][] = [[/heart attack|heart muscle starts to die/i, 'heart attack'], [/\bstroke\b/i, 'stroke'], [/\bclot/i, 'blood clot'], [/arter(y|ies)/i, 'arteries'], [/high blood pressure/i, 'high blood pressure'], [/diabet|insulin|blood sugar/i, 'blood sugar'], [/\bsleep/i, 'sleep'], [/alcohol|\bdrunk\b/i, 'alcohol'], [/smok/i, 'smoking'], [/ambulance/i, 'warning signs']]
/** search words a body video always earns from its own script: the illness it names, then the organs it shows */
export function bodyTopics(script: string): string[] { const organs = BODY_PLACES.filter((p) => p.id !== 'person').map((p) => ({ id: p.id, n: (script.match(new RegExp(p.say.source, 'gi')) ?? []).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 4).map((x) => x.id); return [...new Set([...PHRASE.filter(([r]) => r.test(script)).map(([, w]) => w), ...organs, 'human body', 'how your body works', 'inside your body', 'body facts', 'health explained'])] }
