# Retired (Plan 018.5, 12 December 2026)

This package was HaxJobs' own copy of DSH's `dsh-base` bundle, made in Plan 018 on 8 December so the app could list the
engine plugins it runs. Both profiles now name the shipped `@deepseek-ai/dsh-base` instead.

Why it was retired: the copy held no HaxJobs decision. Its whole content was the shipped list as it stood at
0.2.2-rc.5, and the 2.0.25 upgrade found it 11 rows behind (3 rows whose packages no longer exist, 1 renamed package,
7 new rows), which stopped the app from booting at all. The app's real list of what it runs is the cut list in
`harness/dsh/haxjobs-web`, so one fork remains, not two, and nothing has to be re-copied at the next release.

`cordis.patch.yml` is left as it stood, as the record of what the app ran until 12 December. Nothing loads it: it is
not in either profile's `dsh.profile.bundles`. The folder is kept until the owner says delete it.
