// Plan 045: pace-block validation shared by the browser human gate and the site registry check, with no browser imports.
export function registrySites(registry) {
  return (registry.sites ?? []).filter((s) => s.bot_sensitivity === 'high').map((s) => ({ platform: s.platform, domains: s.pace?.domains ?? [], pace: s.pace ?? null }))
}

/** Problems with the pace blocks, for the registry check (S2). */
export function checkPace(registry) {
  const problems = []
  for (const s of registrySites(registry)) {
    const p = s.pace, at = `${s.platform}.pace`
    if (!p) { problems.push(`${s.platform}: a high site needs a pace block`); continue }
    const range = (v, k) => { if (!Array.isArray(v) || v.length !== 2 || !(v[0] >= 0) || !(v[1] >= v[0])) problems.push(`${at}.${k} must be [low, high]`) }
    if (!Array.isArray(p.domains) || !p.domains.length) problems.push(`${at}.domains is empty`)
    range(p.hours, 'hours'); range(p.gap_ms, 'gap_ms')
    range(p.typing?.gap_ms, 'typing.gap_ms'); range(p.typing?.pause_ms, 'typing.pause_ms'); range(p.typing?.hold_ms, 'typing.hold_ms')
    if (!(p.read_ms_per_100_words >= 0) || !(p.read_cap_ms >= 0)) problems.push(`${at} needs read_ms_per_100_words and read_cap_ms`)
    if (!(p.break?.after_min > 0) || !(p.break?.for_min > 0)) problems.push(`${at}.break needs after_min and for_min`)
    for (const span of ['hour', 'day']) for (const k of ['actions', 'page_views', 'profiles', 'searches']) {
      const v = p.caps?.[span]?.[k]
      if (v === undefined) problems.push(`${at}.caps.${span}.${k} is missing`)
      else if (!(v >= 0) && !(Array.isArray(v) && v.length === 2 && Number.isInteger(v[0]) && Number.isInteger(v[1]) && v[0] >= 0 && v[1] >= v[0])) problems.push(`${at}.caps.${span}.${k} must be a number or [low, high]`)
    }
    for (const r of [...(p.navigate_allow ?? []), ...(p.owner_presses ?? [])]) { try { new RegExp(r, 'i') } catch { problems.push(`${at}: bad pattern ${r}`) } }
    if (!(p.navigate_allow ?? []).length) problems.push(`${at}.navigate_allow is empty`)
  }
  return problems
}

