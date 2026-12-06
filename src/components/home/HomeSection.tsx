// Общая обёртка секции главного экрана: заголовок + загрузка / ошибка / пустое состояние.

import type { ReactNode } from 'react'
import { useMockQuery } from '../../hooks/useMockQuery'
import Icon, { type IconName } from '../ui/Icon'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import { CardSkeletons, RowSkeletons } from '../ui/Skeleton'

type Props<T> = {
  id: string
  icon: IconName
  /** Icon colour, as in Liner desktop (each section has its own colour). */
  iconColor?: string
  title: string
  subtitle?: string
  load: () => T[]
  /** Имитация задержки сети, мс. */
  delayMs?: number
  skeleton?: 'cards' | 'rows'
  empty: { title: string; text: string }
  children: (data: T[]) => ReactNode
}

export default function HomeSection<T>({
  id, icon, iconColor, title, subtitle, load, delayMs = 600, skeleton = 'cards', empty, children,
}: Props<T>) {
  const q = useMockQuery(load, delayMs)
  const headingId = `h-${id}`

  return (
    <section className="ln-section hm-section" aria-labelledby={headingId}>
      <div className="hm-section__head">
        <h2 id={headingId} className="ln-heading hm-section__title">
          <Icon name={icon} size={24} className="hm-section__icon" style={iconColor ? { color: iconColor } : undefined} />
          {title}
        </h2>
        {subtitle && <p className="hm-section__sub">{subtitle}</p>}
      </div>
      {q.status === 'loading' && (skeleton === 'rows' ? <RowSkeletons count={6} /> : <CardSkeletons count={5} />)}
      {q.status === 'error' && <ErrorState onRetry={q.retry} />}
      {q.status === 'success' && (q.data.length === 0
        ? <EmptyState icon={icon} title={empty.title} text={empty.text} />
        : children(q.data))}
    </section>
  )
}
