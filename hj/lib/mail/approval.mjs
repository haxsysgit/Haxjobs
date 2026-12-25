// Plan 041 S4: the one place that turns a Gmail tool call into the exact payload and words for a mail_action approval.
// Both the MCP preflight and the mail tool's own gate build the payload here, so the request, the card and the consumed
// grant describe the same messages, labels, draft or notice. Nothing is sent by Gmail tools: no send or reply exists.
const str = (v) => (v === undefined || v === null ? '' : String(v))
const list = (v) => (Array.isArray(v) ? v.map(str) : v === undefined || v === null || v === '' ? [] : [str(v)])

export function mailActionPayload(tool, input = {}) {
  const a = input && typeof input === 'object' ? input : {}
  const account = a.account ?? null
  switch (tool) {
    case 'mail_search': return { tool, action: 'Search mail', q: str(a.q), account, undo: null }
    case 'mail_thread': return { tool, action: 'Read a thread', thread_id: str(a.thread_id), account, undo: null }
    case 'mail_message': return { tool, action: 'Read a message', message_id: str(a.message_id), account, undo: null }
    case 'mail_attachment': return { tool, action: 'Save an attachment', message_id: str(a.message_id), attachment_id: a.attachment_id ?? null, filename: a.filename ?? null, index: a.index ?? null, account, undo: 'Saved into your documents folder; delete the copy to undo.' }
    case 'mail_labels': return { tool, action: 'List labels', account, undo: null }
    case 'mail_label_create': return { tool, action: 'Create a label', name: str(a.name), account, undo: 'Remove the label in Gmail to undo.' }
    case 'mail_file': {
      const archive = a.archive === true
      const add = list(a.add_labels), remove = list(a.remove_labels)
      const bits = []
      if (add.length) bits.push(`add ${add.join(', ')}`)
      if (remove.length) bits.push(`remove ${remove.join(', ')}`)
      if (archive) bits.push('archive')
      return {
        tool, action: 'File mail', thread_id: a.thread_id ?? null, message_id: a.message_id ?? null,
        add_labels: add, remove_labels: remove, archive, account,
        messages: [a.thread_id && `thread ${a.thread_id}`, a.message_id && `message ${a.message_id}`].filter(Boolean).join(', ') || null,
        summary_line: bits.join('; ') || 'no change',
        undo: archive ? 'Archived from the inbox; move it back to the inbox to undo.' : (add.length || remove.length ? 'Labels changed; the app can put the labels back.' : 'No change was asked for.'),
      }
    }
    case 'mail_draft': {
      const to = list(a.to), cc = list(a.cc)
      return {
        tool, action: 'Write a draft', thread_id: a.thread_id ?? null, reply_to_message_id: a.reply_to_message_id ?? null,
        to, cc, subject: str(a.subject), text: str(a.body), account,
        undo: 'The draft stays in Gmail for you to send yourself; delete it in Gmail to undo.',
      }
    }
    case 'mail_notify': return { tool, action: 'Email me a notice', kind: str(a.kind), account, undo: 'The notice goes to your own address; it cannot be recalled.' }
    case 'mail_live': return { tool, action: 'Read new mail', model: str(a.model), undo: 'New matches are written to your jobs; sorting them can be re-run.' }
    case 'mail_review': return { tool, action: 'Sort mail', all: a.all === true, undo: 'Sorting can be re-run.' }
    case 'mail_decide': return { tool, action: 'Record a mail decision', id: str(a.id), kind: str(a.kind), app_id: a.app_id ?? null, by: str(a.by ?? 'agent'), undo: 'Record a different decision against the same message.' }
    case 'mail_propose': return { tool, action: 'Propose mail sorting', model: str(a.model), undo: 'Proposals write nothing until mail_apply.' }
    case 'mail_apply': return { tool, action: 'Apply mail sorting', file: str(a.file), only: Array.isArray(a.only) ? a.only : null, undo: 'The proposals are recorded in your timeline; correct them with a new decision.' }
    default: return { tool, action: tool, account }
  }
}

/** One-line summary for the card and the ledger. */
export function mailActionSummary(tool, payload = {}) {
  const action = payload.action || tool
  if (tool === 'mail_draft') return `Write a Gmail draft${payload.subject ? `: ${String(payload.subject).slice(0, 80)}` : ''}`
  if (tool === 'mail_file') return `File mail: ${payload.summary_line || 'change labels'}`
  if (tool === 'mail_notify') return `Email a HaxJobs notice (${payload.kind || 'notice'})`
  if (tool === 'mail_label_create') return `Create a Gmail label: ${payload.name || ''}`
  if (tool === 'mail_attachment') return `Save a Gmail attachment`
  return `${action}${payload.q ? `: ${String(payload.q).slice(0, 80)}` : ''}`
}
