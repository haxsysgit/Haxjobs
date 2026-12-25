// Plan 054, the core: how the parts of HaxJobs are doing, in words for the window. The list and the states come from hj-guard
// (/haxjobs/parts), which works out each one from Cordis itself.
const ORDER = ['safety', 'core', 'machinery', 'window', 'background']
const NAMES = { safety: 'Safety', core: 'The core', machinery: 'What Hax can do', window: 'What you see', background: 'Out of sight' }
const FINE = ['working', 'off']
const small = (s) => (s ? s[0].toLowerCase() + s.slice(1) : '')

/** Why a part is not working, in one line. */
export function whyOf(part) {
  if (part.state === 'missing') return 'It is not in this copy of HaxJobs.'
  if (part.state === 'starting') return 'It is still starting.'
  if (part.state === 'off') return 'It is switched off.'
  if (part.error) return `The reason it gave: ${part.error}${/[.!?]$/.test(part.error) ? '' : '.'}`
  if (part.waits_for?.length) return `It is waiting for something that did not start: ${part.waits_for.join(', ')}.`
  return 'It gave no reason.'
}

export function partsView(data) {
  if (!data?.parts) return null
  const limited = data.limited ?? []
  const held = (p) => (p.kind === 'safety' ? p.state !== 'working' : !FINE.includes(p.state))
  const wrong = data.parts.filter(held).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
  return {
    limited: limited.length > 0,
    // Whether the left column says so. A missing colour or note is for Settings only.
    tell: limited.length > 0 || wrong.some((p) => p.kind !== 'window' && p.kind !== 'background'),
    short: limited.length ? 'It can read, talk and plan.' : wrong.length === 1 ? `${wrong[0].label}.` : 'The rest goes on.',
    says: limited.length ? 'Hax is limited' : wrong.length ? `${wrong.length === 1 ? 'One part is' : `${wrong.length} parts are`} not working` : 'Every part is working',
    // What the person can expect until it is mended.
    means: limited.length
      ? `${limited.map((p) => `"${p.label}"`).join(' and ')} ${limited.length === 1 ? 'is' : 'are'} not working. Until that is mended, Hax can read your record, talk and plan. It cannot change your record, send, apply, open a site or run anything.`
      : wrong.length ? 'The rest of HaxJobs goes on as usual.' : 'HaxJobs is made of parts, and each can fail without taking the rest with it.',
    wrong: wrong.map((p) => ({ id: p.id, label: p.label, lost: `Without it, ${small(p.without).replace(/^hax\b/, 'Hax').replace(/^haxJobs\b/, 'HaxJobs').replace(/^dSH\b/, 'DSH')}.`, why: whyOf(p), canRetry: p.state !== 'missing' && p.state !== 'off' })),
    groups: ORDER.map((kind) => {
      const parts = data.parts.filter((p) => p.kind === kind)
      const bad = parts.filter(held).length
      return { kind, name: NAMES[kind], what: data.kinds?.[kind] ?? '', count: bad ? `${parts.length - bad} of ${parts.length} working` : `${parts.length} working`, parts: parts.map((p) => ({ id: p.id, label: p.label, ok: !held(p) })) }
    }).filter((g) => g.parts.length),
  }
}
