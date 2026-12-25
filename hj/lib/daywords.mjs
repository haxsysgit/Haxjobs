// The days a step repeats on, as a person would say them.
const DAY = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }
export const DAY_ORDER = Object.freeze(Object.keys(DAY))
export const listed = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`)

export function daysWords(days) {
  const set = DAY_ORDER.filter((d) => days.includes(d))
  if (set.length === 7) return 'Every day'
  if (set.join() === 'mon,tue,wed,thu,fri') return 'Every weekday'
  return `Every ${listed(set.map((d) => DAY[d]))}`
}
