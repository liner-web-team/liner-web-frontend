export function formatDateTime(
  value: string | null | undefined,
  locale?: string,
  timeZone?: string,
): string | null {
  if (typeof value !== 'string' || !value.trim()) return null

  const date = new Date(value)

  if (!Number.isFinite(date.getTime())) return null

  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(date)
}