import React, { useContext } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Thread } from './Thread.jsx'
import { today, roleThread, personThread, dayThread } from './threads.js'
import { ThreadRender } from './thread-context.js'

// Plan 032 S1: the column and the header that lived here are DSH's sidebar and each place's own frame now
// (`column.jsx`, `Place.jsx`). What stays are the thread pages the places route to.

export function DayPage() {
  const { id } = useParams()
  const t = dayThread(id)
  if (!t) return <div className="hx-col"><p className="hx-say">Nothing for that day.</p></div>
  return <Thread thread={t} />
}

export function PersonPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const t = personThread(id)
  const back = <div className="hx-list-head"><button className="link" type="button" onClick={() => nav('/people')}>Back to Network</button></div>
  if (!t) return <div className="hx-col">{back}<p className="hx-say">No one here yet.</p></div>
  return <div className="hx-person-page">{back}<Thread thread={t} /></div>
}

export function TodayPage() {
  const render = useContext(ThreadRender)
  return render ? render(today) : <Thread thread={today} />
}

export function RolePage() {
  const { id } = useParams()
  const nav = useNavigate()
  const render = useContext(ThreadRender)
  const t = roleThread(id)
  if (!t) return <div className="hx-col"><p className="hx-say">That role isn't here any more.</p><button className="link" onClick={() => nav('/')}>Back to today</button></div>
  return render ? render(t) : <Thread thread={t} />
}
