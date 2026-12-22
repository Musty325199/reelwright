/**
 * The studio never auto-fetches photos of real people. Places, objects, documents, buildings and products are fine; people come only from the user's own uploads.
 * Best-effort keyword guard: it cannot tell a famous face from a stranger, so it errs on the side of not searching.
 */
export class PersonQueryBlocked extends Error {
  constructor(public query: string, public word: string) { super(`Not searched: "${query}" looks like a search for a person ("${word}"). Upload your own photo, or use a name card, quote card or silhouette.`); this.name = 'PersonQueryBlocked' }
}
const WORDS = /\b(person|people|persons|man|men|woman|women|boy|girl|boys|girls|child|children|kid|kids|baby|teen|teenager|portrait|portraits|face|faces|selfie|headshot|mugshot|suspect|suspects|victim|victims|criminal|killer|murderer|defendant|accused|witness|president|prime minister|senator|politician|celebrity|actor|actress|singer|rapper|athlete|footballer|founder|ceo|crowd|family|couple|bride|groom|police officer|cop)\b/i
export const personWord = (q: string): string | null => WORDS.exec(q)?.[1] ?? null
/** Result-side check for Commons-style category strings and restriction keywords. */
export const PERSON_CATEGORY = /\b(portraits?|people|persons?|men|women|boys|girls|children|actors|actresses|politicians|singers|musicians|footballers|athletes|living people|\d{4} births|births|deaths|faces|selfies|headshots|mugshots|self-portraits)\b/i
