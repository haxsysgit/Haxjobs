# Security

HaxJobs handles job-search data, mail, documents and credentials. We take security and privacy reports seriously.

## Reporting

Do not open a public issue for a vulnerability, a data exposure or a leaked secret. Use GitHub's private vulnerability
reporting on this repository (Security -> Report a vulnerability) so the maintainer can respond privately.

Include what you found, how to reproduce it and any affected version or commit. Do not include real personal data,
credentials or third-party data in the report; use synthetic or redacted examples.

## Scope

In scope: the application code, CLI and MCP tools, browser extension and helper, DSH bundles, local data boundary,
approval boundary, secret handling and CI configuration in this repository.

Out of scope: the maintainer's private campaign data and private operating environment, third-party sites and services,
and social engineering.

## Data boundary

- Public tests and fixtures are synthetic. Real campaign data does not belong in this repository.
- Secrets belong in the app's home folder outside person folders, git and logs.
- Never probe or access another person's data or running session.
