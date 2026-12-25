// Plan 047 (owner, 23 December): each agent has a face of its own, and a short plain name the person sees.
// The name (`team_name`) is Hax's to choose, from the role, when it proposes the agent; agents.mjs saves it with
// the agent. Nothing here makes a name up: an agent without one is shown by what it looks after. The `id` and
// `name` are what the team uses inside. The person can change the alias, and every screen reads the saved one.
//
// `look` picks what the agent's bot wears and `tone` its colour. The colour is how you tell agents apart: it is given
// when the agent is suggested, saved on it, and only read after that. Blue is Hax's and no agent may have it. Hax may
// choose both; anything it leaves out is filled in from the kind of work, once, at that point.

export const TONES = Object.freeze(['violet', 'teal', 'coral', 'gold', 'rose', 'moss', 'slate'])

/** What each colour is called to the person and to Hax. */
export const COLOUR_NAMES = Object.freeze({ violet: 'purple', teal: 'teal', coral: 'orange', gold: 'yellow', rose: 'pink', moss: 'green', slate: 'grey' })

const KINDS = [
  { look: 'code', tone: 'violet', words: /\b(software|developer|programm\w*|full.?stack|back.?end|front.?end|web dev\w*|devops|ai|machine learning|robot\w*)\b/i },
  { look: 'data', tone: 'teal', words: /\b(data|analys\w+|statistic\w*|insight\w*|research\w*)\b/i },
  { look: 'office', tone: 'teal', words: /\b(office|it|admin\w*|support|service desk|help ?desk|reception\w*|secretar\w*|clerical)\b/i },
  { look: 'public', tone: 'gold', words: /\b(public sector|council|civil service|government|graduate|apprentic\w*|schemes?)\b/i },
  { look: 'hands', tone: 'coral', words: /\b(hands.?on|trades?|construction|build\w*|labour\w*|plumb\w*|electric\w*|carpent\w*|maintenance|manual|factory|production|mechanic\w*)\b/i },
  { look: 'clean', tone: 'teal', words: /\b(clean\w*|facilit\w*|housekeep\w*|janitor\w*|caretak\w*|soft fm)\b/i },
  { look: 'care', tone: 'rose', words: /\b(care|carer|nurs\w*|health\w*|medical|clinical|social work\w*|pharmac\w*)\b/i },
  { look: 'teach', tone: 'gold', words: /\b(teach\w*|school\w*|educat\w*|tutor\w*|nursery|childcare|lectur\w*)\b/i },
  { look: 'money', tone: 'moss', words: /\b(financ\w*|account\w*|bank\w*|payroll|audit\w*|insurance|bookkeep\w*)\b/i },
  { look: 'sell', tone: 'coral', words: /\b(sales|marketing|account manag\w*|business development|advertis\w*|social media)\b/i },
  { look: 'design', tone: 'rose', words: /\b(design\w*|ux|ui|creative|illustrat\w*|art\w*|photograph\w*|film|video|music)\b/i },
  { look: 'food', tone: 'gold', words: /\b(kitchen|cater\w*|chef|cook\w*|restaurant\w*|hospitality|barista|bar staff|waiter|waitress|hotel\w*|front of house)\b/i },
  { look: 'shop', tone: 'rose', words: /\b(retail|shop\w*|store|merchandis\w*|supermarket)\b/i },
  { look: 'move', tone: 'moss', words: /\b(warehouse|logistic\w*|driv\w+|deliver\w*|courier|removals|transport|fork ?lift|stock)\b/i },
  { look: 'guard', tone: 'slate', words: /\b(security|guard\w*|police|fire service|warden|steward\w*)\b/i },
  { look: 'people', tone: 'violet', words: /\b(customer\w*|call cent\w*|hr|human resources|recruit\w*|people)\b/i },
  { look: 'science', tone: 'teal', words: /\b(scien\w*|lab|laborator\w*|biolog\w*|chemi\w*|physic\w*|engineer\w*)\b/i },
  { look: 'write', tone: 'gold', words: /\b(writ\w+|edit\w*|journalis\w*|publish\w*|copy\w*|translat\w*|legal|law|solicitor\w*|paralegal)\b/i },
  { look: 'night', tone: 'violet', words: /\b(night\w*|evening\w*|weekend\w*|part.?time)\b/i },
]
const ANY = { look: 'scout', tone: 'slate' }

/** The kind of work an agent does: what its name says comes before what its area lists, and an earlier word wins. */
function kindOf(agent) {
  for (const text of [agent?.name, agent?.area, agent?.purpose]) {
    let best = null
    for (const kind of KINDS) {
      const at = String(text ?? '').search(kind.words)
      if (at >= 0 && (!best || at < best.at)) best = { kind, at }
    }
    if (best) return best.kind
  }
  return ANY
}

/** The bot faces there are. */
export const FACES = Object.freeze([...KINDS.map((k) => k.look), ANY.look])

/**
 * The face and colour a new agent gets: what was chosen for it, or else what fits its kind of work. The colour is one
 * nobody on the team has, for as long as there is one left.
 */
export function faceFor(agent, others = []) {
  const kind = kindOf(agent), taken = new Set(others.filter((a) => a.state !== 'removed').map((a) => a.tone))
  const free = [agent?.tone, kind.tone, ...TONES].find((t) => TONES.includes(t) && !taken.has(t))
  return { look: FACES.includes(agent?.look) ? agent.look : kind.look, tone: free ?? (TONES.includes(agent?.tone) ? agent.tone : kind.tone) }
}

/** What the person sees each agent called, with its bot and colour, by id: exactly what was saved. */
export function agentLooks(agents = []) {
  const looks = new Map()
  for (const agent of Array.isArray(agents) ? agents : []) {
    if (!agent?.id) continue
    const team_name = String(agent.team_name ?? '').trim() || agent.name || agent.id
    looks.set(agent.id, { team_name, look: FACES.includes(agent.look) ? agent.look : ANY.look, tone: TONES.includes(agent.tone) ? agent.tone : ANY.tone, hello: `${team_name} here. What should I look at first?` })
  }
  return looks
}

/** The same agents, each with its shown name, bot and colour on it. `alias` is what was saved, empty when nothing was. */
export function withLooks(agents = []) {
  const looks = agentLooks(agents)
  return agents.map((a) => ({ ...a, alias: String(a.team_name ?? '').trim(), ...looks.get(a.id) }))
}
