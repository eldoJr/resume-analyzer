import { animate, stagger, svg } from 'animejs'
import { useEffect, useRef } from 'react'
import { LOGO_PATHS, LOGO_VIEWBOX } from './logoPaths'

interface Props {
  /** Short status text announced to screen readers and shown under the logo. */
  message?: string
  /** Cover the whole viewport (default) or fill the parent. */
  fullscreen?: boolean
  /** Fade the screen out. The parent unmounts it after the fade finishes. */
  leaving?: boolean
}

export function LoadingScreen({ message = 'Reading your resume...', fullscreen = true, leaving = false }: Props) {
  const logoRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const lines = logoRef.current?.querySelectorAll('.line')
    if (!lines?.length) return

    // Users who prefer reduced motion get the finished logo with no animation.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const animation = animate(svg.createDrawable(lines), {
      draw: ['0 0', '0 1', '1 1'],
      ease: 'inOutQuad',
      duration: 4000,
      delay: stagger(100),
      loop: true,
    })
    return () => {
      animation.revert()
    }
  }, [])

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        fullscreen ? 'fixed inset-0 z-50 bg-white/95 backdrop-blur-sm' : 'min-h-64 w-full'
      } grid place-items-center p-6 transition-opacity duration-500 ${leaving ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    >
      <div className="flex items-center justify-center">
        {/* Decorative: the status text below carries the meaning. */}
        <svg
          ref={logoRef}
          viewBox={LOGO_VIEWBOX}
          aria-hidden="true"
          className={`w-72 max-w-[80vw] text-pink transition-transform duration-500 sm:w-96 ${leaving ? 'scale-105' : 'scale-100'}`}
        >
          <g stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5">
            {LOGO_PATHS.map((d) => (
              <path key={d} className="line" d={d} />
            ))}
          </g>
        </svg>
        {/* Visually hidden, but announced by screen readers. */}
        <p className="sr-only">{message}</p>
      </div>
    </div>
  )
}
