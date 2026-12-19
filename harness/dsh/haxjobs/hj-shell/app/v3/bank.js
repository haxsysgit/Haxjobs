// Plan 033 interface: how many answer-bank questions read a model field. A field path with a dot also owns its
// subpaths (person/contact.postal_address owns .line1, .postcode and the rest); a group path owns its whole branch.
const norm = (value) => (typeof value === 'string' ? value.trim() : '')

export function bankReaders(bank, path) {
  const target = norm(path)
  if (!target) return 0
  const branch = target.split('.')[0]
  const dotted = target.includes('.')
  return (bank?.entries ?? []).filter((e) => (e.answer_from ?? []).some((raw) => {
    const p = norm(raw)
    if (!p) return false
    return p === target || p.startsWith(`${target}.`) || (!dotted && p.split('.')[0] === branch)
  })).length
}
