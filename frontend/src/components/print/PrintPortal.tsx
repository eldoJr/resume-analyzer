import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const ROOT_ID = 'print-root'

function getRoot() {
  let el = document.getElementById(ROOT_ID)
  if (!el) {
    el = document.createElement('div')
    el.id = ROOT_ID
    document.body.appendChild(el)
  }
  return el
}

/**
 * Renders a print-only document outside the app. While something is mounted here, printing shows only this
 * content (see `#print-root` in index.css), so a PDF never contains the sidebar, buttons or card chrome.
 * `title` becomes the default PDF file name in the browser's save dialog.
 */
export function PrintPortal({ title, children }: { title: string; children: ReactNode }) {
  const [root] = useState(getRoot)

  useEffect(() => {
    let previous = document.title
    const before = () => {
      previous = document.title
      document.title = title
    }
    const after = () => {
      document.title = previous
    }
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [title])

  return createPortal(<div className="print-doc">{children}</div>, root)
}
