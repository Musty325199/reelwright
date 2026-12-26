/**
 * The niches he can tap. Each one says which look fits it, what kind of video it is, what to search on YouTube, and what belongs in it, so the topics stay inside the niche.
 *   story   invented stories            advice  how people and things work, no real person needed
 *   case    one real event or person, checked against its article            facts   a real general subject (an animal, a planet, daily life in Rome)
 */
import type { FilmStyle } from './film'
export type NicheKind = 'story' | 'advice' | 'case' | 'facts'
export interface Niche { id: string; style: FilmStyle; label: string; sub: string; kind: NicheKind; fit: string; queries: string[] }
const N = (style: FilmStyle, id: string, label: string, kind: NicheKind, sub: string, fit: string, ...queries: string[]): Niche => ({ id, style, label, sub, kind, fit, queries })
export const NICHES: Niche[] = [
  N('stick', 'psychology', 'Psychology and behaviour', 'advice', 'Why people act the way they do', 'psychology of everyday human behaviour: what a habit or reaction says about a person', 'psychology of people who', 'psychology facts human behavior', 'signs someone is secretly', 'why your brain does this'),
  N('stick', 'dating', 'Dating and relationships', 'advice', 'Attraction, texting, breakups', 'dating and relationship psychology: attraction, texting, breakups, how partners behave', 'relationship psychology', 'signs he likes you psychology', 'why people pull away dating', 'dating advice explained'),
  N('stick', 'body-language', 'Body language and social skills', 'advice', 'Read people, speak better', 'body language and social skills: reading people, confidence, conversation', 'body language signs', 'social skills tips', 'how to read people', 'body language someone is lying'),
  N('stick', 'what-would-you-do', 'What would you do?', 'advice', 'Survival choices, step by step', 'survival situations explained: what to do if something dangerous happens', 'what to do if survival', 'how to survive', 'what would you do survival', 'survival tips that save your life'),
  N('stick', 'awkward', 'Awkward and funny moments', 'story', 'Small moments that go wrong', 'short funny invented stories about awkward everyday situations', 'funny animated story', 'awkward moments animation', 'funny story animated storytime', 'embarrassing story animated'),
  N('stick', 'work-school', 'School and work life', 'story', 'Bosses, teachers, exams', 'stories about school and work life: bosses, teachers, exams, interviews', 'school story animated', 'boss vs employee story', 'teacher story animated', 'job interview story'),
  N('stick', 'why', 'Why things happen', 'advice', 'Everyday questions answered', 'simple explanations of everyday questions about the body, objects and the world', 'why does this happen explained', 'what happens if you', 'why do we explained simply', 'things you never knew why'),
  N('blocky', 'scary', 'Scary stories', 'story', 'Rules, night shifts, strangers', 'narrated invented scary stories', 'scary stories', 'horror story narrated', 'night shift scary story', 'creepy story short'),
  N('blocky', 'in-this-world', 'In this world...', 'story', 'One strange rule changes everything', 'invented stories set in a world with one strange rule', 'in this world everyone', 'what if everyone had story', 'world where everyone animation', 'animated story in a world where'),
  N('blocky', 'karma', 'Revenge and karma', 'story', 'Someone does wrong, it comes back', 'stories of revenge, karma and justice between people', 'karma story', 'revenge story', 'instant karma story animated', 'he regretted it story'),
  N('blocky', 'moral', 'Emotional life lessons', 'story', 'Kindness, sacrifice, family', 'emotional invented stories with a life lesson', 'emotional story moral', 'moral story animated', 'sad animated story', 'heart touching story'),
  N('blocky', 'mystery', 'Mystery and detective', 'story', 'Clues, riddles, a hidden answer', 'invented mystery and detective stories or riddles the viewer tries to solve', 'detective riddle', 'mystery story solve', 'who is the killer riddle', 'mystery stories animated'),
  N('blocky', 'adventure', 'Survival and adventure', 'story', 'Lost, trapped, hunted', 'survival and adventure stories: people lost, trapped or hunted', 'survival story animated', 'trapped story', 'lost at sea story animated', 'stranded survival story'),
  N('blocky', 'past', 'A day in the past', 'facts', 'Rome, castles, war camps', 'everyday life in past times: what living in Rome, a castle or an army camp was really like', 'medieval life', 'medieval people facts', 'what life was like in medieval times', 'ancient rome life'),
  N('blocky', 'future', 'Space and future stories', 'story', 'Astronauts, robots, other worlds', 'invented science fiction stories about space, robots and the future', 'sci fi story', 'space horror story', 'astronaut story animated', 'future story robots'),
  N('real', 'crime', 'True crime', 'case', 'Real cases, checked facts', 'true crime: real cases', 'true crime', 'true crime story short', 'solved murder case', 'unsolved crime case'),
  N('real', 'history', 'History', 'case', 'Real people and events', 'real history: events and people', 'history story', 'history facts you never learned', 'strange history event', 'world war story'),
  N('real', 'business', 'Company collapses', 'case', 'How big names fell', 'how real companies rose or collapsed', 'why this company failed', 'rise and fall of company', 'biggest business mistakes', 'company collapse documentary'),
  N('real', 'vanished', 'Unsolved mysteries', 'case', 'Disappearances, open questions', 'real disappearances and unsolved mysteries', 'unsolved mystery', 'disappeared without a trace', 'missing person mystery', 'mystery never solved'),
  N('real', 'disaster', 'Disasters and survivors', 'case', 'What went wrong, who lived', 'real disasters and the people who survived them', 'survivor true story', 'disaster documentary', 'sole survivor story', 'ship sinking true story'),
  N('real', 'animals', 'Animals and nature', 'facts', 'Strange things animals do', 'true facts about animals and nature', 'animal facts', 'deadliest animal', 'strange animal facts', 'nature facts explained'),
  N('real', 'space', 'Space and science', 'facts', 'Planets, stars, big questions', 'true space and science facts explained', 'space facts', 'planet facts', 'science explained short', 'what happens in a black hole'),
  N('real', 'engineering', 'How things are built', 'facts', 'Bridges, watches, giant machines', 'real engineering explained: how machines, buildings and everyday things are built or work', 'engineering explained', 'how it is made explained', 'how do they build this', 'how machines work'),
  N('body', 'inside-body', 'Inside your body', 'facts', 'What really happens in there', 'what happens inside the human body, step by step: heart, lungs, brain, stomach, gut, liver, kidneys, blood, nerves, spine, eyes. Only things that can be shown happening inside those organs', 'what happens inside your body when', 'what happens to your body if', 'human body 3d animation', 'your body when you'),
  N('body', 'illness', 'Illness and symptoms', 'facts', 'What a pain or a sickness does', 'how an illness or symptom works inside the body: heart attack, stroke, infections, ulcers, kidney and liver disease, back pain', 'what happens during a heart attack', 'how a disease works animation', 'symptoms you should not ignore', 'how a virus infects you'),
  N('real', 'dangerous-jobs', 'Dangerous jobs', 'facts', 'Oil rigs, deep sea, high places', 'real dangerous jobs: what the workers face and how they stay alive', 'dangerous jobs', 'most dangerous job in the world', 'oil rig worker job', 'extreme jobs explained'),
]
export const nicheById = (id: unknown) => NICHES.find((n) => n.id === id)
/** The kind of a niche he typed himself. People and habits come first: "psychology facts" is about minds, not about a famous person. */
export function kindOf(niche: string): NicheKind | undefined {
  if (/\b(psycholog\w*|behaviou?rs?|habits?|dating|relationships?|body language|social skills|self.?improvement|motivation\w*|productivity|money (tips|habits|advice)|personal finance|mindset|life hacks?|how things work|explained|health|fitness)\b/i.test(niche)) return 'advice'
  if (/\b(crimes?|criminal|histor(y|ical)|documentar(y|ies)|biograph(y|ies)|true stor(y|ies)|real (life )?(stor(y|ies)|events?)|unsolved|disasters?|war|wars|compan(y|ies)|business|scandals?)\b/i.test(niche)) return 'case'
  if (/\b(science|space|nature|animals?|geography|ancient|facts?|ocean|planets?)\b/i.test(niche)) return 'facts'
  return undefined
}
