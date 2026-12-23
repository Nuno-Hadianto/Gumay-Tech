export const parseSqliteDate = (dateStr?: string | null): Date | null => {
  if (!dateStr) return null
  const trimmed = String(dateStr).trim()
  if (!trimmed) return null

  // If already contains timezone offset or trailing Z, parse directly
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const d = new Date(trimmed)
    return isNaN(d.getTime()) ? null : d
  }

  // Date-only format (YYYY-MM-DD) -> parse as local date
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [year, month, day] = trimmed.split('-').map(Number)
    return new Date(year, month - 1, day)
  }

  // SQLite CURRENT_TIMESTAMP format ("YYYY-MM-DD HH:MM:SS") is UTC
  const normalized = `${trimmed.replace(' ', 'T')}Z`
  const d = new Date(normalized)
  if (!isNaN(d.getTime())) return d

  const fallback = new Date(trimmed)
  return isNaN(fallback.getTime()) ? null : fallback
}

export const formatLocalDate = (
  dateStr?: string | null,
  options?: Intl.DateTimeFormatOptions
): string => {
  const d = parseSqliteDate(dateStr)
  if (!d) return '-'
  return d.toLocaleDateString('id-ID', options)
}

export const formatLocalDateTime = (
  dateStr?: string | null,
  options?: Intl.DateTimeFormatOptions
): string => {
  const d = parseSqliteDate(dateStr)
  if (!d) return '-'
  return d.toLocaleString('id-ID', options)
}

export const getTodayLocalIso = (): string => {
  const d = new Date()
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export const formatWaPhone = (phone?: string | null): string => {
  if (!phone) return ''
  const digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  return digits.replace(/^0/, '62')
}
