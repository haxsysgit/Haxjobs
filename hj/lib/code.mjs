// The checkout's own root: where the code, the model schema, the skills and the shared site registry are
// (Plan 021). A person's data is never here; it lives in the app's home folder.
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const CODE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
