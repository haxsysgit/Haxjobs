import type { InboxState } from '@deepseek-ai/dsh-agent'

type Queue = InboxState['next-turn']
const seen = new WeakMap<Queue, Queue>()

/** Plan 047: the person's own waiting messages. A teammate's wait in the same queue but are not theirs to edit, delete or
 * send. The same input gives the same array, so readers can compare by identity. */
export function personQueue(rows: Queue): Queue {
  let mine = seen.get(rows)
  if (mine === undefined) {
    mine = rows.some(({ source }) => (source.kind as string) === 'haxjobs-team')
      ? rows.filter(({ source }) => (source.kind as string) !== 'haxjobs-team')
      : rows
    seen.set(rows, mine)
  }
  return mine
}
