import React from 'react'

// One stroke family, 1.5 px, round joins.
const P = {
  search: <><circle cx="9" cy="9" r="5.5" /><path d="m13 13 3.5 3.5" /></>,
  aside: <><rect x="3.5" y="5" width="13" height="11" rx="2" /><path d="M3.5 8.5h13M8 12h4" /></>,
  send: <path d="M3.5 10 16.5 4l-4 12-3-5-6-1Z" />,
  mail: <><rect x="3" y="5" width="14" height="10" rx="2" /><path d="m3.5 6 6.5 5 6.5-5" /></>,
  check: <path d="m4.5 10.5 3.5 3.5 7.5-8" />,
  doc: <><path d="M6 3.5h5.5l3 3V16a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5Z" /><path d="M8 10h5M8 13h4" /></>,
  chev: <path d="m8 5 5 5-5 5" />,
  up: <path d="M10 15.5v-11M5.5 9 10 4.5 14.5 9" />,
  plus: <path d="M10 4.5v11M4.5 10h11" />,
  side: <><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M8 4v12" /></>,
  sun: <><circle cx="10" cy="10" r="3.5" /><path d="M10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1 1M14.3 14.3l1 1M4.7 15.3l1-1M14.3 5.7l1-1" /></>,
  moon: <path d="M15.5 12.5A6 6 0 0 1 7.5 4.5a6 6 0 1 0 8 8Z" />,
  person: <><circle cx="10" cy="7" r="3" /><path d="M4.5 16c1-3 3-4.5 5.5-4.5s4.5 1.5 5.5 4.5" /></>,
  briefcase: <><rect x="3" y="6.5" width="14" height="10" rx="2" /><path d="M7.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 12.5 5v1.5M3 11h14" /></>,
  cube: <><path d="M10 3 16.5 6.5v7L10 17l-6.5-3.5v-7L10 3Z" /><path d="M3.5 6.5 10 10l6.5-3.5M10 10v7" /></>,
  spark: <path d="M10 3v4M10 13v4M3 10h4M13 10h4M5.5 5.5l2 2M12.5 12.5l2 2M5.5 14.5l2-2M12.5 7.5l2-2" />,
  cap: <><path d="M2.5 8 10 4.5 17.5 8 10 11.5 2.5 8Z" /><path d="M5.5 9.5v3.5c1.2 1.2 2.7 1.8 4.5 1.8s3.3-.6 4.5-1.8V9.5" /></>,
  layers: <><path d="M10 3.5 17 7l-7 3.5L3 7l7-3.5Z" /><path d="m3 10.5 7 3.5 7-3.5M3 14l7 3.5 7-3.5" /></>,
  shield: <path d="M10 3 16 5.5V10c0 3.5-2.6 6-6 7-3.4-1-6-3.5-6-7V5.5L10 3Z" />,
  clock: <><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5V10l2.5 1.5" /></>,
  pin: <><path d="M10 17s5.5-5 5.5-9a5.5 5.5 0 0 0-11 0c0 4 5.5 9 5.5 9Z" /><circle cx="10" cy="8" r="2" /></>,
  pound: <path d="M13.5 5.5A3 3 0 0 0 8 7v8.5M6 15.5h8M6 10.5h5" />,
  chat: <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h9A1.5 1.5 0 0 1 16 5.5v6a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H5.5A1.5 1.5 0 0 1 4 11.5v-6Z" />,
  bot: <><rect x="4" y="7" width="12" height="9" rx="2.5" /><path d="M10 7V4.5M7.5 11h.01M12.5 11h.01" /></>,
  key: <><circle cx="7" cy="13" r="3" /><path d="m9.2 10.8 6.3-6.3M13 7l2 2" /></>,
  bell: <path d="M6 13.5V9a4 4 0 0 1 8 0v4.5l1.5 1.5h-11L6 13.5ZM8.5 17h3" />,
  palette: <><path d="M10 3.5a6.5 6.5 0 1 0 0 13c1 0 1.5-.7 1.5-1.5 0-1.2 1-1.8 2-1.8h1.3A1.7 1.7 0 0 0 16.5 11.5 8 8 0 0 0 10 3.5Z" /><circle cx="7" cy="9" r=".8" /><circle cx="10" cy="7" r=".8" /><circle cx="13" cy="9" r=".8" /></>,
  home: <path d="M4 9 10 4l6 5v7a.5.5 0 0 1-.5.5H12V12H8v4.5H4.5A.5.5 0 0 1 4 16V9Z" />,
  back: <path d="M12 5 7 10l5 5" />,
  external: <><path d="M11.5 4H16v4.5M16 4l-7.5 7.5" /><path d="M8 5H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3" /></>,
  // Plan 032 S1: the places in the left column, from the design's prototype.
  convo: <path d="M3.5 5.5h13M3.5 10h8.5M3.5 14.5h11" />,
  paths: <><circle cx="4.5" cy="15.5" r="1.8" /><circle cx="15.5" cy="4.5" r="1.8" /><path d="M6.5 15.5h3.5a2.5 2.5 0 0 0 2.5-2.5V7a2.5 2.5 0 0 1 1.2-2.1" /></>,
  people: <><circle cx="7.5" cy="7" r="3" /><path d="M2.5 16.5c.6-3 2.8-4.3 5-4.3s4.4 1.3 5 4.3M13.5 4a2.8 2.8 0 0 1 0 5.6M15.5 12.8c1.2.6 2 1.9 2.3 3.7" /></>,
  work: <path d="M2.5 10h3l2-5 3.5 10 2-5h4.5" />,
  tray: <><path d="M2.5 11.5 4.5 4a1.3 1.3 0 0 1 1.3-.9h8.4a1.3 1.3 0 0 1 1.3.9l2 7.5V15a1.8 1.8 0 0 1-1.8 1.8H4.3A1.8 1.8 0 0 1 2.5 15Z" /><path d="M2.5 11.5h4l1.2 2h4.6l1.2-2h4" /></>,
  copy: <><rect x="7" y="7" width="9" height="9" rx="1.5" /><path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" /></>,
}

export function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flex: 'none' }}>
      {P[name]}
    </svg>
  )
}
