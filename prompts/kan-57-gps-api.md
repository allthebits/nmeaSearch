# Change Specification: Enforce PGAPI Query Timeout

## Index

- [1. Purpose](#1-purpose)
- [2. Implementation Instructions](#2-implementation-instructions)
- [3. Git Project Scope](#3-git-project-scope)
- [4. Current Behavior](#4-current-behavior)
- [5. Investigation Evidence](#5-investigation-evidence)
- [6. Required Changes](#6-required-changes)
- [7. Exact File Changes](#7-exact-file-changes)
- [8. Transaction and Error Contract](#8-transaction-and-error-contract)
- [9. Compatibility Requirements](#9-compatibility-requirements)
- [10. SQL Admission and Performance Rules](#10-sql-admission-and-performance-rules)
- [11. Implementation Tasks](#11-implementation-tasks)
- [12. Automated Tests](#12-automated-tests)
- [13. Manual Verification](#13-manual-verification)
- [14. Completion Criteria](#14-completion-criteria)
- [15. Explicit Exclusions](#15-explicit-exclusions)

## 1. Purpose

Make the gps-api read-only query endpoint enforce its intended five-second
PostgreSQL statement timeout and reliably return clients to the read-only pool.

This is an independent reliability correction. It does not implement or alter
nmeaSearch SQL generation.

## 2. Implementation Instructions

Before making changes, read and follow all instructions in the gps-api
[`AGENTS.md`](../../gps-api/AGENTS.md) and repository instructions. Treat all
applicable checklist requirements as part of this specification.

Preserve:

1. The existing `POST /api/query/:dbname` route.
2. Allowed database policy.
3. Single-SELECT validation.
4. Read-only role selection.
5. Response shape.
6. HTTP error behavior.

## 3. Git Project Scope

Implementation is authorized only in the `gps-api` Git project.

Do not modify nmeaSearch, gpsVideoExtraction, PostgreSQL schema, roles, views,
or Feature Search SQL.

## 4. Current Behavior

`gps-api/operations/query-operation.js` obtains the read-only pool and
executes:

```js
const result = await pool.query({
  text: sql,
  statement_timeout: 5000,
});
```

The route then returns:

```json
{
  "rows": [],
  "count": 0
}
```

Database errors return HTTP 500 with:

```json
{"error":"Database error"}
```

## 5. Investigation Evidence

A live PostgreSQL verification submitted:

```js
pool.query({
  text: "SELECT pg_sleep(1)",
  statement_timeout: 10
});
```

The query completed in approximately 1,020ms instead of being cancelled. The
node-postgres query-object property does not enforce the intended PostgreSQL
statement timeout in this path.

## 6. Required Changes

### 6.1 ADDED

Add:

1. A transaction-scoped read-only request client lifecycle.
2. PostgreSQL-enforced `statement_timeout`.
3. Explicit commit and rollback handling.
4. Guaranteed client release.
5. Tests for success, failure, timeout, and rollback-release paths.

### 6.2 MODIFIED

Modify the request execution block in
`gps-api/operations/query-operation.js` to acquire a client and set the
timeout inside the transaction.

### 6.3 REMOVED

Remove the ineffective:

```js
statement_timeout: 5000
```

query-object property.

## 7. Exact File Changes

### 7.1 `gps-api/operations/query-operation.js`

Modify only the request execution portion inside
`queryOperation.createHandler({ getReadPool, logger })`.

Do not move route validation, allowed database validation, or response
construction out of the operation module.

Current block:

```js
const pool = getReadPool(dbname);
const start = Date.now();
const result = await pool.query({
  text: sql,
  statement_timeout: 5000,
});
```

Replace with:

```js
const pool = getReadPool(dbname);
const start = Date.now();
const client = await pool.connect();
try {
  await client.query("BEGIN READ ONLY");
  await client.query("SET LOCAL statement_timeout = 5000");
  const result = await client.query(sql);
  await client.query("COMMIT");
  logger.log(
    `Query took ${Date.now() - start}ms - \n\t ${dbname}] ${sql}`,
  );
  return response.json({
    rows: result.rows,
    count: result.rowCount,
  });
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch (rollbackError) {
    logger.error("Database rollback failed:", rollbackError);
  }
  throw error;
} finally {
  client.release();
}
```

Keep the surrounding route `try/catch` so the rethrown error returns:

```json
{"error":"Database error"}
```

Required details:

1. `getReadPool(dbname)` remains the only pool source.
2. Request SQL executes through the acquired client.
3. `BEGIN READ ONLY` is the first client statement.
4. `SET LOCAL statement_timeout = 5000` is the second statement.
5. The validated application SQL is the third statement.
6. Success commits.
7. Begin/setup/query/commit failure attempts rollback after a client is
   acquired.
8. Client release occurs in `finally`.
9. Rollback failure is logged but cannot prevent release.
10. `start` remains before transaction work so the current duration log stays
    meaningful.
11. Cancellation between four and six seconds is accepted; less than one
    second of variance from the configured five-second timeout is not a
    correctness failure.

Do not add a new module for this helper unless another operation needs the
same lifecycle.

### 7.2 `gps-api/test/server.test.js`

Rewrite the pool mock in
`"query route uses the read pool and preserves the response shape"`.

The mock must provide:

```js
{
  connect: async () => client
}
```

The client must provide:

```js
{
  query: async (text, values) => ...,
  release: () => ...
}
```

Replace:

```js
assert.equal(calls[1].statement_timeout, 5000);
```

with exact ordered assertions:

```js
assert.deepEqual(executedStatements, [
  "BEGIN READ ONLY",
  "SET LOCAL statement_timeout = 5000",
  "SELECT id FROM nmea_enriched_view",
  "COMMIT"
]);
```

Add assertions:

1. `getReadPool("nmea")` is called.
2. `pool.connect()` is called exactly once.
3. The application SQL is not wrapped in an object containing
   `statement_timeout`.
4. Client is released exactly once on success.
5. Client is released exactly once on failure.
6. Failure appends `ROLLBACK`.
7. Rollback failure does not prevent release.
8. Timeout error remains HTTP 500.

Revise `"query route preserves the database failure response"` so the
application SELECT throws from `client.query`, then assert rollback and
release.

Add a new test:

1. Application query throws `code: "57014"` or a PostgreSQL timeout message.
2. Assert rollback was attempted.
3. Assert client release.
4. Assert HTTP 500 and `{"error":"Database error"}`.

### 7.3 `gps-api/database.js`

No change is expected.

Keep `poolOptions` and `createPoolManager` unchanged. Do not globally apply the
timeout to administrative or read-write pools.

Modify this file only if a later measured implementation requires a
pool-level PostgreSQL timeout parameter and documents why transaction-local
setting cannot be used.

### 7.4 `gps-api/README.md`

In the Project Structure or Database Roles section, document:

1. Every allowed query obtains a read-only client.
2. The request opens a read-only transaction.
3. The effective statement timeout is 5000ms.
4. The client is committed/rolled back and released on every path.
5. A controlled integration test of the timeout transaction reports a
   PostgreSQL cancellation at approximately five seconds. Four to six seconds
   is acceptable.

## 8. Transaction and Error Contract

### Success path

```text
connect
BEGIN READ ONLY
SET LOCAL statement_timeout = 5000
application SELECT
COMMIT
release
HTTP 200
```

### Timeout/query failure path

```text
connect
BEGIN READ ONLY
SET LOCAL statement_timeout = 5000
application SELECT throws
ROLLBACK
release
HTTP 500 {"error":"Database error"}
```

### Setup failure path

```text
connect
BEGIN or SET fails
ROLLBACK attempted
release
HTTP 500 {"error":"Database error"}
```

### Connect failure path

No client exists. Return HTTP 500. Do not release.

## 9. Compatibility Requirements

1. Preserve `POST /api/query/:dbname`.
2. Preserve the allowed database policy.
3. Preserve single-SELECT validation and semicolon rejection.
4. Preserve read-only pool selection.
5. Preserve success response shape:

```json
{"rows":[],"count":0}
```

6. Preserve database error response:

```json
{"error":"Database error"}
```

7. Do not expose detailed timeout or database errors to clients.
8. Do not change role provisioning.
9. Do not affect write pools or startup administrative connections.
10. Do not change nmeaSearch request shape.

## 10. SQL Admission and Performance Rules

The enforced PostgreSQL timeout is the primary performance protection. Do not
rewrite valid nmeaSearch SQL in gps-api and do not replace the existing
read-only arbitrary-SELECT contract with operation-specific parsing.

Keep the existing admission rules:

1. SQL must begin with `SELECT`.
2. SQL must contain no semicolon.
3. SQL must not contain the current forbidden DML/DDL keywords.
4. Database names must remain allowlisted.
5. Only one application statement may execute.

Add these narrow performance protections in
`gps-api/operations/query-operation.js`:

1. Reject deliberate delay functions:
   - `pg_sleep`
   - `pg_sleep_for`
   - `pg_sleep_until`
2. Reject `generate_series`. Current application queries do not require it,
   and bounded/unbounded intent cannot be safely inferred through the existing
   lightweight admission filter.
3. Reject `COPY`, `CALL`, and `DO` if they are not already excluded by the
   current prefix and keyword rules.
4. Return HTTP 400 with the existing
   `Only single SELECT queries are allowed` response for rejected input.

Do not add broad rules such as requiring `LIMIT` on every SELECT. Valid count,
facet, and aggregate queries intentionally return one row without a `LIMIT`.
Do not reject:

1. Derived `SELECT` subqueries.
2. `DISTINCT ON`.
3. `WITH` inside a valid derived query, if accepted by the existing route
   policy.
4. Joins, views, JSONB predicates, or PostgreSQL read-only functions used by
   current application queries.

The endpoint must prefer PostgreSQL-enforced cancellation over client-side
query-plan simulation. A future server-side class-specific query rule requires
a separate specification.

## 11. Implementation Tasks

1. Modify `gps-api/operations/query-operation.js`.
2. Replace the direct pool query with a client transaction.
3. Apply local five-second timeout.
4. Preserve request logging and timing.
5. Implement rollback logging and guaranteed release.
6. Rewrite mocks in `gps-api/test/server.test.js`.
7. Add success, failure, timeout, and release tests.
8. Add controlled timeout verification.
9. Update `gps-api/README.md`.
10. Run the full gps-api test suite.
11. Add narrow SQL admission checks for delay and unbounded generation
    functions.
12. Add tests proving valid optimized Feature Search subqueries remain
    accepted.

## 12. Automated Tests

Required tests:

1. Pool selection remains `nmea`.
2. `pool.connect()` is called once.
3. First statement is `BEGIN READ ONLY`.
4. Second statement is `SET LOCAL statement_timeout = 5000`.
5. Application SELECT is the third statement.
6. Success commits.
7. Query failure rolls back.
8. Timeout code `57014` rolls back.
9. Begin/setup/commit failure releases the client.
10. Rollback failure does not prevent release.
11. Client is never returned/released twice.
12. HTTP success and error bodies remain unchanged.
13. A controlled long-running query is cancelled by PostgreSQL.
14. Timeout cancellation between four and six seconds is accepted.
15. Valid derived-subquery, `DISTINCT ON`, and aggregate SELECTs remain
    accepted.
16. Delay and row-generation functions are rejected before a pool client is
    acquired.

Run:

```bash
cd /mnt/wsl/develop/git/gps-api
npm test
```

## 13. Manual Verification

1. Start gps-api using normal read-only credentials.
2. Submit a normal `SELECT 1`.
3. Confirm success and response shape.
4. In a safe non-production environment, submit an allowed
   heavy read-only diagnostic query that is expected to run longer than five
   seconds, or run the controlled `pg_sleep` timeout check directly against
   the new transaction helper in the integration test. A public request using
   `pg_sleep` must be rejected by the admission rule, not used as the manual
   route timeout test.
5. Confirm the controlled timeout is reported at approximately five seconds;
   four to six seconds is accepted.
6. Confirm the process remains healthy.
7. Submit another normal `SELECT 1`.
8. Confirm the client was not leaked and the pool remains usable.
9. Confirm logs do not expose the PostgreSQL password or connection string.

## 14. Completion Criteria

1. `statement_timeout` is enforced by PostgreSQL.
2. Long-running allowed SELECTs are cancelled near five seconds; less than
   one second of timing variance is acceptable.
3. The endpoint remains read-only.
4. Success, failure, timeout, and setup paths release clients exactly once.
5. Existing success and error response contracts remain unchanged.
6. GPS Search and other API consumers remain compatible.
7. All gps-api tests pass.
8. Controlled timeout verification succeeds.
9. Documentation matches actual transaction/timeout behavior.
10. Narrow SQL admission rules reject deliberate delay/resource generation
    without rejecting valid Feature Search or GPS Search SQL.

## 15. Explicit Exclusions

1. nmeaSearch changes.
2. Feature Search SQL optimization.
3. Database schema, view, index, or role changes.
4. New endpoints.
5. Authentication redesign.
6. Changes to arbitrary-SQL request restrictions.
7. A global pool timeout applied to administrative or read-write clients.
8. PostgreSQL schema, planner, view, or index changes.
9. Rewriting nmeaSearch Feature Search SQL in gps-api.
10. Replacing the route with a structured endpoint.
