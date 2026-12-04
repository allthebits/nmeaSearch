# Agentic Software Development Checklist

Use this checklist for every implementation, defect correction, refactor, migration, or other repository change. Apply only the sections relevant to the task, but never skip discovery, scope control, testing, or completion verification.

## 1. Understand the Assignment

- [ ] Read the complete request, specification, acceptance criteria, and referenced documentation.
- [ ] Identify the required outcomes, constraints, exclusions, and dependencies.
- [ ] Separate explicit requirements from assumptions and optional improvements.
- [ ] Resolve material ambiguity from repository evidence or document the assumption.
- [ ] Do not begin implementation until the task boundaries are understood.

## 2. Inspect Before Changing

- [ ] Read repository-wide and applicable path-specific instructions.
- [ ] Inspect relevant production code before proposing replacement code.
- [ ] Inspect relevant tests to understand verified behavior.
- [ ] Inspect applicable configuration, schemas, migrations, scripts, APIs, and documentation.
- [ ] Identify authoritative sources for behavior and data structure.
- [ ] Identify existing utilities, abstractions, and infrastructure that can be reused.

## 3. Classify Each Requirement

For each requirement, determine whether behavior is:

- [ ] already satisfied and should be preserved;
- [ ] present but requires integration;
- [ ] incomplete and requires a minimal extension;
- [ ] incorrect and requires correction; or
- [ ] missing and requires a new implementation.

- [ ] Link every production-code change to an explicit requirement or verified defect.
- [ ] If no requirement or defect justifies a change, do not make it.

## 4. Control Scope and Minimize Change

- [ ] Implement only the current assignment and necessary prerequisites.
- [ ] Make the smallest coherent change that satisfies the requirements.
- [ ] Preserve established public behavior unless change is explicitly required.
- [ ] Do not refactor unrelated working code.
- [ ] Do not create duplicate or parallel implementations.
- [ ] Do not implement speculative future requirements.
- [ ] Prefer extending shared functionality over creating feature-specific forks.

## 5. Preserve Architecture and Quality

- [ ] Follow existing architecture, naming, module boundaries, and conventions.
- [ ] Keep responsibilities cohesive and dependencies explicit.
- [ ] Prefer reusable, testable units over large coupled implementations.
- [ ] Avoid mutable global state and hidden dependencies.
- [ ] Keep domain behavior separate from persistence and external-service concerns.
- [ ] Justify any new abstraction or dependency.
- [ ] Maintain backward compatibility unless requirements state otherwise.

## 6. Configuration

- [ ] Inspect and reuse the established configuration mechanism.
- [ ] Reuse existing settings when they already represent the required behavior.
- [ ] Externalize only values that reasonably vary operationally.
- [ ] Keep ordinary implementation constants internal.
- [ ] Provide safe defaults where practical.
- [ ] Validate configuration and fail early with actionable diagnostics.
- [ ] Add tests for new parsing, defaults, validation, and failure behavior.
- [ ] Ensure secrets never appear in logs, tests, examples, or reports.

## 7. Data and Persistence

If persistent data is involved:

- [ ] Inspect current schema, migrations, repositories, and lifecycle tooling.
- [ ] Use the established schema-management mechanism.
- [ ] Change schema only when required behavior cannot use the existing schema.
- [ ] Keep migrations, provisioning, and deprovisioning consistent.
- [ ] Preserve existing data through safe in-place evolution.
- [ ] Preserve constraints, ownership, transactions, and referential integrity.
- [ ] Add indexes only for demonstrated access patterns.
- [ ] Avoid definitions duplicated across schema and application code.
- [ ] Keep workflow state separate from durable domain results.

## 8. Reliability, Restartability, and Idempotency

- [ ] Reuse existing workflow-state and retry mechanisms.
- [ ] Mark work complete only after required durable results are stored.
- [ ] Prevent duplicate results during retry or restart.
- [ ] Skip previously completed durable work when appropriate.
- [ ] Continue incomplete or retryable work safely.
- [ ] Distinguish retryable, blocked, and terminal failures when applicable.
- [ ] Avoid repeating expensive completed operations unnecessarily.

## 9. Concurrency and Resource Safety

If work can execute concurrently:

- [ ] Follow existing thread, process, async, and connection-pool conventions.
- [ ] Do not share non-thread-safe resources between workers.
- [ ] Define ownership and lifecycle of connections, files, temporary artifacts, and external clients.
- [ ] Make shared state and cleanup registration thread-safe.
- [ ] Stop resource creation before final cleanup begins.
- [ ] Test relevant race, contention, cancellation, and shutdown behavior.

## 10. External Services and Providers

If external services, models, or APIs are involved:

- [ ] Reuse established clients, providers, request management, and response validation.
- [ ] Reuse timeout, retry, backoff, rate-limit, and circuit-breaker behavior.
- [ ] Respect existing concurrency and resource limits.
- [ ] Record calls through established metrics and observability mechanisms.
- [ ] Avoid creating a dedicated client when the shared provider architecture can be extended.
- [ ] Handle service-wide failures without producing repeated identical work-item failures.

## 11. Performance

- [ ] Preserve correctness before optimizing.
- [ ] Avoid unnecessary copies, repeated computation, duplicate inference, and redundant I/O.
- [ ] Process large inputs incrementally rather than loading them entirely into memory.
- [ ] Batch database or network operations where justified.
- [ ] Reuse cached or persisted results when they remain authoritative.
- [ ] Do not introduce complexity for hypothetical performance gains.
- [ ] Measure or clearly justify material optimizations.

## 12. Logging, Metrics, and Diagnostics

- [ ] Reuse established logging, tracing, and metrics infrastructure.
- [ ] Include identifiers and execution context needed for diagnosis.
- [ ] Record start, completion, duration, retry, and failure state where applicable.
- [ ] Produce actionable errors rather than silent failure.
- [ ] Do not log secrets, credentials, large binary data, or oversized responses.
- [ ] Do not create parallel observability infrastructure.

## 13. Cleanup and Data Safety

If the task creates temporary or persistent artifacts:

- [ ] Reuse existing cleanup infrastructure.
- [ ] Track only artifacts created or owned by the current operation.
- [ ] Never delete pre-existing data merely because it was read, referenced, or updated.
- [ ] Respect dependencies and cleanup ordering.
- [ ] Avoid destructive cascading behavior that could affect unrelated data.
- [ ] Make best-effort cleanup safe during controlled shutdown.
- [ ] Report incomplete cleanup explicitly.

## 14. Tests

- [ ] Add or update tests for all introduced or changed behavior.
- [ ] Reuse existing fixtures, helpers, naming, and test structure.
- [ ] Test normal behavior.
- [ ] Test applicable boundaries and invalid inputs.
- [ ] Test error and provider-failure behavior.
- [ ] Test configuration changes.
- [ ] Test persistence, restart, retry, and idempotency when applicable.
- [ ] Test cleanup when artifacts are introduced.
- [ ] Test concurrency when shared or parallel execution changes.
- [ ] Preserve passing tests for unaffected behavior.
- [ ] Run relevant tests before claiming completion.
- [ ] Do not report tests as passing unless they were executed successfully.

## 15. Human Validation

- [ ] Provide at least one executable validation command for user-visible or operational behavior.
- [ ] Use real available identifiers and inputs; do not invent database IDs or repository state.
- [ ] State the expected observable result.
- [ ] Ensure the command matches the implemented interface and documented setup.

## 16. Documentation

- [ ] Update affected setup, operation, configuration, API, schema, and troubleshooting documentation.
- [ ] Keep examples synchronized with behavior.
- [ ] Document non-obvious constraints and architectural decisions.
- [ ] Avoid comments that merely restate code.
- [ ] Add Index section at top of Markdown documents

## 17. Final Verification

- [ ] Every acceptance criterion is satisfied.
- [ ] No later, unrelated, or speculative functionality was added.
- [ ] Existing functionality was reused rather than duplicated.
- [ ] Public behavior remains compatible unless intentionally changed.
- [ ] Relevant tests pass.
- [ ] Configuration remains valid.
- [ ] Schema and lifecycle tooling remain consistent.
- [ ] Cleanup remains safe.
- [ ] Durable behavior is idempotent and restartable where applicable.
- [ ] Documentation and validation commands are accurate.
- [ ] No secrets, fabricated results, or invented identifiers are present.

## 18. Completion Report

Report:

1. Files changed.
2. Requirements implemented or defects corrected.
3. Existing functionality inspected and reused.
4. Production behavior changed.
5. Schema changes, including migration and lifecycle impact.
6. Configuration changes, including name, purpose, default, requirement status, valid range, and consumer.
7. Dependencies or provider integrations added, extended, or reused.
8. Tests added or modified.
9. Tests executed and exact results.
10. Human validation commands and expected results.
11. Cleanup, restart, and idempotency behavior.
12. Performance or concurrency considerations.
13. Assumptions.
14. Unresolved issues, limitations, and follow-up work explicitly excluded from the current scope.
