// Plan 033: earlier days are read-only history; Hax's interactive cards know not to send or mutate from them.
import { createContext, useContext } from 'react'

export const HistoryReadOnlyContext = createContext(false)
export const useHistoryReadOnly = () => useContext(HistoryReadOnlyContext)
