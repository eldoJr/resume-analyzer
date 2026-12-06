interface Props {
  className?: string
  /** Accessible name. Leave empty when the logo sits next to the text "ResumeIQ". */
  title?: string
}

/**
 * The ResumeIQ "R" mark: a solid R cut into three interlocking shapes: crown, stem and a leaf-shaped bowl with its leg.
 * Color comes from the parent (currentColor). Ready-made theme files live in public/brand/.
 */
export function LogoMark({ className, title }: Props) {
  return (
    <svg
      viewBox="108 104 240 240"
      fill="currentColor"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path d="M135 110H232C243 110 250 112 251 116C245 150 195 185 135 190Z" />
      <path d="M135 205C175 208 213 235 213 290V322Q213 338 197 338H150Q135 338 135 322Z" />
      <path d="M277 130C300 148 312 180 306 208C302 235 285 252 266 262L313 326Q321 338 306 338H262Q250 338 244 329C225 305 213 265 215 222C217 180 238 143 277 130Z" />
    </svg>
  )
}
