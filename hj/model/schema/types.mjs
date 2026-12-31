// Plan 010 B4: the types of the applicant model (design.md sections 3 to 7, with the B3 changes in section 17).
// One object per file, `model/<type>/<slug>.json`, id `<type>/<slug>`. The same types for every person: a new fact
// goes into a field that exists, and a field that does not exist is a schema change, made here on purpose.
//
// Field kinds: 'text', 'number', 'bool', 'date' (YYYY, YYYY-MM or YYYY-MM-DD), 'list' (of text), 'path' (a model
// id), 'paths', 'object' (with `keys`), 'any'. Every field may also be null (unknown). `form` marks a field whose
// values default to usage form_only: it goes into a form field that asks for it, never into prose.

export const SCHEMA = 'hax.model/3'
export const SOURCE_SCHEMA = 'hax.model.sources/3'
export const STATUS = ['user_reported', 'document_reported', 'derived', 'unresolved', 'unknown']
/** Statuses whose values may go out at all (usage then says where). */
export const OUT_STATUS = ['user_reported', 'document_reported', 'derived']
export const USAGE = ['usable', 'qualify_if_used', 'form_only', 'confirm_first', 'history_only']
export const META_KEYS = ['source', 'status', 'usage', 'usage_note', 'basis', 'recorded_on', 'confirmed_on', 'run']
export const CHANGE_ACTIONS = ['added', 'corrected', 'confirmed', 'moved_to_history', 'usage_changed', 'schema_changed', 'renamed', 'merged']
export const SKILL_KINDS = ['language', 'framework', 'library', 'database', 'platform', 'tool', 'practice', 'domain']
/** Skill kinds lint looks for by name in a sentence. Practices and domains are ordinary words ("testing"). */
export const NAMED_KINDS = ['language', 'framework', 'library', 'database', 'platform', 'tool']
export const GAP_KINDS = ['capability_to_develop', 'information_missing', 'presentation_gap', 'role_mismatch']
export const SOURCE_KINDS = ['owner_said', 'document', 'repository', 'form', 'agent_check']
export const USED_BY = ['business', 'staff', 'public', 'clients', 'the_person', 'nobody_yet']
export const DETAIL_KEYS = ['key', 'text', 'skills', 'themes', 'numbers', 'used_by', 'in_production', 'measured']

const obj = (keys) => ({ kind: 'object', keys })
const LINKS = obj(['linkedin', 'github', 'website', 'repository', 'demo', 'package', 'docs'])

export const TYPES = {
  person: {
    fixed: ['identity', 'contact', 'right-to-work', 'availability', 'equality', 'background'],
    // person/<slug> has a field list per slug.
    bySlug: {
      identity: {
        full_name: 'text', given_name: 'text', middle_name: 'text', family_name: 'text', legal_name: 'text',
        preferred_name: 'text', prefix: 'text', pronouns: 'text', nationality: 'text', date_of_birth: 'date', age: 'number',
      },
      contact: {
        email: 'text', phone: obj(['number', 'country_code', 'type']),
        postal_address: obj(['line1', 'line2', 'city', 'postcode', 'country']),
        city: 'text', country: 'text', links: LINKS,
      },
      'right-to-work': {
        public_wording: 'text', valid_until: 'date', route: 'text', granted_on: 'date', sponsorship_now: 'bool',
        sponsorship_later: 'bool', uk_residence: 'text', uk_resident_since: 'date',
      },
      availability: {
        employment_status: obj(['current_employer', 'form_answer', 'since']), notice: 'text', earliest_start: 'text',
        planned_absences: 'any', interview_times: 'text', work_schedule: 'text',
      },
      equality: { gender: 'text', ethnic_origin: 'text', disability: 'text', religion: 'text', sexual_orientation: 'text' },
      background: { dbs: 'text', declarations: 'any', languages: 'list', commitments_to_other_employers: 'text', further_qualifications: 'any' },
    },
    form: {
      identity: ['middle_name', 'legal_name', 'prefix', 'pronouns', 'nationality', 'date_of_birth', 'age'],
      contact: ['phone', 'postal_address'],
      'right-to-work': ['route', 'granted_on', 'uk_residence', 'uk_resident_since'],
      equality: ['gender', 'ethnic_origin', 'disability', 'religion', 'sexual_orientation'],
      background: ['declarations', 'further_qualifications'],
    },
  },
  preference: {
    fixed: ['pay', 'location', 'contract', 'equality-answers', 'shifts'],
    bySlug: {
      pay: { currency: 'text', floor: 'number', target_min: 'number', target_max: 'number', on_forms: 'text', basis: 'text' },
      location: {
        home: 'text', places: 'list', commute_ok: 'list', office_days_ok: 'text', geographic_flexibility: 'text',
        training_locations: 'list', relocate_to: 'list',
      },
      contract: { type: 'text', on_forms: 'text', tie_ins: 'text' },
      // Plan 015: the shifts a hands-on role is weighed against (person rules 26 and 28). Each is a list of [start, end]
      // clock times, and held is the shift the person already works.
      shifts: { preferred: 'any', late: 'any', held: 'any' },
      'equality-answers': { set: 'any' },
    },
    form: { pay: ['currency', 'floor', 'target_min', 'target_max', 'basis'], contract: ['on_forms'] },
  },
  experience: {
    fields: {
      employer: 'text', nameable: 'bool', title: 'text', start: 'date', end: 'date', location: 'text',
      arrangement: 'text', employment_type: 'text', summary: 'text', aliases: 'list',
    },
    form: ['arrangement'],
  },
  education: {
    fields: {
      institution: 'text', qualification: 'text', subject: 'text', grade: 'text', start: 'date', end: 'date',
      status: 'text', location: 'text', on_forms: 'any', covered: 'list',
    },
    form: ['grade', 'on_forms'],
  },
  project: {
    fields: {
      name: 'text', nameable: 'bool', purpose: 'text', outcome_line: 'text', links: LINKS, state: 'text',
      start: 'date', end: 'date', aliases: 'list', related: 'paths',
    },
    form: [],
  },
  achievement: {
    fields: { of: 'path', title: 'text', summary: 'text', details: 'details', outcome: 'text' },
    form: [],
  },
  skill: { fields: { name: 'text', kind: 'text', aliases: 'list', themes: 'list', since: 'date', summary: 'text' }, form: [] },
  view: { fields: { topic: 'text', words: 'text', said_on: 'date' }, form: [] },
  // Plan 033 S5: a track the person is going for. Proposed tracks wait in campaign/tracks.json and join the model
  // only when the person agrees; state active or removed; agent names the DSH preset for its track agent.
  track: {
    fields: {
      name: 'text', aim: 'text', branches: 'list', profile: 'text', why: 'text', state: 'text', agent: 'text', order: 'number',
      agreed_on: 'date', removed_on: 'date',
      // Plan 037: a track is a researched career direction, not a single profile. profiles/keywords/sector_keywords route
      // jobs; how/sources/rules state how its agent works; priority orders the tracks the owner accepted.
      profiles: 'list', keywords: 'list', sector_keywords: 'list', how: 'text', sources: 'list', rules: 'list', priority: 'number',
    },
    form: [],
  },
  // Plan 021: about is the model path a gap is about. It may not exist yet: that is what makes the gap open.
  gap: { fields: { what: 'text', kind: 'text', themes: 'list', seen_in: 'list', about: 'modelpath' }, form: [] },
  source: { fields: { kind: 'text', date: 'date', where: 'text', summary: 'text' }, form: [] },
}

export const TYPE_NAMES = Object.keys(TYPES)

/** Fields that identify the person. Their values never appear in skills, docs or the bank (B3 break 8). */
export const PRIVATE = {
  'person/identity': ['middle_name', 'legal_name', 'nationality', 'date_of_birth', 'age'],
  'person/contact': ['phone', 'postal_address'],
  'person/right-to-work': ['uk_residence', 'uk_resident_since'],
  'person/equality': ['gender', 'ethnic_origin', 'disability', 'religion', 'sexual_orientation'],
}

/** The fields an object of this id may have, or null for an unknown type or slug. */
export function fieldsOf(id) {
  const [type, slug] = String(id).split('/')
  const t = TYPES[type]
  if (!t) return null
  if (t.bySlug) return t.bySlug[slug] ?? null
  return t.fields
}

/** The fields of this id whose values default to form_only. */
export function formFieldsOf(id) {
  const [type, slug] = String(id).split('/')
  const t = TYPES[type]
  if (!t) return []
  return (t.bySlug ? t.form?.[slug] : t.form) ?? []
}

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const ID = new RegExp(`^(${TYPE_NAMES.join('|')})/([a-z0-9]+(?:-[a-z0-9]+)*)$`)
/** A citation: an object, one of its fields (dots for nested keys), or one detail of an achievement. */
export const PATH = new RegExp(`^(${TYPE_NAMES.join('|')})/([a-z0-9]+(?:-[a-z0-9]+)*)(?:#([a-z0-9]+(?:-[a-z0-9]+)*)|\\.([a-z_][a-z0-9_]*(?:\\.[a-z0-9_]+)*))?$`)
export const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
export const DATE = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/
