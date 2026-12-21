import { Header, Page } from '../components/Shell'
import { Checklist } from '../components/Checklist'
import type { Step } from '../lib/types'
// Fixture for layout checks only. Not real job data. Reached at /dev/checklist.
const steps: Step[] = [
  { id: '1', title: 'Research', state: 'done', provider: 'Exa', fellBackFrom: 'Tavily', fallbackReason: 'limit reached', seconds: 41 },
  { id: '2', title: 'Facts table', state: 'done', provider: 'Gemini', seconds: 18 },
  { id: '3', title: 'Script', state: 'done', provider: 'Groq', fellBackFrom: 'Gemini', fallbackReason: '429', seconds: 22 },
  { id: '4', title: 'Your approval', state: 'waiting', note: 'Review 3 flagged sentences.' },
  { id: '5', title: 'Voiceover', state: 'pending' },
  { id: '6', title: 'Edit and render', state: 'running', provider: 'GitHub Actions', percent: 62 },
  { id: '7', title: 'Quality gate', state: 'failed', error: 'Loudness -21 LUFS, target -16.' },
]
export const DevChecklist = () => (<><Header kicker="Fixture" title="Checklist" /><Page><Checklist steps={steps} /></Page></>)
