# Implementation Specification: Full Address Popup for GPS Road Results

## 1. Project Context

Before changing code:

1. Read `AGENTS.md` completely and follow all applicable instructions.
2. Treat this specification as the authoritative requirements for the change.
3. This is a static browser application using Bootstrap 5 and native JavaScript ES modules.
4. Reuse the existing modular GPS results architecture:
   - `nmeaSearch.html` contains the GPS results table and shared Bootstrap modal markup.
   - `js/modules/gps-search-results.js` creates GPS result rows and cells.
   - `js/modules/tab3.js` and App Management manage browser-local application configuration.
   - `js/services/localStorageService.js` provides application-scoped browser-local storage.
   - `js/utils/logger.js` provides application logging.
   - `js/utils/bootstrap-helper.js` provides access to Bootstrap components.
5. Preserve all existing GPS Search behavior, including sorting, pagination,
   extra-tags links, geolocation links, and result rendering.

The user wants a convenient way to view and copy the complete address associated
with a GPS result.

## 2. Objective

When GPS result rows are rendered:

- the Road cell must look like an existing hyperlink;
- a configured database field may supply the complete address;
- clicking the Road value opens a Bootstrap popup;
- the popup contains the complete address as selectable text;
- a copy action copies the complete address to the host clipboard;
- rows without a configured field or address remain plain and non-clickable.

This feature must not alter the visible Road value. It must add a click action
around the existing road text.

## 3. Existing Behavior to Reuse

Before implementation, inspect and reuse:

- `gpsSearchResults.createResultRow()`;
- `gpsSearchResults.createExtraTagsCell()`;
- `gpsSearchResults.showExtraTagsModal()`;
- `gpsSearchResults.appendResultCell()`;
- `#extraTagsModal`;
- `#extraTagsContent`;
- `#app-management-table`;
- `appManagement.configuration`;
- `localStorageService.getItem()`;
- `localStorageService.setItem()`;
- Bootstrap Modal and the existing Bootstrap tooltip/modal patterns.

Do not create a second results renderer or duplicate the GPS row-building flow.

The Road cell should use the same hyperlink DOM pattern already used by the
extra-tags column:

- an `<a href="#">` element;
- `preventDefault()` on click;
- a pointer cursor;
- a Bootstrap modal opened through `bootstrap.Modal`;
- plain table text when no popup value exists.

## 4. Configuration Source

App Management stores configuration rows in the browser local-storage key:

```text
appManagement.configuration
```

That value is a JSON array:

```json
[
  {
    "id": "20-character-id",
    "name": "Configuration Name",
    "value": "DatabaseColumnName",
    "itemHash": "hash"
  }
]
```

The configuration key named in the request is:

```text
RoadColDBFieldName
```

### 4.1 Lookup Rule

Find the App Management row whose `name` equals `RoadColDBFieldName`.

The row's `value` is the database result field name used for the address, for
example:

```text
display_name
```

Do not treat `itemHash`, `id`, or the table's Count/Select fields as the database
field name.

The lookup must be case-sensitive unless repository evidence establishes a
different App Management convention.

### 4.2 Optional Direct Key Compatibility

The original instruction refers to a browser-local-storage key named
`RoadColDBFieldName`. Because this repository's App Management implementation
stores configuration rows as JSON instead of one local-storage key per setting,
implement direct-key compatibility if practical:

1. First read `RoadColDBFieldName` through `localStorageService.getItem(...)`.
2. If it is absent, load `appManagement.configuration` through
   `localStorageService.getItem(...)`.
3. Find a row with `name === "RoadColDBFieldName"` and use its `value`.
4. If neither source provides a non-empty field name, return an empty string.

Do not write or alter App Management storage from the GPS results module.

## 5. Configuration Validation

The configured database field name must be:

- a non-empty string;
- trimmed;
- a valid JavaScript object property name for the database row;
- limited to the existing App Management Value length if loaded from App
  Management.

Do not construct SQL from this value.

The value is used only to read an existing property from a result row:

```javascript
const address = result[databaseFieldName];
```

Do not allow the configured value to execute code or alter the result object.

Malformed local-storage JSON must be handled as an empty configuration.

Log:

- JSON parse failures;
- missing configuration/field names;
- unexpected result-row field types;
- modal elements that cannot be found.

Missing configuration is not an error that should break search rendering.

## 6. Database Result Field

The database row already comes from `nmea_enriched_view`.

The configured field should be a text value representing the complete address.
The repository currently exposes address-like fields including:

- `display_name`;
- `name`;
- `road`;
- `town`;
- `state`;
- `county`;
- `postcode`;
- `country_code`;
- `full_path`.

Do not assume `display_name` exists or default to it. The field name must come
from configuration.

If no configuration exists, no Road cell may become clickable.

If configuration exists but the configured property:

- is absent;
- is `null`;
- is `undefined`;
- is an empty string;
- contains only whitespace;

render the existing Road text as plain text and do not attach a click action.

For valid non-string address values, convert them to display text explicitly or
render the Road cell plain. Do not rely on implicit object coercion.

## 7. Road Cell Rendering

Update `gpsSearchResults.createResultRow()` and the result-row helper area only.

When building the Road cell:

1. keep `result.road` as the visible Road text;
2. retrieve the configured database field name once per rendered result or
   once per results render;
3. retrieve `result[databaseFieldName]`;
4. trim the address for emptiness;
5. if the address is empty, return `result.road ?? ''`;
6. otherwise return a hyperlink element whose visible text remains
   `result.road ?? ''`;
7. if the Road text itself is empty, the row should remain plain text unless
   an existing address popup behavior is separately approved.

The hyperlink should:

- use `href="#"`;
- call `preventDefault()`;
- have a pointer-style link appearance through Bootstrap/link styling;
- open the address modal;
- pass the complete address to the modal.

Do not replace the Road column value with the full address. The full address
belongs only in the popup.

## 8. Address Popup

Add a dedicated Bootstrap modal in `nmeaSearch.html`, unless an existing modal
can be safely reused without changing extra-tags behavior.

Suggested markup:

```html
<div class="modal fade" id="gpsAddressModal" tabindex="-1"
  aria-labelledby="gpsAddressModalTitle" aria-hidden="true">
  <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="gpsAddressModalTitle">Full Address</h5>
        <button type="button" class="btn-close"
          data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body">
        <textarea id="gpsAddressContent"
          class="form-control" rows="4" readonly></textarea>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary"
          id="gpsAddressCopy" data-bs-dismiss="modal">Copy Address</button>
        <button type="button" class="btn btn-primary"
          data-bs-dismiss="modal">Close</button>
      </div>
    </div>
  </div>
</div>
```

The exact IDs may differ if consistently used, but no new modal infrastructure
should be introduced.

The existing extra-tags modal must remain unchanged and continue opening for
extra-tags values.

### 8.1 Modal Content

The address must appear in:

- a readonly `<textarea>` for easy selection, or
- a readonly `<input>` if the address is guaranteed to be single-line.

The existing address is potentially a full display name and may contain
punctuation or line breaks. Use `<textarea>` and preserve meaningful whitespace.

Do not JSON-format the address. Do not display `[object Object]`.

### 8.2 Copy to Clipboard

The Copy Address button should:

- copy only the address text;
- use `navigator.clipboard.writeText(address)` when available;
- fall back to selecting the textarea and `document.execCommand('copy')` only
  for browser contexts where Clipboard API access is unavailable;
- show a success or failure status without closing unexpectedly;
- close or remain open consistently with the existing modal conventions.

Do not copy the Road label or HTML markup.

Do not silently claim success if clipboard access fails.

### 8.3 Modal Cleanup

When the modal closes:

- clear address content;
- reset copy status;
- dispose or remove the Bootstrap modal instance if the existing result module
  creates it dynamically.

Keep the existing modal pattern unless a shared modal helper is demonstrated
to be necessary.

## 9. CSS

Add scoped styles only for the address feature:

- Road links must visibly resemble existing clickable text;
- use Bootstrap `.text-primary` or an underline/hover style;
- the address textarea must be selectable and readable;
- copy status must be visible but not disruptive;
- no global link, table, modal, or textarea rule may change unrelated UI.

Preserve existing `td.has-extra` and extra-tags styles.

## 10. Testing

Add or update Node tests using the existing test conventions.

Suggested test file:

- `tests/gps-road-address.test.mjs`

Test the pure configuration and cell behavior where practical.

Minimum coverage:

- configuration key is absent and returns no address field;
- malformed configuration JSON returns no field;
- valid App Management row named `RoadColDBFieldName` provides `value`;
- direct `RoadColDBFieldName` key is recognized if supported;
- configured database field exists with a valid address;
- configured database field is empty;
- configured database field is whitespace-only;
- configured database field is `null` or missing;
- Road remains the visible text;
- a valid address creates a clickable anchor;
- an empty address creates plain text;
- no address configuration creates plain text;
- Address modal receives only address text;
- JSON objects/arrays are not coerced into a misleading address;
- copy uses address text only;
- extra-tags modal behavior remains unchanged.

If browser DOM objects are unavailable in Node, test:

- configuration lookup;
- address normalization;
- safe result-field lookup;
- modal payload construction;
- reusable helper exports.

Do not invoke a live PGAPI or external geocoding service in tests.

## 11. Validation

Run:

```bash
node --test tests/gps-road-address.test.mjs
node --test tests/*.test.mjs
node --check js/modules/gps-search-results.js
git diff --check
```

Browser validation:

1. Open the application through the existing project server.
2. Run a GPS search that returns at least one row with `road`.
3. Configure `RoadColDBFieldName` in App Management:
   - Name: `RoadColDBFieldName`;
   - Value: an existing address field such as `display_name`.
4. Save the configuration.
5. Re-run or refresh GPS results.
6. Confirm Road text resembles a hyperlink.
7. Click a Road value with an address and confirm the popup opens.
8. Confirm the popup contains the configured field value, not JSON or HTML.
9. Select/copy and use the Copy Address button.
10. Confirm an empty configured field produces no clickable Road link.
11. Confirm extra-tags links still open the extra-tags modal.
12. Confirm sorting and pagination remain intact.

## 12. Regression Requirements

Do not change:

- GPS query SQL;
- GPS result sorting;
- GPS pagination;
- extra-tags filtering;
- GPS geolocation links;
- Nominatim behavior;
- App Management persistence behavior.

No database migration is required.

If the repository already has a complete-address field in the result view,
document the name and reuse it. If no field is identified, keep the feature
configuration-driven and do not invent a database column.

## 13. Completion Criteria

The implementation is complete only when:

- the App Management configuration is read safely;
- the `RoadColDBFieldName` setting resolves to a database field name;
- valid Road addresses create clickable Road cells;
- empty or missing addresses create plain text cells;
- the address popup displays and copies only the address;
- extra-tags behavior is preserved;
- invalid local-storage data does not break GPS results;
- existing sorting and pagination remain unchanged;
- automated tests pass;
- browser validation confirms the complete address workflow.
