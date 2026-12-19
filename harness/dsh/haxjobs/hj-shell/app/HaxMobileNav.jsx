// Plan 033 S7: HaxJobs' mobile places bar for the Hax conversation. The same MOBILE_PLACES and v3-mobile-nav look as
// the other places, with Hax active; CSS hides it above 900px so it never touches DSH's desktop layout.
import React from 'react'
import { MOBILE_PLACES } from './places.js'
import { goPlace } from './v3/store.js'
import { Icon } from './v3/icons.jsx'
import { V3BrandMark } from './v3/Rail.jsx'

export function HaxMobileNav({ place = 'search' }) {
  return (
    <nav className="v3-mobile-nav" aria-label="Places">
      {MOBILE_PLACES.map((p) => (
        <button key={p.id} type="button" className={place === p.id ? 'on' : ''} onClick={() => goPlace(p.key)}
          aria-current={place === p.id ? 'page' : undefined} aria-label={p.label}>
          {p.id === 'search' ? <V3BrandMark size={18} /> : <Icon name={p.icon} size={18} />}
          <span>{p.id === 'team' ? 'Team' : p.label}</span>
        </button>
      ))}
    </nav>
  )
}

export default HaxMobileNav
