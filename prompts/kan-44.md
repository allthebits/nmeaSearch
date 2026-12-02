IMPLEMENTATION SPECIFICATION: APP MANAGEMENT TAB

## 1. Project Context and Sources of Truth

Before making changes:

1. Read `AGENTS.md` completely and follow all applicable instructions.
2. This is a static browser application using native JavaScript ES modules,
   Bootstrap 5, and browser `localStorage`.
3. Reuse the existing application architecture:
   - `nmeaSearch.html` owns tab markup;
   - `js/main.js` owns module initialization;
   - `js/modules/tab3.js` owns Tab 3 behavior;
   - `js/services/localStorageService.js` owns application-scoped browser storage;
   - `js/utils/bootstrap-helper.js` provides access to Bootstrap;
   - `js/utils/logger.js` owns application logging.
4. Do not add a server, database, API, or framework dependency for this feature.
5. Preserve existing GPS Search and Nominatim behavior.

The term “configuration” in this specification means browser-local App
Management configuration rows. It does not mean the existing
NMEA/Nominatim/PGAPI service configuration objects.

## 2. Objective

Rename Tab 3 from `Tab3` / `Tab 3 Content` to **App Management**.

Replace the placeholder Tab 3 implementation with a browser-local configuration
editor containing:

- one form-control toolbar;
- an editable configuration-table area;
- persistent configuration storage;
- a persistent undo-storage area;
- add, delete, undo, and save operations.

The implementation must support normal reloads, unsaved-change detection,
deletion confirmation, and undo of up to 20 recently deleted rows.

## 3. Tab Markup

Update [nmeaSearch.html](/home/mjkel/Development/Projects/nmeaSearch/nmeaSearch.html):

1. Change the tab navigation label from `Tab3` to `App Management`.
2. In `#tab3-pane`, replace the placeholder header and results markup with the
   App Management interface.
3. Preserve the tab ID, pane ID, Bootstrap tab attributes, and `aria-*`
   relationships.
4. Keep the feature implementation in `js/modules/tab3.js`; do not place behavior
   in `nmeaSearch.js` or `js/main.js`.
5. Reuse Bootstrap classes and existing responsive layout conventions.

Suggested markup structure:

- `#app-management-section`
- `#app-management-toolbar`
- `#app-management-add`
- `#app-management-delete`
- `#app-management-undo`
- `#app-management-save`
- `#app-management-table`
- `#app-management-body`

The exact IDs may be adjusted consistently if an existing project convention is
demonstrably stronger, but every behavior and test must use stable IDs.

## 4. Existing Tab Module

Extend [js/modules/tab3.js](/home/mjkel/Development/Projects/nmeaSearch/js/modules/tab3.js).

Do not create a parallel Tab 3 module.

The module must expose or export functions that are small enough to test:

- initialization;
- configuration loading;
- configuration saving;
- row rendering;
- row addition;
- selected-row deletion;
- undo;
- unsaved-change detection;
- row count/index refresh;
- row data hashing.

The exact export names are flexible, but public behavior must remain cohesive
and testable without a live browser for pure functions.

## 5. Configuration Data Model

Each configuration row must contain:

```text
count
selected
id
name
value
itemHash
```

Column definitions:

| Column | Form element | Editable | Maximum length |
|---|---|---|---|
| Count | text/number display | No | N/A |
| Select | checkbox | Yes | N/A |
| ID | text input | No | 20 |
| Name | text input | Yes | 20 |
| Value | text input | Yes | 40 |

`Count` is the 1-based displayed row number. It is not persisted as an ID and
must be recalculated after add, delete, undo, and restore operations.

`selected` is UI state only and must not be included in `itemHash`.

`itemHash` is a hidden row field and must not be displayed as a table column.

## 6. Row IDs

Each row must have a unique ID no longer than 20 characters.

New IDs should use an application-scoped UUID/cryptographically-random value
truncated or encoded to at most 20 characters. A project-defined deterministic
ID generator may be used if it is collision-resistant enough for browser storage.

Do not use `Count` as the ID because row numbers change.

On Add:

- create one new row;
- assign a unique ID;
- set `name` and `value` to empty strings;
- set `selected` to false;
- generate and store an initial `itemHash`;
- append it to the in-memory configuration;
- render the row;
- enable Save immediately because this is unsaved new data.

Do not add a row merely by editing local-storage values outside the UI.

## 7. Local-Storage Areas

Reuse `localStorageService` for both persisted areas.

Use stable application-scoped keys:

```text
appManagement.configuration
appManagement.undoConfiguration
```

`localStorageService` prefixes keys automatically, so callers must not add
`nmeaSearch:` themselves.

### 7.1 Configuration Storage

Persist configuration only when Save is activated.

Configuration storage must contain a JSON object or array documented in code.
Recommended shape:

```json
[
  {
    "id": "20-character-id",
    "name": "Name",
    "value": "Value",
    "itemHash": "hash"
  }
]
```

Do not persist UI-only `count` or `selected` values.

Saved rows must satisfy:

- `id` is a string of 1 to 20 characters;
- `name` is a string of at most 20 characters;
- `value` is a string of at most 40 characters;
- `itemHash` is a string.

Do not silently discard malformed stored entries. Use `logger.error` or
`logger.warn`, filter invalid rows safely if necessary, and retain no partial
objects that can break rendering.

### 7.2 Undo Storage

Undo storage must contain a JSON array of deleted-row entries.

Each entry must retain enough data to restore the row exactly:

```json
{
  "row": {
    "id": "20-character-id",
    "name": "Name",
    "value": "Value",
    "itemHash": "hash"
  },
  "deletedAt": "ISO-8601 timestamp",
  "index": 1
}
```

`index` is the 0-based position of the deleted row at deletion time.

Delete must maintain at most 20 undo entries, retaining the most recent 20
deletions. Individual selected rows are separate undo entries. A batch deletion
of multiple rows may contain multiple entries and must not exceed the 20-entry
limit.

When one row is deleted, Undo restores that row at its original index.

When multiple rows are deleted, Undo restores the most recent deleted entry
first and removes it from undo storage. The current implementation must make
batch restoration predictable:

- deleted entries are appended to undo storage in display order;
- the newest entry is stored as the last array element;
- Undo pops the last entry;
- when a batch was deleted, repeated Undo calls restore original positions
  correctly because each entry records its original index.

Do not undo unsaved deletions by modifying browser storage before they are saved
as intended by this specification.

Clarification: deletion and Undo operate on the current unsaved in-memory
working configuration. Save persists the resulting working state to the
configuration storage. Undo entries persist across reloads. This design allows
an undo to survive a reload but does not make a deleted-but-unsaved row remain
deleted in the saved configuration until Save.

## 8. Hash and Unsaved-Change Behavior

Name or Value fields must generate a hash when focus is lost (`blur`).

Hash the `Name` and `Value` fields together as stable application data, not the
DOM markup or checkbox state.

Use a clear serialization format that is independent of row order, for example:

```text
name + "\n" + value
```

The implementation may use:

- a synchronous browser-safe hash implementation;
- an async Web Crypto hash;
- or an existing reusable hash utility if one is added.

Do not use `Math.random()` as the row-change hash.

The hash may be hexadecimal or a stable base-encoded string.

The hidden `item-hash` field must participate in row data and unsaved-change
comparison.

Do not expose `itemHash` as an editable table column.

Save must be enabled only if the working configuration differs from the saved
configuration.

The change check must include:

- added rows;
- removed rows;
- changed `name`;
- changed `value`;
- changed `itemHash`;
- row ordering.

Checkbox state must not enable Save.

Hash changes must update the working row and trigger unsaved-change detection.
Do not enable Save just because local-storage has restored a previously saved
value or because a row is selected.

Existing storage should be the baseline for unsaved-change comparison. The
initial restored state must leave Save disabled.

## 9. Button Behavior

There are four buttons:

- Add;
- Delete;
- Undo;
- Save.

### 9.1 Add

The Add button is always available.

It adds a row to the end of the current working configuration and enables Save
through unsaved-change detection.

Do not save automatically.

### 9.2 Delete

The Delete button is available when one or more rows are selected.

Before deleting:

- ask for confirmation;
- use a Bootstrap confirmation modal if practical;
- or use `window.confirm` only if adding a Bootstrap modal would duplicate
  existing infrastructure.

If the user chooses No/Cancel:

- leave rows and undo storage unchanged.

If the user chooses Yes:

- copy the selected rows and their original indexes to undo storage;
- remove selected rows from the working configuration;
- recompute Count values;
- update undo storage;
- persist undo storage immediately;
- update button states;
- do not remove rows from saved configuration until Save succeeds.

Maintain at most 20 undo entries.

Do not silently delete rows when no checkbox is selected.

### 9.3 Undo

Undo is disabled when undo storage is empty.

Undo restores the most recent deleted row:

- remove the entry from undo storage;
- insert its row into the working configuration at the saved `index`;
- clamp the index if row count changed;
- recompute Count values;
- update Save based on the difference between the working state and saved state;
- persist the updated undo storage immediately.

Undo must not save the working configuration automatically.

### 9.4 Save

Save is disabled unless unsaved changes exist.

Save persists the complete current working configuration to
`appManagement.configuration`.

Saving must:

- remove UI-only fields;
- update hashes for rows that do not have a current hash;
- preserve row IDs;
- preserve row order;
- not write checkbox state;
- not write Count values;
- update the saved baseline and disable Save after success.

If local-storage write fails:

- keep Save enabled;
- keep working data intact;
- log the failure through `logger.js`;
- display an actionable error using an existing modal or inline status mechanism.

Do not claim success if persistence fails.

## 10. Rendering and Interaction

Render a Bootstrap table with the exact visible column labels:

- `Count`
- `Select`
- `ID`
- `Name`
- `Value`

Use responsive table classes consistent with existing project markup.

Row Name and Value inputs must:

- use `maxlength="20"` and `maxlength="40"` respectively;
- update working row data on `input`;
- recalculate unsaved-change state on `input`;
- recalculate `itemHash` on `blur`;
- retain entered values without page reload.

ID inputs must be read-only or disabled text inputs and must not accept editing.

Count text must be recalculated after every row mutation.

Checkboxes must:

- update row selection state;
- not enable Save;
- control Delete availability.

Delete availability should be enabled only when at least one checkbox is selected.

Undo availability should reflect undo storage at initialization and after every
undo/delete operation.

Save availability should reflect unsaved state at initialization and after every
working-row mutation.

## 11. Persistence and Reload

On initialization:

1. initialize the tab markup/module;
2. load and validate `appManagement.configuration`;
3. load and validate `appManagement.undoConfiguration`;
4. render working rows;
5. set Save disabled;
6. set Delete disabled;
7. set Undo disabled if no undo entries exist.

No browser-local value may cause application startup to fail.

If local storage is unavailable:

- log the failure;
- initialize an empty configuration;
- keep editing available in memory;
- display a clear local-storage warning when an existing UI mechanism permits.

Do not read or write environment files or server configuration.

## 12. CSS

Add scoped styles only for App Management. Avoid global table or input rules.

Use existing Bootstrap spacing and table classes where practical.

Add styles for:

- toolbar button grouping;
- compact editable inputs;
- readonly ID input;
- responsive overflow;
- disabled button clarity;
- a status/feedback area if one is needed.

Do not restyle unrelated tabs or existing GPS/Nominatim components.

## 13. Testing

Add or update automated tests using Node's built-in test runner.

Suggested test file:

- `tests/app-management.test.mjs`

Test pure App Management behavior rather than depending on a real browser DOM
where practical.

Minimum test coverage:

- initial state is empty and renders no invalid rows;
- valid stored rows are loaded;
- malformed stored rows are rejected or safely ignored;
- Add creates a unique ID and enables unsaved state;
- Name and Value updates enable Save;
- Save persists only `id`, `name`, `value`, and `itemHash`;
- checkbox selection does not enable Save;
- deletion removes a row and creates one undo entry;
- batch deletion creates one entry per selected row;
- undo storage is capped at 20 entries;
- Undo restores the most recent row at its original index;
- repeated Undo restores a deleted batch predictably;
- Count values are recomputed after add/delete/undo;
- Name is limited to 20 characters;
- Value is limited to 40 characters;
- ID is read-only;
- Save is disabled after a successful save;
- Save remains enabled after a failed storage write;
- reload restores saved configuration and saved undo entries;
- blank saved state behaves as an empty configuration.

The test must verify that browser-local persistence is application-scoped and
uses the two specified keys.

Use existing test conventions and mocks. Do not instantiate or require live
PGAPI, Nominatim, or Docker services.

## 14. Validation

Run the narrowest tests first:

```bash
node --test tests/app-management.test.mjs
```

Then run all repository tests:

```bash
node --test tests/*.test.mjs
```

For browser validation:

1. Open `nmeaSearch.html` through the existing project server.
2. Select the App Management tab.
3. Confirm the existing tabs still initialize normally.
4. Add a row and verify Save becomes enabled.
5. Enter Name and Value, blur each field, and verify the hidden hash changes.
6. Save and reload.
7. Confirm the row persists and Save is initially disabled.
8. Select and delete one or more rows after confirmation.
9. Verify Delete is removed from the working table.
10. Verify Undo becomes enabled and restores rows.
11. Add 21 deletions or test the pure storage limit and verify only the newest
    20 undo entries remain.
12. Confirm selecting a row does not enable Save.
13. Confirm malformed local-storage JSON does not crash Tab 3.

## 15. Regression Requirements

Before completion:

- run syntax checks for changed JavaScript files;
- run all Node tests;
- verify Tab 1 GPS Search remains functional;
- verify the Nominatim tab remains functional;
- verify Tab 3 initialization does not execute unrelated search code;
- verify no existing local-storage key naming behavior is changed;
- verify no server/database modifications are required;
- verify no configuration/service secrets are stored.

Do not change `nmeaSearch.js`, the GPS form, or Nominatim behavior unless a
shared utility or initialization bug discovered during this work requires it.

## 16. Completion Criteria

The implementation is complete only when:

- the Tab 3 navigation and heading say App Management;
- Add, Delete, Undo, and Save controls exist;
- configuration rows render with Count, Select, ID, Name, and Value;
- Name and Value limits are enforced;
- ID is non-editable;
- itemHash is hidden;
- blur on Name or Value recalculates the hash;
- Save detects unsaved working changes;
- Delete confirmation and selected-row deletion work;
- deleted rows are stored in undo storage;
- no more than 20 undo entries are retained;
- Undo restores the most recent deletion;
- data survives reload through localStorage;
- no backend or schema is added;
- existing application tabs do not regress;
- tests and browser validation pass.

## 17. Column Width Requirements

- The Count column width must be just large enough for five characters.
- The Select column width must be just large enough for the `Select` column
  header name and its checkbox.

- The ID column width must be just large enough for 25 characters.
- The NAME column width must be just large enough for 40 characters.