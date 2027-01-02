import React from 'react'

// HaxJobs v3 icons: drawn SVG in one 1.5 stroke, adapted from prototype-v3/app.js. No icon fonts, no unicode glyphs.
export const ICON_PATHS = Object.freeze({
  "today": "<circle cx=\"8\" cy=\"6.2\" r=\"2.4\"/><path d=\"M1.8 12.2h12.4M3.5 9.7h9\"/><path d=\"M8 1.2v1.2M2.7 3l.8.8M13.3 3l-.8.8\"/>",
  "plan": "<rect x=\"2.5\" y=\"3.5\" width=\"11\" height=\"10\" rx=\"1.5\"/><path d=\"M5.5 2v2.5M10.5 2v2.5M2.5 6.5h11M5.5 9h2M5.5 11.3h4.5\"/>",
  "work": "<path d=\"M1.8 8h2.6l1.5-4 2.9 8 1.5-4h3.9\"/>",
  "team": "<circle cx=\"8\" cy=\"3.5\" r=\"1.7\"/><circle cx=\"3.7\" cy=\"12.2\" r=\"1.7\"/><circle cx=\"12.3\" cy=\"12.2\" r=\"1.7\"/><path d=\"M8 5.2v2.4M6.7 8.5 5 10.5M9.3 8.5l1.7 2\"/>",
  "trackAi": "<path d=\"M8 1.8l1.4 3.8 3.8 1.4-3.8 1.4L8 12.2 6.6 8.4 2.8 7l3.8-1.4z\"/>",
  "trackSoftware": "<path d=\"M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M9.2 3.5l-2.4 9\"/>",
  "trackData": "<path d=\"M3.2 13V8.2M8 13V4M12.8 13V6.2\"/>",
  "trackCleaning": "<path d=\"M2.6 6.4 8 3.1l5.4 3.3V13H2.6z\"/><path d=\"M2.6 6.4h10.8M6.4 13V9.2h3.2V13\"/>",
  "trackGrad": "<path d=\"M1.6 6.4 8 3.4l6.4 3L8 9.4z\"/><path d=\"M4.2 7.8v3.1c1 .9 2.3 1.4 3.8 1.4s2.8-.5 3.8-1.4V7.8\"/>",
  "jobs": "<rect x=\"2\" y=\"4.5\" width=\"12\" height=\"9\" rx=\"1.6\"/><path d=\"M5.5 4.5v-1a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1M2 8.5h12\"/>",
  "people": "<circle cx=\"6\" cy=\"5.5\" r=\"2.5\"/><path d=\"M1.5 13.5c.5-2.5 2.3-3.5 4.5-3.5s4 1 4.5 3.5M11 3.2a2.3 2.3 0 0 1 0 4.6M12.5 10.3c1 .5 1.8 1.6 2 3.2\"/>",
  "you": "<circle cx=\"8\" cy=\"5.3\" r=\"2.8\"/><path d=\"M2.5 14c.7-3 2.9-4.3 5.5-4.3s4.8 1.3 5.5 4.3\"/>",
  "tray": "<path d=\"M2 9.5 3.6 3.4A1 1 0 0 1 4.6 2.7h6.8a1 1 0 0 1 1 .7L14 9.5V12a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12z\"/><path d=\"M2 9.5h3.2l1 1.6h3.6l1-1.6H14\"/>",
  "eye": "<path d=\"M1.4 8s2.3-4.2 6.6-4.2S14.6 8 14.6 8s-2.3 4.2-6.6 4.2S1.4 8 1.4 8Z\"/><circle cx=\"8\" cy=\"8\" r=\"1.9\"/>",
  "chev": "<path d=\"M4 6l4 4 4-4\"/>",
  "chevR": "<path d=\"M6 4l4 4-4 4\"/>",
  "more": "<circle cx=\"3.4\" cy=\"8\" r=\"1\"/><circle cx=\"8\" cy=\"8\" r=\"1\"/><circle cx=\"12.6\" cy=\"8\" r=\"1\"/>",
  "x": "<path d=\"M4 4l8 8M12 4l-8 8\"/>",
  "back": "<path d=\"M10 3.5 5.5 8l4.5 4.5\"/>",
  "arrow": "<path d=\"M2.5 8h10M9 4.5 12.5 8 9 11.5\"/>",
  "check": "<path d=\"M3.5 8.5l3 3 6-7\"/>",
  "fail": "<path d=\"M5 5l6 6M11 5l-6 6\"/>",
  "wait": "<circle cx=\"8\" cy=\"8\" r=\"5\"/><path d=\"M8 5.5V8l1.5 1.5\"/>",
  "minus": "<path d=\"M4.5 8h7\"/>",
  "upload": "<path d=\"M8 10.5V2.5M5 5l3-3 3 3\"/><path d=\"M2.5 9.8v3.7h11V9.8\"/>",
  "edit": "<path d=\"M2.5 10.7 2 13.5l2.8-.5 7.9-7.9-2.3-2.3z\"/><path d=\"M8.6 4.6 10.9 6.9\"/>",
  "stop": "<rect x=\"4\" y=\"4\" width=\"8\" height=\"8\" rx=\"1\"/>",
  "clock": "<circle cx=\"8\" cy=\"8\" r=\"5.4\"/><path d=\"M8 5v3.2l2 1.2\"/>",
  "file": "<path d=\"M4 1.8h5l3.2 3.2v9.2H4z\"/><path d=\"M9 1.8v3.2h3.2\"/>",
  "send": "<path d=\"M2 8h9M7.5 4.5 11 8l-3.5 3.5\"/>",
  "enter": "<path d=\"M12.5 3.5v4a2 2 0 0 1-2 2H3.5\"/><path d=\"M6.5 6.5l-3 3 3 3\"/>",
  "search": "<circle cx=\"7\" cy=\"7\" r=\"4.5\"/><path d=\"M10.5 10.5 14 14\"/>",
  "lock": "<rect x=\"3.5\" y=\"7\" width=\"9\" height=\"6.2\" rx=\"1.2\"/><path d=\"M5.5 7V5.3a2.5 2.5 0 0 1 5 0V7\"/>",
  "plus": "<path d=\"M8 3.5v9M3.5 8h9\"/>",
  "sun": "<circle cx=\"8\" cy=\"8\" r=\"3\"/><path d=\"M8 1.2v1.5M8 13.3v1.5M1.2 8h1.5M13.3 8h1.5M3.2 3.2l1 1M11.8 11.8l1 1M3.2 12.8l1-1M11.8 4.2l1-1\"/>",
  "moon": "<path d=\"M13.2 9.6A5.5 5.5 0 0 1 6.4 2.8a5.5 5.5 0 1 0 6.8 6.8z\"/>",
  "guide": "<circle cx=\"8\" cy=\"8\" r=\"6\"/><path d=\"M8 4.6v4.2M8 11.2v.2\"/>",
  "reset": "<path d=\"M3 8a5 5 0 1 1 1.5 3.6M3 11.5V8h3.4\"/>",
  "external": "<path d=\"M6 3.5h6.5V10M12.5 3.5 6.5 9.5M11 9v3.5H3.5V5H7\"/>",
  "quote": "<path d=\"M3 5.5h3v3H4.2c0 1.2.6 2 1.8 2.4M9.2 5.5h3v3H10.4c0 1.2.6 2 1.8 2.4\"/>",
  "close": "<path d=\"M4 4l8 8M12 4l-8 8\"/>",
  "mail": "<rect x=\"1.8\" y=\"3.4\" width=\"12.4\" height=\"9.2\" rx=\"1.6\"/><path d=\"M2.4 4.4 8 8.6l5.6-4.2\"/>",
  "clip": "<path d=\"M12.8 7.4 7.9 12.3a3 3 0 0 1-4.3-4.3l5.3-5.2a2 2 0 0 1 2.9 2.9L6.6 10.8a1 1 0 0 1-1.4-1.4l4.6-4.6\"/>",
  "chat": "<path d=\"M3.4 2.8h9.2a1.4 1.4 0 0 1 1.4 1.4v5.4a1.4 1.4 0 0 1-1.4 1.4H7.2L4.2 13.6V11h-.8A1.4 1.4 0 0 1 2 9.6V4.2a1.4 1.4 0 0 1 1.4-1.4z\"/>",
  "browser": "<rect x=\"1.8\" y=\"2.6\" width=\"12.4\" height=\"10.8\" rx=\"1.6\"/><path d=\"M1.8 5.8h12.4M4 4.2h.01M5.8 4.2h.01\"/>",
  "model": "<rect x=\"4\" y=\"4\" width=\"8\" height=\"8\" rx=\"1.4\"/><path d=\"M6.4 1.8V4M9.6 1.8V4M6.4 12v2.2M9.6 12v2.2M1.8 6.4H4M1.8 9.6H4M12 6.4h2.2M12 9.6h2.2\"/>",
  "key": "<circle cx=\"5.4\" cy=\"10.6\" r=\"2.8\"/><path d=\"M7.4 8.6 13.4 2.6M11.2 4.8l1.6 1.6M9.6 6.4l1.2 1.2\"/>",
  "plug": "<path d=\"M5.6 1.8v3M10.4 1.8v3M3.6 4.8h8.8v2.6a4.4 4.4 0 0 1-8.8 0zM8 11.8v2.4\"/>",
  "bolt": "<path d=\"M9.2 1.5 3.4 9h3.9L6.8 14.5 12.6 7H8.7z\"/>",
  "shield": "<path d=\"M8 1.8 13 3.6v4.2c0 3.1-2.1 5.3-5 6.4-2.9-1.1-5-3.3-5-6.4V3.6z\"/>",
  "play": "<path d=\"M5 3.4v9.2L12.4 8z\"/>",
  // Plan 033 Needs you: the bell in the top bar.
  "bell": "<path d=\"M3.6 11.4h8.8l-1-1.5V7a3.4 3.4 0 0 0-6.8 0v2.9zM6.5 13a1.5 1.5 0 0 0 3 0\"/>",
  "hub": "<circle cx=\"8\" cy=\"8\" r=\"1.9\"/><circle cx=\"3.4\" cy=\"3.4\" r=\"1.1\"/><circle cx=\"12.6\" cy=\"3.4\" r=\"1.1\"/><circle cx=\"3.4\" cy=\"12.6\" r=\"1.1\"/><circle cx=\"12.6\" cy=\"12.6\" r=\"1.1\"/><path d=\"M4.4 4.4 6.7 6.7M11.6 4.4 9.3 6.7M4.4 11.6 6.7 9.3M11.6 11.6 9.3 9.3\"/>",
  "workshop": "<path d=\"M2.2 12.2h11.6M3.5 12.2V4.4a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v7.8M5.2 6.4h5.6M5.2 8.5h3.2\"/>"
})

export function Icon({ name, size = 16, className = '', style }) {
  const d = ICON_PATHS[name]
  if (!d) return null
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}
      dangerouslySetInnerHTML={{ __html: d }} />
  )
}

// Hax's logo mark, drawn from the Blender mascot: one rounded black cube seen from the front-right, with the lit
// blue visor, the white eye and three status dots on its face. Flat enough to stay crisp at 16px, dimensional
// enough to sit beside the live WebGL Hax. Ids are unique per instance so marks can share a page safely.
export function Mark({ size = 22 }) {
  const uid = String(React.useId?.() ?? '').replace(/[^A-Za-z0-9_-]/g, '')
  const id = `hx-mark-${uid}`
  const ref = (name) => `url(#${id}-${name})`
  const clip = `${id}-clip`
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 256 256" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clip}>
          <path d="M 22.0 76.0 Q 22.0 54.0 37.6 38.4 L 38.4 37.6 Q 54.0 22.0 76.0 22.0 L 202.0 22.0 Q 224.0 22.0 224.0 44.0 L 224.0 166.0 Q 224.0 188.0 208.4 203.6 L 207.6 204.4 Q 192.0 220.0 170.0 220.0 L 44.0 220.0 Q 22.0 220.0 22.0 198.0 Z" />
        </clipPath>
        <linearGradient id={`${id}-top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4A5158" />
          <stop offset="1" stopColor="#20242A" />
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#111418" />
          <stop offset="1" stopColor="#050709" />
        </linearGradient>
        <linearGradient id={`${id}-face`} x1=".15" y1="0" x2=".85" y2="1">
          <stop offset="0" stopColor="#2A2E34" />
          <stop offset=".55" stopColor="#15181C" />
          <stop offset="1" stopColor="#0B0D10" />
        </linearGradient>
        <linearGradient id={`${id}-visor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6FD5FF" />
          <stop offset=".45" stopColor="#24A8F0" />
          <stop offset="1" stopColor="#0E82CC" />
        </linearGradient>
        <radialGradient id={`${id}-eye`} cx=".36" cy=".30" r=".8">
          <stop offset="0" stopColor="var(--mark-paper, #FFFFFF)" />
          <stop offset=".7" stopColor="#F1FAFF" />
          <stop offset="1" stopColor="#B8E2FA" />
        </radialGradient>
        <linearGradient id={`${id}-dot`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#555B62" />
          <stop offset="1" stopColor="#282C31" />
        </linearGradient>
      </defs>
      <g clipPath={ref('clip')}>
        <rect x="14" y="14" width="224" height="224" fill="#050709" />
        <path d="M 22 54 L 54 22 L 224 22 L 192 54 Z" fill={ref('top')} />
        <path d="M 192 54 L 224 22 L 224 188 L 192 220 Z" fill={ref('side')} />
        <rect x="22" y="54" width="170" height="166" rx="30" fill={ref('face')} />
        <path d="M 50 57 H 160" stroke="#E8F2FF" strokeWidth="2.4" strokeLinecap="round" opacity=".35" />
        <path d="M 195 68 V 190" stroke="#9BD9FF" strokeWidth="2" strokeLinecap="round" opacity=".22" />
      </g>
      <rect x="61" y="106" width="100" height="40" rx="20" fill="var(--mark-blue, #1C9CE5)" opacity=".18" />
      <rect x="64" y="111" width="94" height="30" rx="15" fill="#0D84C8" opacity=".55" />
      <rect x="67" y="113" width="88" height="26" rx="13" fill={ref('visor')} />
      <rect x="72" y="115.5" width="78" height="6" rx="3" fill="#D6F2FF" opacity=".35" />
      <circle cx="79" cy="126" r="11" fill={ref('eye')} stroke="#FFFFFF" strokeWidth=".7" />
      <circle cx="96" cy="157" r="6" fill={ref('dot')} />
      <circle cx="111" cy="157" r="6" fill={ref('dot')} />
      <circle cx="126" cy="157" r="6" fill={ref('dot')} />
    </svg>
  )
}

export default Icon
