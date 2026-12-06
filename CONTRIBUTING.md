# Engineering workflow

Use focused branches and pull requests after initial bootstrap. Describe scope, tests, migration impact and security implications. Never commit secrets or real learner data. Do not change approved branding or product scope without review.

Changes should include tests and documentation. Use shared tokens, locale dictionaries and API contracts. Keep browser-only code separate from portable domain logic.

Before merging: required checks green, no critical vulnerabilities, review authorization and accessibility, and document rollback steps for risky changes.
