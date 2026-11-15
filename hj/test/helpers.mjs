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
  writeFileSync(join(root, manifest.paths.applicant_model), JSON.stringify({ schema: 'hax.model/2', revision, themes: [], objects: {}, changes: [] }))
  mkdirSync(join(root, 'campaign'), { recursive: true })
  writeFileSync(join(root, manifest.paths.timeline), '')
  return manifest
}
