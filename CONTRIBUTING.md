# Contributing

MindDrop has a local-first, Hebrew-first user experience and a native Android alarm runtime. Proposals and reported bugs are welcome via GitHub. No project reuse license has been selected; discuss external contributions and applicable permission with the maintainer before submitting substantial code.

## Workflow

1. Read the [architecture](docs/architecture.md) and [developer guide](docs/development.md).
2. Report the user-visible problem, desired behavior and smallest reproducible example.
3. Keep a change focused. Include tests for parser behavior, task state/account scope, reminder lifecycle or mobile layout as appropriate.
4. Run the checks in the [README](README.md#testing) and describe what was tested on a real device versus a mocked bridge.
5. Document any trade-offs, especially timing, privacy, compatibility and migration impact.

## Critical invariants

- Never save a conversational draft before explicit confirmation.
- Never use model output as authority to invoke an OS action or fabricate task counts.
- A category move or deletion must not delete tasks or reschedule unchanged alarms.
- Preserve account scope, stable task ID and deletion tombstone behavior.
- Keep active alarm controls reachable; retain bounded audio and quiet mode.
- Do not insert real user information, backend secrets, private signing keys or personal screenshots into issues, tests or Git.
- Prefer logical code changes with clear commit messages; keep signing material outside the repository.

## Reviews

Include a summary, verification commands and known limitations. New OS permissions, database changes and release signing need extra review. For a suspected vulnerability, use [private reporting](SECURITY.md) rather than a public issue.
