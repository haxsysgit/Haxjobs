// Plan 033: earlier days are read-only history; Hax's interactive cards know not to send or mutate from them.
import { createContext, useContext } from 'react'

export const HistoryReadOnlyContext = createContext(false)
/** Plan 047: an earlier session's own turn plans, folded from its log, so its turns still open to their steps. */
export const HistoryPlanContext = createContext(null)
export const useHistoryPlan = () => useContext(HistoryPlanContext)
export const useHistoryReadOnly = () => useContext(HistoryReadOnlyContext)
