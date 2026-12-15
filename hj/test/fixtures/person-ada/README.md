# Ada Example fixture

A made-up second person for Plan 007 slice 3, so the `hj` tools can be tested with no file
from the live campaign present. Nothing here is about a real job seeker.

- `hax.person.json` names the person (Ada Example, file stem `Ada_Example`, campaign `t1`)
  and every path the tools use.
- `Ada_Example_Applicant_Model.json` is built from `model/test/fixtures/ada/` (typed objects, Plan 010); it
  has usable values, form-only ones and one unresolved one.
- `Ada_Example_Answer_Bank.json` has questions answered from model paths and one the owner answers.
- `campaign/timeline.jsonl` is empty; the tests append to a throwaway copy, never to this file.
- `campaign/person-rules.md` is the standing-decisions file the manifest names
  (`paths.person_rules`); it is a stub, because the tools in this slice do not read it yet.
- `campaign/applications/2027-01-05-example-ai-engineer/` holds a CV and answers.
- `campaign/bin/lint.mjs` is a stand-in linter with the real one's interface. The live linter
  is engine code and stays out of the manifest, so a pack can never switch lint off.

There is no `targeting.md`, `DECISIONS.md` or `policy.json` here on purpose: the tools in this
slice do not read them, so the fixture holds exactly what it needs.
