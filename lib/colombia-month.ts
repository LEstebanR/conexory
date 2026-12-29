const TIME_ZONE = "America/Bogota"
// Colombia has no daylight saving time: it is always UTC-5.
const UTC_OFFSET_HOURS = 5

export function monthKey(now: Date = new Date()): string {
  const { year, month } = colombiaYearMonth(now)
  return toKey(year, month)
}

export function shiftMonth(key: string, months: number): string {
  const [year, month] = key.split("-").map(Number)
  const shifted = new Date(Date.UTC(year, month - 1 + months, 1))
  return toKey(shifted.getUTCFullYear(), shifted.getUTCMonth())
}

// Newest first, starting with the current month.
export function recentMonths(count: number, now: Date = new Date()): string[] {
  const current = monthKey(now)
  return Array.from({ length: count }, (_, i) => shiftMonth(current, -i))
}

export function monthStart(key: string): Date {
  const [year, month] = key.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, 1, UTC_OFFSET_HOURS))
}

export function monthLabel(key: string): string {
  const month = monthStart(key).toLocaleString("es-CO", { month: "long", timeZone: TIME_ZONE })
  return `${month.slice(0, 3)} ${key.slice(0, 4)}`
}

function toKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`
}

function colombiaYearMonth(now: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "numeric", timeZone: TIME_ZONE }).formatToParts(now)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return { year: get("year"), month: get("month") - 1 }
}
