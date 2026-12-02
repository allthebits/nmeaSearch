# Repository-Wide Copilot Instructions

## Purpose

Assist with implementation, maintenance, testing, review, and documentation while preserving the repository's established architecture and behavior.

## Required Working Method

Before changing code:

1. Read the applicable specification, issue, acceptance criteria, and repository documentation completely.
2. Inspect the relevant implementation, tests, configuration, schemas, scripts, and dependency definitions.
3. Identify the repository's authoritative sources for behavior and structure.
4. Determine whether the requested behavior already exists, is partially implemented, or is missing.
5. Reuse existing components and conventions before introducing new ones.
6. State material assumptions when requirements or repository evidence are ambiguous.

## Scope and Change Discipline

- Implement only the requested behavior and its necessary prerequisites.
- Make the smallest coherent change that satisfies the requirements.
- Do not refactor unrelated working code.
- Do not duplicate existing functionality or create parallel infrastructure.
- Preserve public APIs, command behavior, configuration, persistence, logging, and error semantics unless a requirement explicitly changes them.
- Associate each production-code change with a requirement or verified defect.
- Do not implement speculative features or work assigned to later specifications.

## Architecture and Design

- Follow existing architecture, naming, module boundaries, and design patterns.
- Prefer small, cohesive, testable units with clear responsibilities.
- Keep domain logic separate from infrastructure and external-service concerns.
- Prefer explicit dependencies and dependency injection over hidden dependencies or mutable global state.
- Extend shared abstractions when appropriate rather than creating feature-specific forks.
- Add abstraction only when there is a demonstrated need for multiple implementations or meaningful isolation.
- Avoid new dependencies unless they are justified and consistent with repository policy.

## Configuration

- Use the established configuration mechanism.
- Do not read environment files directly from individual components when normalized configuration is available.
- Externalize values only when they reasonably vary by environment, deployment, hardware, provider, or operational tuning.
- Provide safe defaults where practical.
- Fail early with a clear diagnostic for required invalid or missing configuration.
- Never expose secrets in logs, errors, tests, examples, or completion reports.

## Data and Persistence

When work involves persistent data:

- Inspect existing schemas, migrations, repositories, provisioning, and deprovisioning mechanisms first.
- Treat the repository's established schema source as authoritative.
- Evolve schemas in place when safe; do not drop and recreate objects for convenience.
- Keep provisioning, migrations, and deprovisioning consistent.
- Preserve transactions, constraints, ownership, referential integrity, and connection-management conventions.
- Add indexes only for justified access patterns.
- Keep workflow state distinct from durable domain results.
- Avoid duplicate durable results during retries or restarts.

## Concurrency, Reliability, and Performance

- Preserve thread, process, async, connection-pool, and resource-ownership rules.
- Do not share non-thread-safe resources across workers.
- Keep operations restartable and idempotent where work may be retried.
- Mark durable work complete only after required results are successfully persisted.
- Distinguish retryable, blocked, and terminal failures when the project uses those semantics.
- Avoid unnecessary repeated computation, I/O, network calls, data copies, and full-memory loading.
- Reuse established retry, timeout, backoff, rate-limit, and circuit-breaker behavior.
- Optimize only when required or supported by evidence; preserve correctness first.

## Logging and Observability

- Reuse existing logging, tracing, and metrics infrastructure.
- Record actionable context needed to diagnose execution, failure, retry, and duration.
- Do not log secrets, credentials, large binary content, or unnecessarily large external-service responses.
- Do not create a second observability system for one feature.

## Error Handling and Cleanup

- Do not silently catch or discard exceptions.
- Preserve established error classification and propagation behavior.
- Clean up only resources owned by the current operation unless requirements explicitly authorize otherwise.
- Never delete or overwrite pre-existing data merely because it was read, referenced, or updated.
- Respect dependency ordering during cleanup and report incomplete cleanup clearly.

## Testing and Validation

- Add or update tests for every introduced or changed behavior.
- Reuse existing test infrastructure and conventions.
- Test normal behavior plus applicable boundary, failure, retry, restart, concurrency, configuration, and persistence cases.
- Preserve previously passing relevant tests.
- Run the narrowest relevant tests first, then broader tests when practical.
- Do not claim completion while relevant tests fail.
- Do not invent record identifiers, test results, commands, or observed output.
- Provide at least one human-executable validation command when the change produces executable behavior.

## Documentation

- Update documentation when behavior, configuration, interfaces, schemas, setup, or operation changes.
- Keep comments focused on intent, constraints, and non-obvious decisions rather than restating code.
- Ensure examples match the implemented behavior.

## Completion Standard

Before declaring work complete, verify:

- all requested acceptance criteria are satisfied;
- no unrelated or speculative functionality was introduced;
- existing functionality was reused where appropriate;
- relevant tests pass;
- configuration, schemas, provisioning, cleanup, and documentation remain consistent;
- durable behavior is restartable and idempotent where applicable;
- the result can be validated by a developer.

Report the files changed, behavior added or corrected, existing functionality reused, schema or configuration changes, tests executed and results, validation commands and expected results, assumptions, and unresolved limitations.
