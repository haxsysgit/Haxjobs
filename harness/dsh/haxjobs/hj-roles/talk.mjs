// Plan 047 step 2: the tools Hax and the agents talk with. They live in the app, not in the shared hj server,
// because only the app knows which agent is calling, so a message is always signed by the agent that sent it.
import { handOver, noteFor, takeJob, tell } from '../../../../hj/lib/teamtalk.mjs'

const said = { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: value.said }] }
const to = { type: 'string', description: 'Who it is for: "hax", or an agent\'s id or name.' }
const job = { type: 'string', description: 'The job\'s id, such as 2026-12-20-northgate-engineer.' }

export function teamTools(root, who) {
  const tool = (name, title, description, properties, required, run) => ({
    name, description, output: said,
    parameters: { type: 'object', properties, required, additionalProperties: false },
    async execute(args, exec) {
      const { agent, helper } = who(exec?.agent?.session)
      if (helper) throw new Error('a helper does not speak for the team. Put it in your report, and the agent that started you will pass it on.')
      const out = run({ ...args, by: agent })
      return { ok: true, said: out.said, to: out.to ?? null, job: out.job ?? null, id: out.entry?.id ?? null }
    },
    presentCall: (args) => ({ card: 'generic', title, kind: 'other', rawInput: args }),
  })
  return [
    tool('team_message', 'Message the team',
      'Send one message to Hax or another agent. They are woken to read it, so send it when you need something, have found something they need, or have an answer. Do not send thanks or a plain acknowledgement. It is kept in the team record, and Hax sees every message. It never goes to anyone outside the app.',
      { to, text: { type: 'string', description: 'Short and complete: what you need or found, and why. They have not seen your chat.' }, about: { ...job, description: `${job.description} Leave out when it is not about one job.` }, reply_to: { type: 'string', description: 'The id of the message you are answering.' } },
      ['to', 'text'], (a) => tell(root, a)),
    tool('team_handover', 'Hand a job over',
      'Hand a whole job to another agent. From Hax the job moves at once and the agent starts on it. From an agent it is an offer of one of its own jobs, and it moves when the other agent takes it.',
      { to, job, text: { type: 'string', description: 'Why it suits them, what has been done and what comes next.' } },
      ['to', 'job', 'text'], (a) => handOver(root, a)),
    tool('team_take', 'Take a job',
      'Take a job another agent has offered you. If it does not suit you, say why with team_message instead. Hax can take any job back.',
      { job }, ['job'], (a) => takeJob(root, a)),
    tool('team_note', 'Leave an agent a note',
      'Hax only. Leave an agent a note on how to work from now on, or until a day: what to put first, what to leave alone, what the person said. It follows the note from its next step and the person can read it on Team. A later note wins over an earlier one. For one piece of work send team_message instead.',
      { to, text: { type: 'string', description: 'What to do differently, and why, in one or two plain sentences.' }, until: { type: 'string', description: 'The last day it counts, as YYYY-MM-DD. Leave out when it is for good.' } },
      ['to', 'text'], (a) => noteFor(root, a)),
  ]
}
