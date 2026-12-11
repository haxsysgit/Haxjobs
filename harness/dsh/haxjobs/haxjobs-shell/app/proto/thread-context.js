import { createContext } from 'react'

// HaxApp supplies a renderer that draws the prototype Thread inside the DSH session's seat. Pages that hold a thread
// use it; without a provider they fall back to the prototype's static Thread.
export const ThreadRender = createContext(null)
