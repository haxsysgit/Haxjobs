// Plan 047: the session's `haxjobs.plan` projection reaches the turn's working area (WorkArea.jsx) through this dock seat,
// which is mounted while a session is open and is given `useProjection`. Hax's question is v3/HaxQuestion.jsx. The same seat hears
// when Hax opens a page or changes a setting (screen.js).
import { useEffect } from 'react'
import { publishPlan } from './plan-store.js'
import { onScreen } from './screen.js'
import { showUndo } from './v3/undo.js'

export function WorkingStep({ useProjection }) {
  const plan = typeof useProjection === 'function' ? useProjection('haxjobs.plan') : undefined
  const screen = typeof useProjection === 'function' ? useProjection('haxjobs.screen') : undefined
  useEffect(() => { publishPlan(plan) }, [plan])
  useEffect(() => { onScreen(screen, showUndo) }, [screen])
  return null
}
