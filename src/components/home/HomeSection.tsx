// Общая обёртка секции главного экрана: заголовок + загрузка / ошибка / пустое состояние.
// Заголовок двухцветный, как в Liner desktop: `title="Your" accent="Mixes"`.

import type { ReactNode } from 'react'
import { useMockQuery } from '../../hooks/useMockQuery'
import type { IconName } from '../ui/Icon'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import { CardSkeletons, RowSkeletons } from '../ui/Skeleton'

type Props<T> = {
  id: string
  /** Icon shown in the empty state. */
  icon: IconName
  title: string
  /** Last word(s) of the heading, drawn in the accent colour. */
  accent?: string
  /** Keep the heading for screen readers only (the content has its own big title). */
  hideHeading?: boolean
  load: () => T[]
  /** Имитация задержки сети, мс. */
  delayMs?: number
  skeleton?: 'cards' | 'rows' | 'hero'
  empty: { title: string; text: string }
  children: (data: T[]) => ReactNode
}

export default function HomeSection<T>({
  id, icon, title, accent, hideHeading, load, delayMs = 600, skeleton = 'cards', empty, children,
}: Props<T>) {
  const q = useMockQuery(load, delayMs)
  const headingId = `h-${id}`

  return (
    <section className={`ln-section hm-section hm-section--${id}`} aria-labelledby={headingId}>
      <h2 id={headingId} className={hideHeading ? 'hm-sr' : 'ln-heading hm-section__title'}>
        {title}{accent && <> <span className="hm-accent">{accent}</span></>}
      </h2>
      {q.status === 'loading' && (
        skeleton === 'rows' ? <RowSkeletons count={6} />
          : skeleton === 'hero' ? <span className="ln-skel hm-hero-skel" aria-label="Loading" />
            : <CardSkeletons count={5} />
      )}
      {q.status === 'error' && <ErrorState onRetry={q.retry} />}
      {q.status === 'success' && (q.data.length === 0
        ? <EmptyState icon={icon} title={empty.title} text={empty.text} />
        : children(q.data))}
    </section>
  )
}
