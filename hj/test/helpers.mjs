// Shared setup for the hj tests (Plan 007 slice 3). The tools read a person manifest at the
// campaign root, so a throwaway campaign folder needs one. This helper makes the smallest
// complete one: the manifest, the model it names, and an empty timeline.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const TEST_MODEL = 'Test_Person_Applicant_Model.json'

export const testManifest = ({ campaignId = 'c1', stem = 'Test_Person', fullName = 'Test Person' } = {}) => ({
  schema: 'hax.person/1',
  person: { id: 'test', full_name: fullName, file_stem: stem },
  campaign: { id: campaignId },
  paths: {
    applicant_model: TEST_MODEL,
    model_sources: 'model',
    answer_bank: 'Test_Person_Answer_Bank.json',
    targeting: 'campaign/targeting.md',
    decisions: 'campaign/surfaces/DECISIONS.md',
    person_rules: 'campaign/person-rules.md',
    owner_actions: 'campaign/owner-actions.md',
    policy: 'campaign/surfaces/policy.json',
    cv_dir: 'campaign/cv',
    cv_style: 'campaign/cv/cv-style.html',
    applications: 'campaign/applications',
    timeline: 'campaign/timeline.jsonl',
    watch_inbox: 'campaign/watch/inbox',
  },
})

/**
 * Writes a manifest, its model file and an empty timeline into `root`.
 * Returns the manifest, so a test can ask for the paths it just made.
 */
export function writePerson(root, { revision = 18, ...rest } = {}) {
  const manifest = testManifest(rest)
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, 'hax.person.json'), JSON.stringify(manifest, null, 2))
  writeFileSync(join(root, manifest.paths.applicant_model), JSON.stringify({ schema: 'hax.model/3', revision, themes: [], objects: {}, changes: [] }))
  mkdirSync(join(root, 'campaign', 'surfaces'), { recursive: true })
  writeFileSync(join(root, manifest.paths.timeline), '')
  writeFileSync(join(root, manifest.paths.policy), JSON.stringify({ person: manifest.person.full_name, retired_emails: [], never_reintroduce: [] }, null, 2) + '\n')
  writeFileSync(join(root, 'campaign', 'settings.json'), JSON.stringify({
    schema: 'hax.settings/1',
    place: { time_zone: 'Europe/London', country: 'United Kingdom', currency: 'GBP' },
    waiting: { reply_days: 14 },
    watch: { checks_per_look: 3 },
  }, null, 2) + '\n')
  return manifest
}


/** The owner's current automation choices, for tests that reproduce the live pack's 72h bin, rule 29 and voice rules. */
export const OWNER_AUTOMATION = Object.freeze({
  schema: 'hax.automation/1',
  overdue_bin: true,
  rule29: {
    enabled: true,
    titles: ['ai data collector', 'data collector', 'data annotator', 'data annotation', 'annotation specialist', 'data labeller', 'data labeler', 'data labelling', 'data labeling', 'ai trainer', 'robot operator', 'teleoperator'],
    employers: ['outlier', 'scale ai', 'dataannotation', 'micro1', 'mercor', 'alignerr', 'remotasks', 'toloka', 'appen', 'telus international', 'clickworker', 'lilt'],
  },
  voice: { enabled: true, cover_shape: true, timing: true, colon_list: true, contrast: true, windup: true, age_degree: true, right_to_work_section: true },
})

export function writeAutomation(root, doc = OWNER_AUTOMATION, name = 'automation.json') {
  mkdirSync(join(root, 'campaign', 'surfaces'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'surfaces', name), JSON.stringify(doc, null, 2) + '\n')
}
