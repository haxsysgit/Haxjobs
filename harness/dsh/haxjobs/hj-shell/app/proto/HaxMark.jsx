import React from 'react'
import { motion, useReducedMotion } from 'framer-motion'

// Hax's signature (Plan 029 Part D): the box with a visor and one eye. The eye is the part that moves, because Hax's
// work is reading: it rests at the left when Hax is idle, scans along the visor while Hax works (like reading an
// advert), hops once when a job is done, and glows when something needs you. The three dots below breathe in turn
// while Hax is thinking. Colours come from the theme: --accent for the visor, --mark for the body.
export const SCAN = { duration: 1.6, ease: [0.45, 0, 0.55, 1] }

export function HaxMark({ size = 28, state = 'idle' }) {
  const still = useReducedMotion()
  const eye = {
    idle: { cx: 59, cy: 107 },
    working: still ? { cx: 109, cy: 107 } : { cx: [59, 159, 59], cy: 107 },
    done: still ? { cx: 59, cy: 107 } : { cx: 59, cy: [107, 92, 107] },
    needs: { cx: 59, cy: 107 },
  }[state]
  const eyeT = state === 'working' && !still ? { ...SCAN, repeat: Infinity } : { duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }
  return (
    <svg width={size} height={size} viewBox="0 0 242 242" aria-hidden className={`hax-mark is-${state}`}>
      <g transform="translate(10,10)">
        <rect x="12" y="12" width="210" height="210" rx="34" fill="var(--mark-blue)" />
        <rect x="3" y="3" width="204" height="204" rx="31" fill="var(--mark-ink)" stroke="var(--mark-edge)" strokeWidth="6" />
        <rect x="42" y="90" width="134" height="34" rx="17" fill="var(--mark-blue)" />
        {state === 'needs' && !still && (
          <motion.circle cx="59" cy="107" r="14" fill="var(--mark-blue)" initial={{ r: 14, opacity: 0.6 }} animate={{ r: [14, 30], opacity: [0.6, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }} />
        )}
        <motion.circle r="14" fill="#fff" initial={{ cx: 59, cy: 107 }} animate={eye} transition={eyeT} />
        {[71, 111, 151].map((cx, i) => (
          <motion.circle key={cx} cx={cx} cy="159" r="9" fill="var(--mark-dots)"
            animate={state === 'working' && !still ? { opacity: [0.35, 1, 0.35] } : state === 'done' ? { fill: 'var(--mark-blue)' } : { opacity: 1 }}
            transition={state === 'working' ? { duration: 1.2, repeat: Infinity, delay: i * 0.2 } : { duration: 0.3, delay: i * 0.08 }} />
        ))}
      </g>
    </svg>
  )
}
