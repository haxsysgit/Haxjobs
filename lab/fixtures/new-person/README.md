# The new-person fixture

This is Sam Okafor, a fictional person written for tests and scenarios. Nothing here is a real
person's data: no real contact details, no real employer history.

`makeNewPerson({ home })` in `../make.mjs` makes a person folder from this CV with `hj init` and one
`hj document add`, so the folder is at onboarding state `reading` with one document. The CV is the
only material the fixture person has.

Sam is chosen to exercise the route the owner described: a computer science graduate with retail
work and a student project, looking for IT support or a junior software role first.

The maker refuses any home under the live home (`~/.haxjobs`). Fixtures go under the system temp
folder or `~/.haxjobs-dev/`.
