import { Sparkles } from 'lucide-react'
import { useId } from 'react'
import { useAi } from '../lib/ai'

/** One switch for all AI drafting. Without it, the template drafts stay in use. */
export function AiConsent() {
  const { enabled, consent, setConsent } = useAi()
  const id = useId()
  if (!enabled) {
    return (
      <p className="flex items-start gap-2 rounded-small bg-light p-3 text-caption text-foggy">
        <Sparkles size={14} className="mt-px shrink-0" aria-hidden="true" />
        AI drafting is not set up on this server, so template drafts are used. Add an NVIDIA_API_KEY to the backend to turn it on.
      </p>
    )
  }
  return (
    <div className="flex items-start gap-3 rounded-small border border-border p-3">
      <input id={id} type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-hof" aria-describedby={`${id}-d`} />
      <div>
        <label htmlFor={id} className="font-medium">
          Use AI drafting
        </label>
        <p id={`${id}-d`} className="text-caption text-foggy">
          Sends the resume and job text you are working on to NVIDIA NIM to write the draft. Nothing is stored. Applies until you close the tab.
        </p>
      </div>
    </div>
  )
}
