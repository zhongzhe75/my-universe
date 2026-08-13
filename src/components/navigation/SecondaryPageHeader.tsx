import type { ReactNode } from 'react'

export function SecondaryPageHeader({
  backLabel,
  eyebrow,
  title,
  description,
  onBack,
  aside,
  compact = false,
}: {
  backLabel: string
  eyebrow: string
  title: string
  description?: string
  onBack: () => void
  aside?: ReactNode
  compact?: boolean
}) {
  return (
    <header className={`secondary-page-header${compact ? ' secondary-page-header--compact' : ''}`}>
      <button type="button" onClick={onBack} aria-label={backLabel}>
        <span aria-hidden="true">←</span>
        <b>{backLabel}</b>
      </button>
      <div>
        <small>{eyebrow}</small>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {aside && <aside>{aside}</aside>}
    </header>
  )
}
