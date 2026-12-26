// Plan 053b slice 4: what HaxJobs is made of, which file or package holds each part, and which row of the
// what-Hax-may-change table it falls under. Pure: the caller supplies surfaces, the authority table and live states.
export const SCHEMA = 'haxjobs.creator-authority/1'

/** The file or package that holds a surface part. Local paths are files; @ names are installed packages. */
export function heldIn(name) {
  if (typeof name !== 'string' || !name) return null
  return { file: name, file_kind: name.startsWith('@') ? 'package' : 'file' }
}

/**
 * Every part in surfaces.json with its file and authority row. A part with no row in the table is an error,
 * as is a row that names a row that is not in the table or a part that does not say what holds it.
 */
export function selfParts({ surfaces, authority, states = {} } = {}) {
  if (authority?.schema !== SCHEMA) throw new Error('the what-Hax-may-change table is not a ' + SCHEMA + ' file')
  if (!Array.isArray(surfaces?.rows) || !surfaces.rows.length) throw new Error('the list of parts is empty')
  const rows = new Map((authority.rows ?? []).map((row) => [row.id, row]))
  const mapped = authority.parts ?? {}
  const problems = []
  const parts = surfaces.rows.map((part) => {
    const rowId = mapped[part.id]
    const row = rowId ? rows.get(rowId) : null
    if (!rowId) problems.push(`no row in the table for part ${part.id}`)
    else if (!row) problems.push(`part ${part.id} names row ${rowId}, which is not in the table`)
    const where = heldIn(part.name)
    if (!where) problems.push(`part ${part.id} does not say which file holds it`)
    return {
      id: part.id,
      name: part.label ?? part.id,
      kind: part.kind ?? null,
      ...(where ?? {}),
      authority: rowId ?? null,
      authority_title: row?.title ?? null,
      who_decides: row?.who ?? null,
      state: states[part.id] ?? 'unknown',
    }
  })
  if (problems.length) throw new Error(problems.join('; '))
  const known = new Set(surfaces.rows.map((part) => part.id))
  const extra = Object.keys(mapped).filter((id) => !known.has(id))
  if (extra.length) throw new Error(`the table names parts that are not in the list of parts: ${extra.join(', ')}`)
  return {
    schema: SCHEMA,
    rows: authority.rows ?? [],
    parts,
    note: 'Reads only. This says what each part is and what Hax may do with it; haxjobs_parts says how it is doing, and cordis_inspect shows what DSH loaded for it.',
  }
}
